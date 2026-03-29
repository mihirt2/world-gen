'use client';

import { useState, useCallback, useEffect, useRef } from 'react';
import { Canvas } from '@react-three/fiber';
import { useThree } from '@react-three/fiber';
import { OrbitControls, Environment, Grid } from '@react-three/drei';
import { useMutation, useQuery } from 'convex/react';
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
import { WorldSelect, type WorldSelection } from '@/components/ui/WorldSelect';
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
import { hasGeneratedConvexApi } from '@/lib/persistence/convexAvailability';
import { useWorldSync } from '@/lib/persistence/useWorldSync';
import { cancelSpeech, speakTextMock } from '@/lib/voice/azureSpeech';
import { getArchetype } from '@/lib/character/archetypes';
import { buildSceneCaptureViews } from '@/lib/scene/captureViews';
import {
  PlannerDebugDrawer,
  type PlannerFeedback,
  type PlannerResponse,
} from '../../../components/debug-panel';
import { AgentProgress, type PlannerEvent } from '@/components/ui/AgentProgress';
import { api } from '../../../../../convex/_generated/api';
import type { Id } from '../../../../../convex/_generated/dataModel';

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
const SESSION_STORAGE_KEY = 'world-gen.session-id';
const WORLD_STORAGE_KEY = 'world-gen.active-world-id';
const WORLD_SNAPSHOT_PREFIX = 'world-gen.world-snapshot.';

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

type WorldStatus = 'draft' | 'active' | 'archived';

interface PersistedWorldRecord {
  _id: string;
  name: string;
  status: WorldStatus;
  createdAt: number;
  updatedAt: number;
  lastPlayedAt?: number;
  sceneSpecJson: string;
  manifestJson: string;
}

interface WorldSceneSnapshot {
  prompt: string;
  draft: SceneSpecDraft | null;
  manifest: CompiledSceneManifest | null;
  worldName: string | null;
  status: WorldStatus | null;
  updatedAt: number;
}

interface WorldScenePayload {
  prompt: string;
  draft: SceneSpecDraft | null;
}

function snapshotStorageKey(worldId: string): string {
  return `${WORLD_SNAPSHOT_PREFIX}${worldId}`;
}

function parseJsonSafely<T>(value: string): T | null {
  try {
    return JSON.parse(value) as T;
  } catch {
    return null;
  }
}

function parseWorldScenePayload(sceneSpecJson: string): WorldScenePayload {
  if (!sceneSpecJson.trim()) {
    return { prompt: '', draft: null };
  }

  const parsed = parseJsonSafely<unknown>(sceneSpecJson);
  if (!parsed || typeof parsed !== 'object') {
    return { prompt: '', draft: null };
  }

  if ('prompt' in parsed || 'draft' in parsed) {
    const record = parsed as { prompt?: unknown; draft?: unknown };
    return {
      prompt: typeof record.prompt === 'string' ? record.prompt : '',
      draft: record.draft && typeof record.draft === 'object' ? (record.draft as SceneSpecDraft) : null,
    };
  }

  return {
    prompt: '',
    draft: parsed as SceneSpecDraft,
  };
}

function serializeWorldScenePayload(prompt: string, draft: SceneSpecDraft | null): string | null {
  if (!prompt.trim() && !draft) {
    return null;
  }

  return JSON.stringify({
    prompt,
    draft,
  });
}

function parseManifestJson(manifestJson: string): CompiledSceneManifest | null {
  if (!manifestJson.trim()) {
    return null;
  }

  const parsed = parseJsonSafely<unknown>(manifestJson);
  return parsed && typeof parsed === 'object' ? (parsed as CompiledSceneManifest) : null;
}

function readWorldSnapshot(worldId: string): WorldSceneSnapshot | null {
  if (typeof window === 'undefined') {
    return null;
  }

  const raw = window.localStorage.getItem(snapshotStorageKey(worldId));
  if (!raw) {
    return null;
  }

  const parsed = parseJsonSafely<WorldSceneSnapshot>(raw);
  if (!parsed || typeof parsed !== 'object') {
    return null;
  }

  return {
    prompt: typeof parsed.prompt === 'string' ? parsed.prompt : '',
    draft: parsed.draft ?? null,
    manifest: parsed.manifest ?? null,
    worldName: typeof parsed.worldName === 'string' ? parsed.worldName : null,
    status:
      parsed.status === 'draft' || parsed.status === 'active' || parsed.status === 'archived'
        ? parsed.status
        : null,
    updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : Date.now(),
  };
}

function writeWorldSnapshot(worldId: string, snapshot: WorldSceneSnapshot): void {
  if (typeof window === 'undefined') {
    return;
  }

  window.localStorage.setItem(snapshotStorageKey(worldId), JSON.stringify(snapshot));
}

function formatTimestamp(timestamp: number | null): string | null {
  if (!timestamp) {
    return null;
  }

  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(timestamp);
}

function toWorldInstanceId(id: string): Id<'worldInstances'> {
  return id as Id<'worldInstances'>;
}

function PersistedWorldLoader({
  enabled,
  worldInstanceId,
  onLoaded,
}: {
  enabled: boolean;
  worldInstanceId: string;
  onLoaded: (world: PersistedWorldRecord | null) => void;
}) {
  const world = useQuery(
    api.worlds.getWorld,
    enabled ? { worldInstanceId: toWorldInstanceId(worldInstanceId) } : 'skip',
  ) as PersistedWorldRecord | null | undefined;
  const emittedKeyRef = useRef('');

  useEffect(() => {
    if (!enabled || world === undefined) {
      return;
    }

    const nextKey = world
      ? `${world._id}:${world.updatedAt}:${world.status}:${world.sceneSpecJson.length}:${world.manifestJson.length}`
      : `missing:${worldInstanceId}`;

    if (emittedKeyRef.current === nextKey) {
      return;
    }

    emittedKeyRef.current = nextKey;
    onLoaded(world);
  }, [enabled, onLoaded, world, worldInstanceId]);

  return null;
}

function PersistedWorldBridge({
  enabled,
  sessionId,
  worldInstanceId,
  scenePayloadJson,
  manifestJson,
}: {
  enabled: boolean;
  sessionId: string;
  worldInstanceId: string;
  scenePayloadJson: string | null;
  manifestJson: string | null;
}) {
  useWorldSync({
    sessionId,
    worldInstanceId,
    enabled,
  });

  const saveWorldScene = useMutation(api.worlds.saveWorldScene);
  const savedKeyRef = useRef('');
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!enabled || !scenePayloadJson) {
      return;
    }

    const nextKey = JSON.stringify({
      worldInstanceId,
      scenePayloadJson,
      manifestJson,
    });

    if (savedKeyRef.current === nextKey) {
      return;
    }

    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
    }

    saveTimerRef.current = setTimeout(() => {
      savedKeyRef.current = nextKey;
      void saveWorldScene({
        worldInstanceId: toWorldInstanceId(worldInstanceId),
        sceneSpecJson: scenePayloadJson,
        ...(manifestJson !== null ? { manifestJson } : {}),
      }).catch((error: unknown) => {
        console.warn('[create] saveWorldScene failed', error);
        savedKeyRef.current = '';
      });
    }, 500);

    return () => {
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
    };
  }, [enabled, manifestJson, saveWorldScene, scenePayloadJson, worldInstanceId]);

  return null;
}

export default function CreatePage() {
  const persistenceConfigured = Boolean(process.env.NEXT_PUBLIC_CONVEX_URL && hasGeneratedConvexApi);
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
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [activeWorldId, setActiveWorldId] = useState<string | null>(null);
  const [activeWorldName, setActiveWorldName] = useState<string | null>(null);
  const [activeWorldStatus, setActiveWorldStatus] = useState<WorldStatus | null>(null);
  const [lastWorldSavedAt, setLastWorldSavedAt] = useState<number | null>(null);
  const [isWorldSelectOpen, setIsWorldSelectOpen] = useState(false);
  const [worldSelectMode, setWorldSelectMode] = useState<'list' | 'create'>('list');
  const [worldHydrated, setWorldHydrated] = useState(!persistenceConfigured);
  const pendingRemoteWorldIdRef = useRef<string | null>(null);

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

  const syncCharacterLayer = useCallback((
    nextManifest: CompiledSceneManifest | null,
    promptValue: string = prompt,
  ) => {
    if (!nextManifest) {
      setCharacterSpawns([]);
      setMissingCharacterMentions([]);
      return;
    }

    const resolution = resolvePromptCharacters(promptValue.trim());
    setCharacterSpawns(planCharacterSpawns(nextManifest, resolution.knownCharacters));
    setMissingCharacterMentions(resolution.missingCharacterMentions);
  }, [prompt]);

  const syncGeneratedScene = useCallback((
    nextManifest: CompiledSceneManifest | null,
    nextDraft: SceneSpecDraft | null,
    promptValue: string = prompt,
  ) => {
    setManifest(nextManifest);
    setDraft(nextDraft);
    syncCharacterLayer(nextManifest, promptValue);
    setReviewLoopEnabled(Boolean(nextManifest));
  }, [prompt, syncCharacterLayer]);

  const applyWorldState = useCallback((next: {
    prompt: string;
    draft: SceneSpecDraft | null;
    manifest: CompiledSceneManifest | null;
    worldName?: string | null;
    status?: WorldStatus | null;
    updatedAt?: number | null;
  }) => {
    resetSpeechState();
    resetWorldState();
    setActiveInteraction(null);
    setPrompt(next.prompt);
    setPageState(next.manifest ? 'result' : 'idle');
    setPlannerResponse(null);
    setErrorMsg('');
    setFeedback(null);
    setSeerStatus(null);
    setStreamEvents([]);
    setCaptureCycle(0);
    setBuildStartTime(0);
    setElapsed(0);
    captureStartedRef.current = false;
    reviewHistoryRef.current = [];
    reviewLoopStartedAtRef.current = 0;
    syncGeneratedScene(next.manifest, next.draft, next.prompt);

    if (typeof next.worldName !== 'undefined') {
      setActiveWorldName(next.worldName);
    }
    if (typeof next.status !== 'undefined') {
      setActiveWorldStatus(next.status);
    }
    if (typeof next.updatedAt !== 'undefined') {
      setLastWorldSavedAt(next.updatedAt);
    }
  }, [resetSpeechState, resetWorldState, setActiveInteraction, syncGeneratedScene]);

  const openWorldSelect = useCallback((mode: 'list' | 'create') => {
    setWorldSelectMode(mode);
    setIsWorldSelectOpen(true);
  }, []);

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

  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }

    const storedSessionId = window.localStorage.getItem(SESSION_STORAGE_KEY);
    const nextSessionId = storedSessionId ?? crypto.randomUUID();
    if (!storedSessionId) {
      window.localStorage.setItem(SESSION_STORAGE_KEY, nextSessionId);
    }
    setSessionId(nextSessionId);

    if (persistenceConfigured) {
      const storedWorldId = window.localStorage.getItem(WORLD_STORAGE_KEY);
      if (storedWorldId) {
        setActiveWorldId(storedWorldId);
      }
    }
  }, [persistenceConfigured]);

  useEffect(() => {
    if (typeof window === 'undefined' || !persistenceConfigured) {
      return;
    }

    if (activeWorldId) {
      window.localStorage.setItem(WORLD_STORAGE_KEY, activeWorldId);
    } else {
      window.localStorage.removeItem(WORLD_STORAGE_KEY);
    }
  }, [activeWorldId, persistenceConfigured]);

  useEffect(() => {
    if (!persistenceConfigured) {
      setWorldHydrated(true);
      return;
    }

    if (!activeWorldId) {
      pendingRemoteWorldIdRef.current = null;
      setWorldHydrated(true);
      applyWorldState({
        prompt: '',
        draft: null,
        manifest: null,
        worldName: null,
        status: null,
        updatedAt: null,
      });
      return;
    }

    pendingRemoteWorldIdRef.current = activeWorldId;
    setWorldHydrated(false);

    const localSnapshot = readWorldSnapshot(activeWorldId);
    if (localSnapshot) {
      applyWorldState({
        prompt: localSnapshot.prompt,
        draft: localSnapshot.draft,
        manifest: localSnapshot.manifest,
        worldName: localSnapshot.worldName,
        status: localSnapshot.status,
        updatedAt: localSnapshot.updatedAt,
      });
      return;
    }

    applyWorldState({
      prompt: '',
      draft: null,
      manifest: null,
    });
  }, [activeWorldId, applyWorldState, persistenceConfigured]);

  const handleRemoteWorldLoaded = useCallback((world: PersistedWorldRecord | null) => {
    if (!activeWorldId || pendingRemoteWorldIdRef.current !== activeWorldId) {
      return;
    }

    pendingRemoteWorldIdRef.current = null;

    if (!world) {
      setWorldHydrated(true);
      return;
    }

    const localSnapshot = readWorldSnapshot(world._id);
    const remotePayload = parseWorldScenePayload(world.sceneSpecJson);
    const remoteManifest = parseManifestJson(world.manifestJson);
    const preferRemote = !localSnapshot || world.updatedAt > localSnapshot.updatedAt;
    const mergedSnapshot: WorldSceneSnapshot = {
      prompt: preferRemote ? remotePayload.prompt || localSnapshot?.prompt || '' : localSnapshot?.prompt || '',
      draft: preferRemote ? remotePayload.draft ?? localSnapshot?.draft ?? null : localSnapshot?.draft ?? null,
      manifest: preferRemote ? remoteManifest ?? localSnapshot?.manifest ?? null : localSnapshot?.manifest ?? null,
      worldName: world.name,
      status: world.status,
      updatedAt: Math.max(localSnapshot?.updatedAt ?? 0, world.updatedAt),
    };

    const shouldApplyRemote =
      !localSnapshot ||
      preferRemote ||
      localSnapshot.worldName !== world.name ||
      localSnapshot.status !== world.status ||
      (!localSnapshot.prompt && Boolean(remotePayload.prompt)) ||
      (!localSnapshot.draft && Boolean(remotePayload.draft)) ||
      (!localSnapshot.manifest && Boolean(remoteManifest));

    if (shouldApplyRemote) {
      applyWorldState({
        prompt: mergedSnapshot.prompt,
        draft: mergedSnapshot.draft,
        manifest: mergedSnapshot.manifest,
        worldName: mergedSnapshot.worldName,
        status: mergedSnapshot.status,
        updatedAt: mergedSnapshot.updatedAt,
      });
    } else {
      setActiveWorldName(world.name);
      setActiveWorldStatus(world.status);
      setLastWorldSavedAt(mergedSnapshot.updatedAt);
    }

    setWorldHydrated(true);
  }, [activeWorldId, applyWorldState]);

  useEffect(() => {
    if (!activeWorldId || !worldHydrated) {
      return;
    }

    const savedAt = Date.now();
    writeWorldSnapshot(activeWorldId, {
      prompt,
      draft,
      manifest,
      worldName: activeWorldName,
      status: activeWorldStatus ?? (manifest ? 'active' : 'draft'),
      updatedAt: savedAt,
    });
    setLastWorldSavedAt(savedAt);
  }, [activeWorldId, activeWorldName, activeWorldStatus, draft, manifest, prompt, worldHydrated]);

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

      syncGeneratedScene(revisedManifest, revisedDraft, prompt);
      setActiveWorldStatus(revisedManifest ? 'active' : 'draft');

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

    if (persistenceConfigured && !activeWorldId) {
      setErrorMsg('Select or create a world before starting a build.');
      setPageState('error');
      openWorldSelect('list');
      return;
    }

    if (persistenceConfigured && activeWorldId && !worldHydrated) {
      setErrorMsg('Loading the selected world. Try again in a moment.');
      setPageState('error');
      return;
    }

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
    setActiveWorldStatus('draft');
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
        syncGeneratedScene(m, data.director_turn?.draft ?? null, prompt.trim());
        setActiveWorldStatus(m ? 'active' : 'draft');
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
        syncGeneratedScene(m, finalResponse.director_turn?.draft ?? null, prompt.trim());
        setActiveWorldStatus(m ? 'active' : 'draft');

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
    activeWorldId,
    pageState,
    persistenceConfigured,
    prompt,
    openWorldSelect,
    resetSpeechState,
    resetWorldState,
    setActiveInteraction,
    syncGeneratedScene,
    worldHydrated,
  ]);

  const handleSelectWorld = useCallback((selection: WorldSelection) => {
    setActiveWorldName(selection.name);
    setActiveWorldStatus(selection.status);
    setLastWorldSavedAt(null);
    setActiveWorldId(selection.id);
    setIsWorldSelectOpen(false);
  }, []);

  const handleReturnToStudio = useCallback(() => {
    resetSpeechState();
    setActiveInteraction(null);
    setPageState('idle');
    setPlannerResponse(null);
    setFeedback(null);
    setSeerStatus(null);
    setReviewLoopEnabled(false);
    captureStartedRef.current = false;
  }, [resetSpeechState, setActiveInteraction]);

  const activeWorldLabel = activeWorldName ?? (activeWorldId ? 'Selected world' : 'No world selected');
  const activeWorldSavedLabel = formatTimestamp(lastWorldSavedAt);
  const scenePayloadJson =
    activeWorldId && worldHydrated ? serializeWorldScenePayload(prompt, draft) : null;
  const manifestJson = activeWorldId && manifest ? JSON.stringify(manifest) : null;
  const activeWorldBusy = persistenceConfigured && Boolean(activeWorldId && !worldHydrated);
  const promptLocked = pageState === 'loading' || activeWorldBusy || (persistenceConfigured && !activeWorldId);
  const worldSummaryLabel =
    activeWorldStatus === 'active'
      ? 'Live world'
      : activeWorldStatus === 'draft'
        ? 'Draft world'
        : activeWorldStatus === 'archived'
          ? 'Archived world'
          : persistenceConfigured
            ? 'Choose a world'
            : 'Local session';
  const sceneTitle = formatSceneTitle(prompt, manifest);
  const sceneSubtitle =
    characterSpawns.length > 0
      ? 'Click a character to talk'
      : 'Orbit to inspect the generated world';
  const knownCharacterSummary = characterSpawns
    .map((spawn) => spawn.displayName ?? spawn.instanceId)
    .join(', ');

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-[#050510] text-white">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_left,rgba(85,129,255,0.18),transparent_32%),radial-gradient(circle_at_bottom_right,rgba(67,187,138,0.14),transparent_28%)]" />
      <div className="absolute inset-x-0 top-0 h-64 bg-[linear-gradient(180deg,rgba(255,255,255,0.06),transparent)]" />

      {persistenceConfigured && activeWorldId && (
        <>
          <PersistedWorldLoader
            enabled
            worldInstanceId={activeWorldId}
            onLoaded={handleRemoteWorldLoaded}
          />
          {sessionId && (
            <PersistedWorldBridge
              enabled={worldHydrated}
              sessionId={sessionId}
              worldInstanceId={activeWorldId}
              scenePayloadJson={scenePayloadJson}
              manifestJson={manifestJson}
            />
          )}
        </>
      )}

      <div className="absolute inset-x-0 top-0 z-20 flex items-center justify-between gap-3 px-4 py-4 md:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <div className="rounded-full border border-white/10 bg-black/45 px-3 py-1.5 text-xs uppercase tracking-[0.28em] text-white/60 backdrop-blur-sm">
            World Studio
          </div>
          <div className="hidden max-w-[22rem] truncate rounded-full border border-white/10 bg-black/35 px-3 py-1.5 text-xs text-white/70 backdrop-blur-sm sm:block">
            {activeWorldLabel}
          </div>
        </div>

        <div className="flex items-center gap-2">
          {persistenceConfigured && (
            <>
              <button
                type="button"
                onClick={() => openWorldSelect('list')}
                className="rounded-full border border-white/10 bg-black/45 px-3 py-1.5 text-xs text-white/70 transition hover:bg-black/65"
              >
                Worlds
              </button>
              <button
                type="button"
                onClick={() => openWorldSelect('create')}
                className="rounded-full border border-emerald-400/20 bg-emerald-400/12 px-3 py-1.5 text-xs text-emerald-100 transition hover:bg-emerald-400/18"
              >
                New World
              </button>
            </>
          )}
          {pageState === 'result' && (
            <button
              type="button"
              onClick={handleReturnToStudio}
              className="rounded-full border border-white/10 bg-black/45 px-3 py-1.5 text-xs text-white/70 transition hover:bg-black/65"
            >
              Studio
            </button>
          )}
        </div>
      </div>

      {(pageState === 'idle' || pageState === 'error') && (
        <div className="absolute inset-0 z-10 overflow-y-auto">
          <div className="mx-auto flex min-h-full max-w-6xl items-center px-6 py-24">
            <div className="grid w-full gap-6 lg:grid-cols-[1.05fr_0.95fr]">
              <section className="rounded-[32px] border border-white/10 bg-black/35 p-8 shadow-2xl shadow-black/30 backdrop-blur-xl">
                <p className="text-xs uppercase tracking-[0.32em] text-white/35">Central Interface</p>
                <h1 className="mt-4 max-w-xl text-4xl font-semibold tracking-tight text-white md:text-5xl">
                  Build, revisit, and extend the same living world from one clean hub.
                </h1>
                <p className="mt-5 max-w-2xl text-sm leading-6 text-white/55">
                  Pick a saved world, continue where you left off, or start a new one. The same
                  pipeline handles environment generation, visual review, and inventory-based
                  character placement in one surface.
                </p>

                <div className="mt-8 grid gap-3 sm:grid-cols-3">
                  <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
                    <p className="text-[11px] uppercase tracking-[0.24em] text-white/35">World State</p>
                    <p className="mt-2 text-sm text-white/75">
                      {persistenceConfigured
                        ? activeWorldLabel
                        : 'Local session mode is active until persistence is configured.'}
                    </p>
                  </div>
                  <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
                    <p className="text-[11px] uppercase tracking-[0.24em] text-white/35">Pipeline</p>
                    <p className="mt-2 text-sm text-white/75">
                      Agents draft, refine, compile, then run post-render visual review before you
                      step into the world.
                    </p>
                  </div>
                  <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
                    <p className="text-[11px] uppercase tracking-[0.24em] text-white/35">Characters</p>
                    <p className="mt-2 text-sm text-white/75">
                      Known inventory characters spawn directly into the generated scene and use the
                      merged dialogue runtime.
                    </p>
                  </div>
                </div>

                <div className="mt-8 rounded-[28px] border border-white/10 bg-white/[0.04] p-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-[11px] uppercase tracking-[0.24em] text-white/35">Active World</p>
                      <h2 className="mt-2 text-2xl font-semibold text-white">{activeWorldLabel}</h2>
                      <p className="mt-2 text-sm text-white/50">
                        {activeWorldSavedLabel
                          ? `Last saved ${activeWorldSavedLabel}`
                          : persistenceConfigured
                            ? 'Choose or create a world, then write the next prompt.'
                            : 'Build locally now. Save/resume becomes available automatically once Convex is configured.'}
                      </p>
                    </div>
                    <div className="rounded-full border border-white/10 bg-black/35 px-3 py-1.5 text-xs text-white/65">
                      {worldSummaryLabel}
                    </div>
                  </div>

                  <div className="mt-5 flex flex-wrap gap-3">
                    {persistenceConfigured ? (
                      <>
                        <button
                          type="button"
                          onClick={() => openWorldSelect('list')}
                          className="rounded-full border border-white/10 bg-white/8 px-4 py-2 text-sm text-white/80 transition hover:bg-white/12"
                        >
                          Continue Or Switch World
                        </button>
                        <button
                          type="button"
                          onClick={() => openWorldSelect('create')}
                          className="rounded-full border border-emerald-400/20 bg-emerald-400/12 px-4 py-2 text-sm text-emerald-100 transition hover:bg-emerald-400/18"
                        >
                          Create New World
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setPrompt((current) => current)}
                        className="rounded-full border border-white/10 bg-white/8 px-4 py-2 text-sm text-white/80"
                      >
                        Local Session Ready
                      </button>
                    )}
                    {manifest && (
                      <button
                        type="button"
                        onClick={() => setPageState('result')}
                        className="rounded-full border border-indigo-400/30 bg-indigo-500/18 px-4 py-2 text-sm text-indigo-100 transition hover:bg-indigo-500/24"
                      >
                        Continue Current Scene
                      </button>
                    )}
                  </div>
                </div>
              </section>

              <section className="rounded-[32px] border border-white/10 bg-black/50 p-6 shadow-2xl shadow-black/30 backdrop-blur-xl">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-xs uppercase tracking-[0.28em] text-white/35">Prompt Composer</p>
                    <h2 className="mt-3 text-2xl font-semibold text-white">Describe the next world turn</h2>
                    <p className="mt-2 text-sm leading-6 text-white/50">
                      Use natural language like “bright forest with tables, Harry Potter is standing
                      by me.” Known inventory characters are resolved automatically.
                    </p>
                  </div>
                  <div className="rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-xs text-white/55">
                    {persistenceConfigured && !activeWorldId ? 'Waiting for world' : 'Ready to build'}
                  </div>
                </div>

                <div className="mt-6 rounded-3xl border border-white/10 bg-white/[0.04] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-[11px] uppercase tracking-[0.24em] text-white/35">World Context</p>
                      <p className="mt-1 text-sm text-white/75">{activeWorldLabel}</p>
                    </div>
                    {activeWorldBusy && (
                      <span className="text-xs text-sky-200/70">Loading saved state…</span>
                    )}
                  </div>

                  <textarea
                    value={prompt}
                    onChange={(e) => setPrompt(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && !promptLocked) {
                        handleBuild();
                      }
                    }}
                    disabled={promptLocked}
                    placeholder={
                      persistenceConfigured && !activeWorldId
                        ? 'Create or resume a world first, then describe what should happen next.'
                        : 'bright forest with tables, Harry Potter is standing by me'
                    }
                    className="mt-4 h-36 w-full resize-none rounded-[24px] border border-white/10 bg-black/35 px-4 py-4 text-sm text-white placeholder:text-white/25 focus:outline-none focus:border-white/25 focus:bg-black/45 disabled:cursor-not-allowed disabled:opacity-60"
                  />

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="text-xs text-white/35">
                      Inventory characters: Harry Potter, Hermione, Ron, Dumbledore
                    </div>
                    <button
                      type="button"
                      onClick={handleBuild}
                      disabled={!prompt.trim() || promptLocked}
                      className="rounded-full bg-indigo-600 px-5 py-2.5 text-sm font-medium text-white shadow-lg shadow-indigo-900/40 transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:bg-white/10 disabled:text-white/30 disabled:shadow-none"
                    >
                      {persistenceConfigured && !activeWorldId ? 'Select A World First' : 'Build World'}
                    </button>
                  </div>

                  {pageState === 'error' && errorMsg && (
                    <p className="mt-3 text-sm text-red-300/80">{errorMsg}</p>
                  )}
                  <p className="mt-4 text-xs text-white/25">⌘+Enter builds immediately.</p>
                </div>
              </section>
            </div>
          </div>
        </div>
      )}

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
          onReset={handleReturnToStudio}
        />
      )}

      {pageState === 'result' && (
        <>
          <SceneTitle visible title={sceneTitle} subtitle={sceneSubtitle} />
          <ControlsHUD mode="orbit" hideWhenTalking activeConversation={Boolean(activeId)} />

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

          {seerStatus && (
            <div className="absolute top-20 left-1/2 z-20 -translate-x-1/2 rounded-lg border border-white/10 bg-black/60 px-4 py-2 text-xs text-white/70 backdrop-blur-sm animate-pulse pointer-events-none">
              {seerStatus}
            </div>
          )}

          <div className="absolute top-20 right-4 z-20 flex max-w-sm flex-col items-end gap-2">
            <div className="rounded-2xl border border-white/10 bg-black/55 px-4 py-2 text-right text-xs text-white/80 backdrop-blur-sm">
              <span className="block text-[10px] uppercase tracking-[0.24em] text-white/40">
                Current World
              </span>
              <span>{activeWorldLabel}</span>
            </div>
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

      {sessionId && (
        <WorldSelect
          open={isWorldSelectOpen}
          onClose={() => setIsWorldSelectOpen(false)}
          onSelectWorld={handleSelectWorld}
          sessionId={sessionId}
          initialMode={worldSelectMode}
          selectedWorldId={activeWorldId}
        />
      )}
    </main>
  );
}
