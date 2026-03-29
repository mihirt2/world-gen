import type { VisemeEvent } from '@/lib/character/types';

// ─── Lazy-load the Azure SDK (browser-only, large bundle) ────────────────────
let SpeechSDK: typeof import('microsoft-cognitiveservices-speech-sdk') | null = null;
let activeSynthesizer: { close: () => void } | null = null;
let activeFrameTimers: number[] = [];
let activeSpeechStartTimeMs: number | null = null;

async function getSDK() {
  if (!SpeechSDK) {
    SpeechSDK = await import('microsoft-cognitiveservices-speech-sdk');
  }
  return SpeechSDK;
}

// ─── Config ───────────────────────────────────────────────────────────────────
function getSpeechConfig(sdk: typeof SpeechSDK) {
  const key = process.env.NEXT_PUBLIC_AZURE_SPEECH_KEY;
  const region = process.env.NEXT_PUBLIC_AZURE_SPEECH_REGION ?? 'eastus';
  if (!key) throw new Error('NEXT_PUBLIC_AZURE_SPEECH_KEY is not set');
  return sdk!.SpeechConfig.fromSubscription(key, region);
}

interface AzureBlendShapeAnimation {
  FrameIndex?: number;
  BlendShapes?: number[][];
}

export function extractBlendShapeFrames(animation?: string): number[][] {
  if (!animation) return [];

  try {
    const parsed = JSON.parse(animation) as AzureBlendShapeAnimation | number[] | number[][];
    if (Array.isArray(parsed)) {
      if (parsed.every((value) => typeof value === 'number')) {
        return [parsed as number[]];
      }
      if (parsed.every((value) => Array.isArray(value))) {
        return parsed as number[][];
      }
      return [];
    }

    if (Array.isArray(parsed.BlendShapes)) {
      return parsed.BlendShapes.filter(
        (frame): frame is number[] =>
          Array.isArray(frame) && frame.every((value) => typeof value === 'number'),
      );
    }
  } catch {
    return [];
  }

  return [];
}

function clearFrameTimers() {
  if (typeof window === 'undefined') return;
  activeFrameTimers.forEach((timer) => window.clearTimeout(timer));
  activeFrameTimers = [];
  activeSpeechStartTimeMs = null;
}

function audioOffsetToMs(audioOffset: number): number {
  return audioOffset / 10_000;
}

function scheduleBlendShapeFrame(
  audioOffset: number,
  frameIndex: number,
  callback: () => void
): void {
  if (typeof window === 'undefined') return;

  const frameDurationMs = 1000 / 60;
  const eventOffsetMs = audioOffsetToMs(audioOffset);
  if (activeSpeechStartTimeMs === null) {
    activeSpeechStartTimeMs = performance.now() - eventOffsetMs;
  }

  const targetTimeMs = activeSpeechStartTimeMs + eventOffsetMs + frameIndex * frameDurationMs;
  const delayMs = Math.max(0, Math.round(targetTimeMs - performance.now()));
  const timer = window.setTimeout(callback, delayMs);
  activeFrameTimers.push(timer);
}

export function cancelSpeech(): void {
  clearFrameTimers();
  activeSynthesizer?.close();
  activeSynthesizer = null;

  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}

// ─── TTS: speak text, emit viseme events via callback ─────────────────────────
export interface TTSOptions {
  voiceName: string;
  speakingRate?: number;
  onStart?: () => void;
  onViseme?: (event: VisemeEvent) => void;
  onWord?: (word: string, offset: number) => void;
  onComplete?: () => void;
  onError?: (err: string) => void;
}

export async function warmAzureSpeech(): Promise<void> {
  await getSDK();
}

export async function speakText(text: string, options: TTSOptions): Promise<void> {
  const sdk = await getSDK();
  if (!sdk) return;
  cancelSpeech();
  console.info('[lip-sync] speakText start', {
    voiceName: options.voiceName,
    textLength: text.length,
  });

  const speechConfig = getSpeechConfig(sdk);
  speechConfig.speechSynthesisVoiceName = options.voiceName;

  // Word boundaries for subtitle word-highlight timing
  speechConfig.setProperty(
    sdk.PropertyId.SpeechServiceResponse_RequestWordBoundary,
    'true',
  );
  // 3D blend-shape weights come automatically via the visemeReceived event
  // when using a Neural voice that supports blend shapes (e.g. en-US-JennyNeural).
  // No additional property is required — the SDK populates e.animation with the
  // JSON blob of per-frame weights when the voice supports it.

  const synthesizer = new sdk.SpeechSynthesizer(speechConfig);
  activeSynthesizer = synthesizer;
  let visemeEvents = 0;
  let blendShapeFrames = 0;
  let started = false;

  const notifyStarted = () => {
    if (started) return;
    started = true;
    options.onStart?.();
  };

  synthesizer.synthesisStarted = () => {
    notifyStarted();
  };

  // Viseme events → blendshape weights
  synthesizer.visemeReceived = (_s, e) => {
    visemeEvents += 1;
    const animation = (e as unknown as { animation?: string }).animation;
    const frames = extractBlendShapeFrames(animation);
    blendShapeFrames += frames.length;
    if (visemeEvents <= 3 || frames.length === 0) {
      console.info('[lip-sync] viseme received', {
        visemeId: e.visemeId,
        audioOffset: e.audioOffset,
        frames: frames.length,
        hasAnimation: Boolean(animation),
      });
    }
    if (frames.length > 0 && typeof window !== 'undefined') {
      notifyStarted();
      frames.forEach((frame, index) => {
        scheduleBlendShapeFrame(e.audioOffset, index, () => {
          options.onViseme?.({
            visemeId: e.visemeId,
            audioOffset: e.audioOffset,
            blendShapeWeights: frame,
          });
        });
      });
      return;
    }

    options.onViseme?.({
      visemeId: e.visemeId,
      audioOffset: e.audioOffset,
    });
  };

  // Word boundary for subtitle highlighting
  synthesizer.wordBoundary = (_s, e) => {
    notifyStarted();
    options.onWord?.(e.text, e.audioOffset);
  };

  return new Promise((resolve) => {
    synthesizer.speakTextAsync(
      text,
      (result) => {
        clearFrameTimers();
        synthesizer.close();
        if (activeSynthesizer === synthesizer) {
          activeSynthesizer = null;
        }
        console.info('[lip-sync] speakText complete', {
          voiceName: options.voiceName,
          visemeEvents,
          blendShapeFrames,
          resultReason: result.reason,
        });
        if (result.reason === sdk!.ResultReason.SynthesizingAudioCompleted) {
          options.onComplete?.();
        } else {
          options.onError?.(result.errorDetails ?? 'TTS failed');
        }
        resolve();
      },
      (err) => {
        clearFrameTimers();
        synthesizer.close();
        if (activeSynthesizer === synthesizer) {
          activeSynthesizer = null;
        }
        console.warn('[lip-sync] speakText error', {
          voiceName: options.voiceName,
          visemeEvents,
          blendShapeFrames,
          error: String(err),
        });
        options.onError?.(String(err));
        resolve();
      }
    );
  });
}

// ─── STT: one-shot recognition from microphone ───────────────────────────────
export interface STTOptions {
  onResult: (text: string) => void;
  onError?: (err: string) => void;
  onStart?: () => void;
  onEnd?: () => void;
}

export async function listenOnce(options: STTOptions): Promise<void> {
  const sdk = await getSDK();
  if (!sdk) return;

  const speechConfig = getSpeechConfig(sdk);
  speechConfig.speechRecognitionLanguage = 'en-US';

  const audioConfig = sdk.AudioConfig.fromDefaultMicrophoneInput();
  const recognizer = new sdk.SpeechRecognizer(speechConfig, audioConfig);

  options.onStart?.();

  return new Promise((resolve) => {
    recognizer.recognizeOnceAsync(
      (result) => {
        recognizer.close();
        options.onEnd?.();
        if (result.reason === sdk!.ResultReason.RecognizedSpeech && result.text) {
          options.onResult(result.text);
        } else if (result.reason === sdk!.ResultReason.NoMatch) {
          options.onError?.('No speech detected.');
        } else {
          options.onError?.(result.errorDetails ?? 'STT failed');
        }
        resolve();
      },
      (err) => {
        recognizer.close();
        options.onEnd?.();
        options.onError?.(String(err));
        resolve();
      }
    );
  });
}

// ─── Mock TTS for development (no Azure key required) ─────────────────────────
// Falls back to the browser's built-in speech synthesis.
export async function speakTextMock(
  text: string,
  options: Pick<TTSOptions, 'voiceName' | 'speakingRate' | 'onStart' | 'onComplete' | 'onError'>
): Promise<void> {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    options.onError?.('Browser speech synthesis not available');
    return;
  }
  cancelSpeech();
  return new Promise((resolve) => {
    const utterance = new SpeechSynthesisUtterance(text);
    const voices = window.speechSynthesis.getVoices();
    if (options.voiceName) {
      const normalizedTarget = options.voiceName.toLowerCase().replace(/neural/g, '');
      const matchingVoice =
        voices.find((voice) => voice.name.toLowerCase().includes(normalizedTarget)) ??
        voices.find((voice) => voice.lang.toLowerCase().startsWith('en-us'));
      if (matchingVoice) {
        utterance.voice = matchingVoice;
      }
    }
    utterance.rate = Number.isFinite(options.speakingRate)
      ? Math.min(1.35, Math.max(0.85, options.speakingRate as number))
      : 1.08;
    utterance.onstart = () => {
      options.onStart?.();
    };
    utterance.onend = () => {
      options.onComplete?.();
      resolve();
    };
    utterance.onerror = (e) => {
      options.onError?.(e.error);
      resolve();
    };
    window.speechSynthesis.speak(utterance);
  });
}
