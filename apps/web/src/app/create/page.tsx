'use client';

import { useState, useCallback, useEffect, useRef } from 'react';
import { Canvas } from '@react-three/fiber';
import { useThree } from '@react-three/fiber';
import { OrbitControls, Environment, Grid } from '@react-three/drei';
import * as THREE from 'three';
import type {
  CompiledSceneManifest,
  ReasonerReview,
  SceneSpecDraft,
  VisualSeerReport,
  VisualReviewHistoryEntry,
  VisualViewCapture,
} from '@world-gen/scene-schema';
import { NPCManager } from '@/components/npc/NPCManager';
import { WorldModuleRenderer } from '@/components/scene/WorldModuleRenderer';
import { ControlsHUD } from '@/components/ui/ControlsHUD';
import { DialogueOverlay } from '@/components/ui/DialogueOverlay';
import { SceneTitle } from '@/components/ui/SceneTitle';
import { buildDialogueContext } from '@/lib/actor/dialogueContext';
import {
  buildSceneTags,
  buildWorldFacts,
  formatSceneTitle,
  planCharacterSpawns,
  resolvePromptCharacters,
} from '@/lib/character/inventory';
import type { CharacterSpawnConfig } from '@/lib/character/spawnPlan';
import { useCharacterStore } from '@/lib/character/store';
import type { ActorTurn, CharacterMemory, DialogueTurn } from '@/lib/character/types';
import { cancelSpeech, speakTextMock } from '@/lib/voice/azureSpeech';
import { getArchetype } from '@/lib/character/archetypes';
import { buildSceneCaptureViews } from '@/lib/scene/captureViews';
import {
  PlannerDebugDrawer,
  type PlannerFeedback,
  type PlannerResponse,
} from '../../../components/debug-panel';
import { AgentProgress, type PlannerEvent } from '@/components/ui/AgentProgress';

// ─── Screenshot capture — must live inside <Canvas> to access useThree ────────
interface ScreenshotCaptureProps {
  manifest: CompiledSceneManifest;
  onCapture: (captures: VisualViewCapture[]) => Promise<void>;
  disabled?: boolean;
  captureCycle: number;
}

function capturePngBase64(
  gl: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.Camera,
): string {
  try {
    const rendererSize = gl.getSize(new THREE.Vector2());
    const pixelRatio = gl.getPixelRatio();
    const width = Math.max(1, Math.floor(rendererSize.x * pixelRatio));
    const height = Math.max(1, Math.floor(rendererSize.y * pixelRatio));
    const target = new THREE.WebGLRenderTarget(width, height, {
      format: THREE.RGBAFormat,
      type: THREE.UnsignedByteType,
      depthBuffer: true,
      stencilBuffer: false,
    });
    const previousTarget = gl.getRenderTarget();
    gl.setRenderTarget(target);
    gl.render(scene, camera);

    const pixels = new Uint8Array(width * height * 4);
    gl.readRenderTargetPixels(target, 0, 0, width, height, pixels);
    gl.setRenderTarget(previousTarget);
    target.dispose();

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Could not create 2D context for screenshot capture');
    }

    const imageData = ctx.createImageData(width, height);
    const rowStride = width * 4;
    for (let y = 0; y < height; y += 1) {
      const srcStart = (height - 1 - y) * rowStride;
      const dstStart = y * rowStride;
      imageData.data.set(pixels.subarray(srcStart, srcStart + rowStride), dstStart);
    }
    ctx.putImageData(imageData, 0, 0);
    return canvas.toDataURL('image/png').replace(/^data:image\/png;base64,/, '');
  } catch (error) {
    console.warn('[create] render-target capture failed, falling back to canvas capture', error);
    return gl.domElement.toDataURL('image/png').replace(/^data:image\/png;base64,/, '');
  }
}

function ScreenshotCapture({ manifest, onCapture, disabled = false, captureCycle }: ScreenshotCaptureProps) {
  const { gl, camera, scene } = useThree();
  const firedRef = useRef(false);

  useEffect(() => {
    firedRef.current = false;
  }, [captureCycle, manifest]);

  useEffect(() => {
    if (disabled || firedRef.current) return;
    const timer = setTimeout(() => {
      if (disabled || firedRef.current) return;
      firedRef.current = true;

      void (async () => {
        const capturePlan = buildSceneCaptureViews(manifest);
        const originalPosition = camera.position.clone();
        const originalQuaternion = camera.quaternion.clone();
        const captures: VisualViewCapture[] = [];

        try {
          for (const view of capturePlan) {
            const yaw = THREE.MathUtils.degToRad(view.yaw_deg);
            const pitch = THREE.MathUtils.degToRad(view.pitch_deg);
            const horizontalDistance = Math.cos(pitch) * view.distance;
            const target = new THREE.Vector3(...view.target);

            camera.position.set(
              target.x + Math.sin(yaw) * horizontalDistance,
              target.y + Math.sin(pitch) * view.distance,
              target.z + Math.cos(yaw) * horizontalDistance,
            );
            camera.lookAt(target);
            camera.updateProjectionMatrix();
            camera.updateMatrixWorld();
            scene.updateMatrixWorld(true);
            gl.render(scene, camera);
            await new Promise((resolve) => requestAnimationFrame(() => resolve(undefined)));

            captures.push({
              view_id: view.view_id,
              yaw_deg: view.yaw_deg,
              pitch_deg: view.pitch_deg,
              distance: view.distance,
              image_base64: capturePngBase64(gl, scene, camera),
            });
          }

          if (captures.length > 0) {
            await onCapture(captures);
          }
        } catch (error) {
          console.error('[create] screenshot capture failed', error);
          firedRef.current = false;
        } finally {
          camera.position.copy(originalPosition);
          camera.quaternion.copy(originalQuaternion);
          camera.updateProjectionMatrix();
          camera.updateMatrixWorld();
          gl.render(scene, camera);
        }
      })();
    }, 1500);
    return () => clearTimeout(timer);
  }, [camera, disabled, gl, manifest, onCapture, scene]);

  return null;
}

// ─── Fallback canvas when manifest is unavailable ─────────────────────────────
function PlaceholderScene() {
  return (
    <>
      <ambientLight intensity={0.5} />
      <Environment preset="night" />
      <Grid args={[30, 30]} position={[0, 0, 0]} />
    </>
  );
}

// ─── Main page ─────────────────────────────────────────────────────────────────
type PageState = 'idle' | 'loading' | 'result' | 'error';

const VISUAL_REVIEW_LOOP_TIMEOUT_MS = 180_000;

function buildReviewSignature(
  manifest: CompiledSceneManifest | null,
  draft: SceneSpecDraft | null,
): string {
  return JSON.stringify({
    scene_id: manifest?.scene_id ?? null,
    atmosphere: manifest?.atmosphere ?? null,
    render_theme: manifest?.render_plan?.theme ?? null,
    props: draft?.props ?? null,
    visual_overrides: draft?.visual_overrides ?? null,
  });
}

function createEmptyMemory(instanceId: string): CharacterMemory {
  return {
    instanceId,
    entries: [],
    summary: '',
    lastSummarizedAt: 0,
  };
}

export default function CreatePage() {
  const [prompt, setPrompt] = useState('');
  const [pageState, setPageState] = useState<PageState>('idle');
  const [plannerResponse, setPlannerResponse] = useState<PlannerResponse | null>(null);
  const [manifest, setManifest] = useState<CompiledSceneManifest | null>(null);
  const [draft, setDraft] = useState<SceneSpecDraft | null>(null);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [streamEvents, setStreamEvents] = useState<PlannerEvent[]>([]);
  const [buildStartTime, setBuildStartTime] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [feedback, setFeedback] = useState<PlannerFeedback | null>(null);
  const [seerStatus, setSeerStatus] = useState<string | null>(null);
  const [captureCycle, setCaptureCycle] = useState(0);
  const [reviewLoopEnabled, setReviewLoopEnabled] = useState(false);
  const captureStartedRef = useRef(false);
  const reviewLoopStartedAtRef = useRef(0);
  const reviewHistoryRef = useRef<VisualReviewHistoryEntry[]>([]);
  const [characterSpawns, setCharacterSpawns] = useState<CharacterSpawnConfig[]>([]);
  const [missingCharacterMentions, setMissingCharacterMentions] = useState<string[]>([]);

  const {
    characters,
    dialogueHistory,
    memory,
    activeInteractionId,
    setActiveInteraction,
    addDialogueTurn,
    applyActorTurn,
    applyVisemeEvent,
    clearBlendshapes,
    setListening,
    setSpeaking,
    updateMemorySummary,
    resetWorldState,
  } = useCharacterStore();

  const activeId = activeInteractionId;

  const resetSpeechState = useCallback(() => {
    cancelSpeech();
    const state = useCharacterStore.getState();
    Object.keys(state.characters).forEach((instanceId) => {
      state.setSpeaking(instanceId, false);
      state.setListening(instanceId, false);
      state.clearBlendshapes(instanceId);
    });
  }, []);

  const syncCharacterLayer = useCallback((nextManifest: CompiledSceneManifest | null) => {
    if (!nextManifest) {
      setCharacterSpawns([]);
      setMissingCharacterMentions([]);
      return;
    }

    const resolution = resolvePromptCharacters(prompt.trim());
    setCharacterSpawns(planCharacterSpawns(nextManifest, resolution.knownCharacters));
    setMissingCharacterMentions(resolution.missingCharacterMentions);
  }, [prompt]);

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      resetSpeechState();
      setActiveInteraction(null);
    };

    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [resetSpeechState, setActiveInteraction]);

  useEffect(() => () => resetSpeechState(), [resetSpeechState]);

  const syncGeneratedScene = useCallback((
    nextManifest: CompiledSceneManifest | null,
    nextDraft: SceneSpecDraft | null,
  ) => {
    setManifest(nextManifest);
    setDraft(nextDraft);
    syncCharacterLayer(nextManifest);
    setReviewLoopEnabled(Boolean(nextManifest));
  }, [syncCharacterLayer]);

  const handleCapture = useCallback(async (captures: VisualViewCapture[]) => {
    if (!manifest || !draft || captureStartedRef.current || !reviewLoopEnabled) return;
    captureStartedRef.current = true;
    const passIndex = reviewHistoryRef.current.length + 1;
    setSeerStatus(`Seer analyzing ${captures.length} views for pass ${passIndex}...`);
    try {
      const res = await fetch('/api/scene-feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          screenshots: captures,
          manifest,
          draft,
          original_prompt: prompt,
          pass_index: passIndex,
          review_history: reviewHistoryRef.current,
        }),
        signal: AbortSignal.timeout(30_000),
      });
      if (!res.ok) {
        setSeerStatus('Seer review failed');
        setReviewLoopEnabled(false);
        return;
      }
      const data = await res.json() as {
        ok: boolean;
        feedback: string;
        issues: string[];
        images_analyzed?: number;
        seer_report?: VisualSeerReport;
      };
      if (!data.ok || !data.seer_report) {
        setSeerStatus(data.ok ? 'Seer returned no report' : 'Visual critique unavailable');
        setReviewLoopEnabled(false);
        return;
      }
      if (data.ok && data.feedback) {
        setFeedback({
          text: data.feedback,
          issues: data.issues ?? [],
          imagesAnalyzed: data.images_analyzed ?? captures.length,
          seerReport: data.seer_report ?? null,
        });
      }

      setSeerStatus(
        `Seer pass ${passIndex}: score ${((data.seer_report.overall_score ?? 0) * 100).toFixed(0)}% — consulting reasoner...`,
      );

      const reviseRes = await fetch('/api/visual-revise', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: prompt.trim(),
          draft,
          manifest,
          seer_report: data.seer_report,
          pass_index: passIndex,
          review_history: reviewHistoryRef.current,
          iterate_with_builder: true,
        }),
        signal: AbortSignal.timeout(120_000),
      });
      const revised = await reviseRes.json() as PlannerResponse & {
        reasoner_review?: ReasonerReview | null;
      };
      setPlannerResponse(revised);

      const reasonerReview = revised.reasoner_review ?? null;
      reviewHistoryRef.current = [
        ...reviewHistoryRef.current,
        {
          pass_index: passIndex,
          seer_summary: data.seer_report.summary,
          seer_should_revise: data.seer_report.should_revise,
          seer_blocking_issues: data.seer_report.blocking_visual_issues,
          reasoner_summary: reasonerReview?.summary ?? null,
          reasoner_satisfied: reasonerReview?.satisfied ?? null,
        },
      ];

      if (!reviseRes.ok || revised.error) {
        setSeerStatus('Reasoner revision failed');
        setReviewLoopEnabled(false);
        return;
      }

      const revisedManifest =
        revised.compiled_manifest ??
        revised.tool_results?.find(
          (result) => result.tool_name === 'compile_scene' && result.ok && result.payload?.manifest,
        )?.payload?.manifest ??
        manifest;
      const revisedDraft = revised.director_turn?.draft ?? draft;
      const seerSatisfied = !data.seer_report.should_revise;
      const reasonerSatisfied = reasonerReview?.satisfied ?? seerSatisfied;

      syncGeneratedScene(revisedManifest, revisedDraft);

      if (Date.now() - reviewLoopStartedAtRef.current > VISUAL_REVIEW_LOOP_TIMEOUT_MS) {
        setReviewLoopEnabled(false);
        setSeerStatus('Review loop stopped after hitting the visual-review timeout');
        return;
      }

      const stalled =
        buildReviewSignature(revisedManifest, revisedDraft) === buildReviewSignature(manifest, draft) &&
        (!seerSatisfied || !reasonerSatisfied);

      if (stalled) {
        setReviewLoopEnabled(false);
        setSeerStatus('Review loop stalled because the latest pass produced no visible scene change');
        return;
      }

      if (seerSatisfied && reasonerSatisfied) {
        setReviewLoopEnabled(false);
        setSeerStatus(`Seer and reasoner satisfied after pass ${passIndex}`);
        setTimeout(() => setSeerStatus(null), 5000);
        return;
      }

      captureStartedRef.current = false;
      setCaptureCycle((value) => value + 1);
      setSeerStatus(
        `Pass ${passIndex} complete — seer=${seerSatisfied ? 'ok' : 'revise'}, reasoner=${reasonerSatisfied ? 'ok' : 'continue'}; recapturing...`,
      );
      return;
    } catch {
      setSeerStatus('Visual review loop failed');
      setReviewLoopEnabled(false);
    } finally {
      captureStartedRef.current = false;
    }
  }, [draft, manifest, prompt, reviewLoopEnabled, syncGeneratedScene]);

  const handleInteract = useCallback((instanceId: string) => {
    if (activeId && activeId !== instanceId) {
      resetSpeechState();
    }
    setActiveInteraction(instanceId);
  }, [activeId, resetSpeechState, setActiveInteraction]);

  const handlePlayerInput = useCallback(async (text: string, instanceId: string) => {
    const character = characters[instanceId];
    const currentManifest = manifest;
    if (!character || !currentManifest) return;

    resetSpeechState();

    const playerTurn: DialogueTurn = {
      role: 'player',
      text,
      timestamp: Date.now(),
    };
    addDialogueTurn(instanceId, playerTurn);
    setListening(instanceId, true);

    try {
      const currentMemory = memory[instanceId] ?? createEmptyMemory(instanceId);
      const context = buildDialogueContext(
        character,
        dialogueHistory[instanceId] ?? [],
        currentMemory,
        text,
        buildWorldFacts(prompt, currentManifest),
        buildSceneTags(prompt, currentManifest),
      );

      const response = await fetch('/api/actor-turn', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          context,
          memory: currentMemory,
          turnIndex: (dialogueHistory[instanceId]?.length ?? 0) + 2,
        }),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok || !payload?.turn) {
        throw new Error(
          payload && typeof payload.error === 'string'
            ? payload.error
            : `Actor API error: ${response.status}`,
        );
      }

      const { turn, memorySummary } = payload as {
        turn: ActorTurn;
        memorySummary?: { summary: string; lastSummarizedAt: number } | null;
      };

      setListening(instanceId, false);
      applyActorTurn(instanceId, turn);
      addDialogueTurn(instanceId, {
        role: 'npc',
        text: turn.spoken_text,
        emotion: turn.emotion,
        timestamp: Date.now(),
      });

      if (memorySummary) {
        updateMemorySummary(instanceId, memorySummary.summary, memorySummary.lastSummarizedAt);
      }

      const archetype = getArchetype(character.archetypeId);
      const voiceName = character.voiceProfileId ?? archetype.voiceProfileId;
      const hasAzureKey = Boolean(process.env.NEXT_PUBLIC_AZURE_SPEECH_KEY);
      const hasAzureRegion = Boolean(process.env.NEXT_PUBLIC_AZURE_SPEECH_REGION);

      if (hasAzureKey && hasAzureRegion) {
        const { speakText } = await import('@/lib/voice/azureSpeech');
        await speakText(turn.spoken_text, {
          voiceName,
          onStart: () => setSpeaking(instanceId, true),
          onViseme: (event) => applyVisemeEvent(instanceId, event),
          onComplete: () => {
            setSpeaking(instanceId, false);
            clearBlendshapes(instanceId);
          },
          onError: () => {
            setSpeaking(instanceId, false);
            clearBlendshapes(instanceId);
          },
        });
      } else {
        await speakTextMock(turn.spoken_text, {
          voiceName,
          onStart: () => setSpeaking(instanceId, true),
          onComplete: () => {
            setSpeaking(instanceId, false);
            clearBlendshapes(instanceId);
          },
          onError: () => {
            setSpeaking(instanceId, false);
            clearBlendshapes(instanceId);
          },
        });
      }
    } catch (error) {
      console.error('[create] actor turn failed', error);
      setListening(instanceId, false);
      setSpeaking(instanceId, false);
      clearBlendshapes(instanceId);
      addDialogueTurn(instanceId, {
        role: 'npc',
        text:
          error instanceof Error
            ? `[Error: ${error.message}]`
            : '[Error: actor response failed]',
        timestamp: Date.now(),
      });
    }
  }, [
    addDialogueTurn,
    applyActorTurn,
    applyVisemeEvent,
    characters,
    clearBlendshapes,
    dialogueHistory,
    manifest,
    memory,
    prompt,
    resetSpeechState,
    setListening,
    setSpeaking,
    updateMemorySummary,
  ]);

  // Elapsed timer during loading
  useEffect(() => {
    if (pageState !== 'loading') return;
    const id = setInterval(() => {
      setElapsed(Date.now() - buildStartTime);
    }, 100);
    return () => clearInterval(id);
  }, [pageState, buildStartTime]);

  const handleBuild = useCallback(async () => {
    if (!prompt.trim() || pageState === 'loading') return;

    resetSpeechState();
    resetWorldState();
    setActiveInteraction(null);
    setPageState('loading');
    setManifest(null);
    setDraft(null);
    setErrorMsg('');
    setFeedback(null);
    setPlannerResponse(null);
    setStreamEvents([]);
    setSeerStatus(null);
    setCaptureCycle(0);
    setReviewLoopEnabled(false);
    setCharacterSpawns([]);
    setMissingCharacterMentions([]);
    setBuildStartTime(Date.now());
    setElapsed(0);
    captureStartedRef.current = false;
    reviewLoopStartedAtRef.current = Date.now();
    reviewHistoryRef.current = [];

    try {
      // Try streaming endpoint first
      const res = await fetch('/api/orchestrate-stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: prompt.trim() }),
      });

      if (!res.ok || !res.body) {
        // Fall back to non-streaming if SSE not available
        const fallbackRes = await fetch('/api/orchestrate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ prompt: prompt.trim() }),
        });
        const data: PlannerResponse = await fallbackRes.json();
        setPlannerResponse(data);
        if (!fallbackRes.ok || data.error) {
          setErrorMsg(data.detail ?? data.error ?? `HTTP ${fallbackRes.status}`);
          setPageState('error');
          return;
        }
        const m = data.compiled_manifest ?? null;
        syncGeneratedScene(m, data.director_turn?.draft ?? null);
        setPageState('result');
        return;
      }

      // Parse SSE stream
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let finalResponse: PlannerResponse | null = null;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';

        for (const line of lines) {
          if (!line.startsWith('data: ')) continue;
          const jsonStr = line.slice(6).trim();
          if (!jsonStr) continue;

          try {
            const event: PlannerEvent = JSON.parse(jsonStr);
            setStreamEvents((prev) => [...prev, event]);

            // Extract final response from complete event
            if (event.stage === 'complete' && event.data.response) {
              finalResponse = event.data.response as PlannerResponse;
            }
            if (event.stage === 'error') {
              setErrorMsg(event.message);
              setPageState('error');
              return;
            }
          } catch {
            // Skip malformed events
          }
        }
      }

      if (finalResponse) {
        setPlannerResponse(finalResponse);
        const m = finalResponse.compiled_manifest ?? null;
        syncGeneratedScene(m, finalResponse.director_turn?.draft ?? null);

        if (finalResponse.feedback_critique) {
          setFeedback({
            text: finalResponse.feedback_critique,
            issues: [],
            imagesAnalyzed: 0,
            seerReport: null,
          });
        }

        setPageState('result');
      } else {
        setErrorMsg('No response received from orchestrator');
        setPageState('error');
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unknown error');
      setPageState('error');
    }
  }, [
    pageState,
    prompt,
    resetSpeechState,
    resetWorldState,
    setActiveInteraction,
    syncGeneratedScene,
  ]);

  const sceneTitle = formatSceneTitle(prompt, manifest);
  const sceneSubtitle =
    characterSpawns.length > 0
      ? 'Click a character to talk'
      : 'Orbit to inspect the generated world';
  const knownCharacterSummary = characterSpawns
    .map((spawn) => spawn.displayName ?? spawn.instanceId)
    .join(', ');

  return (
    <main
      className="w-screen h-screen relative overflow-hidden"
      style={{ background: '#050510' }}
    >
      <div className="absolute top-4 left-4 z-20 flex items-center gap-3">
        <div className="rounded-full border border-white/10 bg-black/45 px-3 py-1.5 text-xs uppercase tracking-[0.28em] text-white/60 backdrop-blur-sm">
          World Studio
        </div>
        {pageState !== 'loading' && (
          <button
            type="button"
            onClick={() => {
              resetSpeechState();
              resetWorldState();
              setActiveInteraction(null);
              setPageState('idle');
              setManifest(null);
              setDraft(null);
              setPlannerResponse(null);
              setCharacterSpawns([]);
              setMissingCharacterMentions([]);
              setSeerStatus(null);
            }}
            className="rounded-full border border-white/10 bg-black/45 px-3 py-1.5 text-xs text-white/70 transition hover:bg-black/65"
          >
            New Prompt
          </button>
        )}
      </div>

      {/* ── IDLE / ERROR: prompt input ── */}
      {(pageState === 'idle' || pageState === 'error') && (
        <div className="absolute inset-0 flex flex-col items-center justify-center z-10 px-6">
          <h1 className="text-4xl font-bold text-white mb-2 tracking-tight md:text-5xl">
            Generate A World You Can Talk To
          </h1>
          <p className="max-w-2xl text-center text-white/45 text-sm mb-10">
            Describe the environment and optionally mention inventory characters like Harry Potter,
            Hermione, Ron, or Dumbledore. The agent loop builds the world, then the runtime drops
            known characters into the same scene.
          </p>

          <div className="w-full max-w-2xl">
            <textarea
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) handleBuild();
              }}
              placeholder="bright forest with tables, Harry Potter is standing by me"
              className="w-full h-28 bg-white/5 border border-white/10 rounded-xl px-4 py-3
                         text-white placeholder-white/25 text-sm resize-none
                         focus:outline-none focus:border-white/30 focus:bg-white/8"
            />

            {pageState === 'error' && (
              <p className="text-red-400/80 text-xs mt-2 px-1">{errorMsg}</p>
            )}

            <button
              onClick={handleBuild}
              disabled={!prompt.trim()}
              className="mt-4 w-full py-3 rounded-xl font-semibold text-sm
                         bg-indigo-600 hover:bg-indigo-500 disabled:bg-white/5
                         disabled:text-white/20 text-white transition-colors
                         shadow-lg shadow-indigo-900/40"
            >
              Build World
            </button>
            <p className="text-white/20 text-xs text-center mt-2">⌘+Enter to build</p>
          </div>
        </div>
      )}

      {/* ── LOADING: Live agent progress ── */}
      {pageState === 'loading' && (
        <AgentProgress events={streamEvents} prompt={prompt} elapsed={elapsed} />
      )}

      {(pageState === 'result' || (pageState === 'error' && (plannerResponse || errorMsg))) && (
        <PlannerDebugDrawer
          response={plannerResponse}
          manifest={manifest}
          draft={draft}
          prompt={prompt}
          feedback={feedback}
          errorMessage={errorMsg}
          onReset={() => setPageState('idle')}
        />
      )}

      {/* ── RESULT: 3D canvas + metadata ── */}
      {pageState === 'result' && (
        <>
          <SceneTitle visible title={sceneTitle} subtitle={sceneSubtitle} />
          <ControlsHUD mode="orbit" hideWhenTalking activeConversation={Boolean(activeId)} />

          {/* 3D Canvas */}
          <Canvas
            camera={{ position: [0, 8, 18], fov: 50 }}
            gl={{ preserveDrawingBuffer: true }}
            shadows
            className="absolute inset-0"
          >
            {manifest ? <WorldModuleRenderer manifest={manifest} /> : <PlaceholderScene />}
            {characterSpawns.length > 0 && (
              <NPCManager spawns={characterSpawns} onInteract={handleInteract} />
            )}
            <OrbitControls
              target={[0, 1, 0]}
              maxPolarAngle={Math.PI / 2.1}
              minDistance={4}
              maxDistance={40}
            />
            {manifest && (
              <ScreenshotCapture
                key={captureCycle}
                manifest={manifest}
                onCapture={handleCapture}
                captureCycle={captureCycle}
                disabled={!reviewLoopEnabled}
              />
            )}
          </Canvas>

          {/* Seer status banner */}
          {seerStatus && (
            <div
              className="absolute top-4 left-1/2 -translate-x-1/2 z-20
                          bg-black/60 backdrop-blur-sm border border-white/10
                          rounded-lg px-4 py-2 text-xs text-white/70
                          animate-pulse pointer-events-none"
            >
              {seerStatus}
            </div>
          )}

          <div className="absolute top-4 right-4 z-20 flex max-w-sm flex-col items-end gap-2">
            {knownCharacterSummary && (
              <div className="rounded-2xl border border-emerald-400/20 bg-black/55 px-4 py-2 text-right text-xs text-emerald-100/85 backdrop-blur-sm">
                <span className="block text-[10px] uppercase tracking-[0.24em] text-emerald-200/55">
                  Character Inventory
                </span>
                <span>{knownCharacterSummary}</span>
              </div>
            )}
            {missingCharacterMentions.length > 0 && (
              <div className="rounded-2xl border border-amber-300/20 bg-black/55 px-4 py-2 text-right text-xs text-amber-100/85 backdrop-blur-sm">
                <span className="block text-[10px] uppercase tracking-[0.24em] text-amber-200/55">
                  Stub Pending
                </span>
                <span>{missingCharacterMentions.join(', ')}</span>
              </div>
            )}
          </div>

          <DialogueOverlay onPlayerInput={handlePlayerInput} />
        </>
      )}
    </main>
  );
}
