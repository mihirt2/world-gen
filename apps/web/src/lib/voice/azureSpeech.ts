import type { VisemeEvent } from '@/lib/character/types';

// ─── Lazy-load the Azure SDK (browser-only, large bundle) ────────────────────
let SpeechSDK: typeof import('microsoft-cognitiveservices-speech-sdk') | null = null;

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

// ─── TTS: speak text, emit viseme events via callback ─────────────────────────
export interface TTSOptions {
  voiceName: string;
  onViseme?: (event: VisemeEvent) => void;
  onWord?: (word: string, offset: number) => void;
  onComplete?: () => void;
  onError?: (err: string) => void;
}

export async function speakText(text: string, options: TTSOptions): Promise<void> {
  const sdk = await getSDK();
  if (!sdk) return;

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

  // Viseme events → blendshape weights
  synthesizer.visemeReceived = (_s, e) => {
    options.onViseme?.({
      visemeId: e.visemeId,
      audioOffset: e.audioOffset,
      blendShapeWeights: (e as unknown as { animation?: string }).animation
        ? JSON.parse((e as unknown as { animation: string }).animation)
        : undefined,
    });
  };

  // Word boundary for subtitle highlighting
  synthesizer.wordBoundary = (_s, e) => {
    options.onWord?.(e.text, e.audioOffset);
  };

  return new Promise((resolve) => {
    synthesizer.speakTextAsync(
      text,
      (result) => {
        synthesizer.close();
        if (result.reason === sdk!.ResultReason.SynthesizingAudioCompleted) {
          options.onComplete?.();
        } else {
          options.onError?.(result.errorDetails ?? 'TTS failed');
        }
        resolve();
      },
      (err) => {
        synthesizer.close();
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
export async function speakTextMock(text: string, options: Pick<TTSOptions, 'onComplete' | 'onError'>): Promise<void> {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    options.onError?.('Browser speech synthesis not available');
    return;
  }
  return new Promise((resolve) => {
    const utterance = new SpeechSynthesisUtterance(text);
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
