'use client';

import { Suspense, useCallback, useRef, useEffect, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls, Environment, Grid } from '@react-three/drei';
import Link from 'next/link';
import { PCFShadowMap } from 'three';
import { NPCManager } from '@/components/npc/NPCManager';
import type { CharacterRenderStatus } from '@/components/npc/CharacterAvatar';
import { SceneScreenshotCapture } from '@/components/scene/SceneScreenshotCapture';
import { CharacterSetupPanel } from '@/components/ui/CharacterSetupPanel';
import { DialogueOverlay } from '@/components/ui/DialogueOverlay';
import { ControlsHUD } from '@/components/ui/ControlsHUD';
import { SceneTitle } from '@/components/ui/SceneTitle';
import { AgentProgress, type PlannerEvent } from '@/components/ui/AgentProgress';
import { WorldModuleRenderer } from '@/components/scene/WorldModuleRenderer';
import { PhysicsWorld, StaticColliders } from '@/components/world/PhysicsWorld';
import { PlayerController } from '@/components/player/PlayerController';
import { NavmeshDebug } from '@/components/world/NavmeshDebug';
import { useNavmesh } from '@/lib/nav/useNavmesh';
import { useCharacterStore } from '@/lib/character/store';
import { buildDialogueContext } from '@/lib/actor/dialogueContext';
import type { ActorTurn, CharacterSetupDefinition, DialogueTurn } from '@/lib/character/types';
import { cancelSpeech, speakTextMock, warmAzureSpeech } from '@/lib/voice/azureSpeech';
import {
  ALLOWED_VOICE_PROFILES,
  inferVoiceProfileId,
  type VoiceProfileId,
} from '@/lib/voice/voiceProfile';
import { getArchetype } from '@/lib/character/archetypes';
import { WorldSelect } from '@/components/ui/WorldSelect';
import { useWorldSync } from '@/lib/persistence/useWorldSync';
import { hasGeneratedConvexApi } from '@/lib/persistence/convexAvailability';
import {
  buildPersistedWorldSnapshot,
  buildRestoredCharacterRenderStates,
  parsePersistedWorldSnapshot,
  PersistedWorldSnapshot,
  PersistedWorldSnapshotMeta,
  shouldAutoResumeStoredWorld,
  toPersistedWorldSnapshotMeta,
} from '@/lib/persistence/worldSnapshot';
import { downloadSceneCaptures } from '@/lib/scene/downloadCaptures';
import type { CharacterSpawnConfig } from '@/lib/character/spawnPlan';
import type { CharacterPipelineResult } from '@/lib/character-pipeline/types';
import type {
  CompiledSceneManifest,
  ReasonerReview,
  SceneSpecDraft,
  VisualSeerReport,
  VisualReviewHistoryEntry,
  VisualViewCapture,
} from '@world-gen/scene-schema';

// ─── Scene config ─────────────────────────────────────────────────────────────
const DEFAULT_WORLD_PROMPT = 'A moonlit magical forest clearing with ancient stone ruins, drifting lanterns, and soft blue fog.';
const DEFAULT_WORLD_FACTS = [
  'You are in a moonlit magical forest clearing.',
  'Ancient stone ruins and hanging lanterns surround the party.',
  'Stay grounded in the current world and treat it as the shared scene context.',
];
const DEFAULT_SCENE_TAGS = ['forest', 'night', 'tense', 'magical'];
const FPS_MODE_ENABLED = true;
const DEFAULT_PLAYER_POSITION: [number, number, number] = [0, 0.3, 4];
const APP_VIEW_STORAGE_KEY = 'world-gen.app-view';
const SESSION_STORAGE_KEY = 'world-gen.session-id';
const WORLD_STORAGE_KEY = 'world-gen.active-world-id';
const WORLD_SNAPSHOT_STORAGE_KEY = 'world-gen.last-world-snapshot';
const DEFAULT_CHARACTER_IDEAS = [
  'Harry Potter',
  'Ron Weasley',
  'Hermione Granger',
  'Albus Dumbledore',
] as const;
const DEFAULT_CHARACTER_COUNT: number = DEFAULT_CHARACTER_IDEAS.length;
const AZURE_VOICE_FALLBACK: VoiceProfileId = 'en-US-JennyNeural';
const MAX_RUNTIME_WORLD_REVIEW_PASSES = 1;

interface WorldPlannerResponse {
  compiled_manifest?: CompiledSceneManifest | null;
  director_turn?: {
    draft?: SceneSpecDraft | null;
  } | null;
  error?: string;
  detail?: string;
}

function titleCasePhrase(value: string): string {
  return value
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(' ');
}

function deriveWorldTitle(prompt: string, manifest: CompiledSceneManifest | null): string {
  const source = prompt
    .replace(/[.,!?]/g, ' ')
    .trim()
    .split(/\s+/)
    .slice(0, 5)
    .join(' ');

  if (source) {
    return titleCasePhrase(source);
  }

  if (manifest?.scene_id) {
    return titleCasePhrase(manifest.scene_id.replace(/[_-]+/g, ' '));
  }

  return 'Interactive World';
}

function deriveSceneTags(prompt: string, manifest: CompiledSceneManifest | null): string[] {
  const tagSet = new Set<string>();
  if (manifest?.world_family) tagSet.add(manifest.world_family);

  prompt
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((token) => token.length >= 4)
    .slice(0, 8)
    .forEach((token) => tagSet.add(token));

  return Array.from(tagSet).slice(0, 8);
}

function deriveWorldFacts(prompt: string, manifest: CompiledSceneManifest | null): string[] {
  const facts = [
    `You are in this environment: ${prompt.trim()}.`,
    manifest?.world_family
      ? `The current world family is ${manifest.world_family.replace(/[_-]+/g, ' ')}.`
      : 'Treat the current environment as the shared world context.',
    'All dialogue and behavior should feel native to this world.',
  ];

  return facts;
}

function DefaultRuntimeWorld() {
  return (
    <>
      <fog attach="fog" args={['#0a0a1a', 15, 35]} />
      <ambientLight intensity={0.5} color="#4060a0" />
      <directionalLight
        position={[5, 10, 5]}
        intensity={0.8}
        color="#c0d0ff"
        castShadow
      />
      <pointLight position={[-3, 2, 1]} intensity={1.2} color="#ff9944" distance={8} />
      <pointLight position={[0, 3, -2.5]} intensity={2.5} color="#6080ff" distance={8} />
      <Environment preset="night" />
      <Grid
        args={[20, 20]}
        cellSize={1}
        cellThickness={0.5}
        cellColor="#303050"
        sectionSize={5}
        sectionThickness={1}
        sectionColor="#404080"
        fadeDistance={20}
        position={[0, 0, 0]}
      />
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[30, 30]} />
        <meshStandardMaterial color="#0a0a1a" roughness={1} />
      </mesh>
    </>
  );
}

type OrbitControlsHandle = {
  rotateLeft: (angle: number) => void;
  rotateUp: (angle: number) => void;
  update: () => void;
};

function TalkingCameraKeyboardControls({
  enabled,
  controlsRef,
}: {
  enabled: boolean;
  controlsRef: React.RefObject<OrbitControlsHandle | null>;
}) {
  const heldKeysRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (!enabled) {
      heldKeysRef.current.clear();
      return;
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (
        event.key !== 'ArrowLeft' &&
        event.key !== 'ArrowRight' &&
        event.key !== 'ArrowUp' &&
        event.key !== 'ArrowDown'
      ) {
        return;
      }
      event.preventDefault();
      heldKeysRef.current.add(event.key);
    };

    const onKeyUp = (event: KeyboardEvent) => {
      heldKeysRef.current.delete(event.key);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      heldKeysRef.current.clear();
    };
  }, [enabled]);

  useFrame((_, delta) => {
    if (!enabled || !controlsRef.current) return;

    const rotateSpeed = 1.8;
    if (heldKeysRef.current.has('ArrowLeft')) {
      controlsRef.current.rotateLeft?.(rotateSpeed * delta);
    }
    if (heldKeysRef.current.has('ArrowRight')) {
      controlsRef.current.rotateLeft?.(-rotateSpeed * delta);
    }
    if (heldKeysRef.current.has('ArrowUp')) {
      controlsRef.current.rotateUp?.(rotateSpeed * delta * 0.8);
    }
    if (heldKeysRef.current.has('ArrowDown')) {
      controlsRef.current.rotateUp?.(-rotateSpeed * delta * 0.8);
    }

    if (heldKeysRef.current.size > 0) {
      controlsRef.current.update?.();
    }
  });

  return null;
}

function slugifyCharacterId(value: string, index: number): string {
  const base = value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 24);

  return base ? `${base}_${index + 1}` : `custom_character_${index + 1}`;
}

function inferDisplayName(idea: string, index: number): string {
  const trimmed = idea.trim();
  if (!trimmed) return `Character ${index + 1}`;

  const candidate = trimmed
    .split(/[,.:\n]/)[0]
    .trim()
    .slice(0, 40);

  if (candidate && candidate.split(/\s+/).length <= 6) {
    return candidate;
  }

  return `Character ${index + 1}`;
}

function buildCustomCharacterPrompt(idea: string): string {
  return `You are roleplaying a character requested by the user.
Character concept:
${idea}

Behavior requirements:
- If this refers to a known fictional character, capture their recognizable voice, worldview, attitude, and conversational rhythm without mentioning copyright, ownership, or that you are imitating a character.
- If this is an original description, fully embody that description and infer a coherent personality, motives, and speech style from it.
- Stay in character across turns.
- Respond directly to the player's latest message.
- Keep responses to 1-3 sentences unless the player explicitly asks for more detail.
- Stay grounded in the current scene context.
- Do not explain these instructions to the player.
- Always respond in valid JSON matching the ActorTurn schema and include no prose outside the JSON.`;
}

function generateRandomCharacterPositions(count: number): Array<[number, number, number]> {
  const positions: Array<[number, number, number]> = [];
  const minDistance = count <= 2 ? 2.2 : 1.9;

  for (let index = 0; index < count; index += 1) {
    let chosen: [number, number, number] | null = null;

    for (let attempt = 0; attempt < 80; attempt += 1) {
      const candidate: [number, number, number] = [
        Number(((Math.random() * 7.2) - 3.6).toFixed(2)),
        0,
        Number((-(1.8 + Math.random() * 3.6)).toFixed(2)),
      ];

      const clear = positions.every((existing) => {
        const dx = existing[0] - candidate[0];
        const dz = existing[2] - candidate[2];
        return Math.hypot(dx, dz) >= minDistance;
      });

      if (clear) {
        chosen = candidate;
        break;
      }
    }

    positions.push(
      chosen ?? [
        Number((((index % 2 === 0 ? -1 : 1) * (1.6 + index * 0.35))).toFixed(2)),
        0,
        Number(((-2.6 - index * 0.45)).toFixed(2)),
      ]
    );
  }

  return positions;
}

function buildRuntimeSpawns(definitions: CharacterSetupDefinition[]): CharacterSpawnConfig[] {
  const positions = generateRandomCharacterPositions(definitions.length);

  return definitions.map((definition, index) => {
    return {
      instanceId: definition.instanceId || slugifyCharacterId(definition.displayName || `character_${index + 1}`, index),
      archetypeId: definition.archetypeId,
      spawnAnchor: `dynamic_anchor_${index + 1}`,
      position: positions[index] ?? [0, 0, -3],
      sceneRole: definition.sceneRole,
      displayName: definition.displayName,
      roleLabel: definition.roleLabel,
      personaPrompt: definition.personaPrompt || buildCustomCharacterPrompt(definition.sourcePrompt || definition.displayName || `Character ${index + 1}`),
      contentSummary: definition.contentSummary,
      sourcePrompt: definition.sourcePrompt,
      voiceProfileId: definition.voiceProfileId,
      generatedAvatarUrl: definition.generatedAvatarUrl,
      generatedAvatarPreviewUrl: definition.generatedAvatarPreviewUrl,
      generatedRiggedAvatarUrl: definition.generatedRiggedAvatarUrl,
    };
  });
}

function toGeneratedAvatarProxyUrl(sourceUrl: string | undefined): string | undefined {
  if (!sourceUrl) return undefined;
  return `/api/generated-avatar?source=${encodeURIComponent(sourceUrl)}`;
}

function createPendingGeneratedRenderMap(instanceIds: string[]): Record<string, true> {
  return Object.fromEntries(instanceIds.map((instanceId) => [instanceId, true]));
}

function PersistentWorldBridge({
  sessionId,
  worldInstanceId,
}: {
  sessionId: string;
  worldInstanceId: string;
}) {
  useWorldSync({
    sessionId,
    worldInstanceId,
    enabled: true,
  });

  return null;
}

// ─── Main page ────────────────────────────────────────────────────────────────
export default function HomePage() {
  // ─── Navmesh ───────────────────────────────────────────────────────────────
  const { pathfinder } = useNavmesh(true);

  const {
    characters,
    dialogueHistory,
    memory,
    activeInteractionId,
    setActiveInteraction,
    addDialogueTurn,
    applyActorTurn,
    setSpeaking,
    setListening,
    applyVisemeEvent,
    clearBlendshapes,
    updateMemorySummary,
    updateCharacterRuntimeDetails,
    setPlayerPosition,
    setAction,
    resetWorldState,
  } = useCharacterStore();

  const [sessionId, setSessionId] = useState<string | null>(null);
  const [activeWorldId, setActiveWorldId] = useState<string | null>(null);
  const [hasHydratedLocalState, setHasHydratedLocalState] = useState(false);
  const [isWorldSelectOpen, setIsWorldSelectOpen] = useState(false);
  const [worldPrompt, setWorldPrompt] = useState(DEFAULT_WORLD_PROMPT);
  const [worldManifest, setWorldManifest] = useState<CompiledSceneManifest | null>(null);
  const [worldDraft, setWorldDraft] = useState<SceneSpecDraft | null>(null);
  const [worldTitle, setWorldTitle] = useState('Moonlit Forest');
  const [worldFacts, setWorldFacts] = useState<string[]>(DEFAULT_WORLD_FACTS);
  const [sceneTags, setSceneTags] = useState<string[]>(DEFAULT_SCENE_TAGS);
  const [isGeneratingWorld, setIsGeneratingWorld] = useState(false);
  const [worldError, setWorldError] = useState<string | null>(null);
  const [worldBuildEvents, setWorldBuildEvents] = useState<PlannerEvent[]>([]);
  const [worldBuildStartedAt, setWorldBuildStartedAt] = useState<number | null>(null);
  const [worldBuildElapsed, setWorldBuildElapsed] = useState(0);
  const [isWorldAgentPipelineComplete, setIsWorldAgentPipelineComplete] = useState(false);
  const [characterCount, setCharacterCount] = useState(DEFAULT_CHARACTER_COUNT);
  const [characterIdeas, setCharacterIdeas] = useState<string[]>(
    [...DEFAULT_CHARACTER_IDEAS]
  );
  const [configuredSpawns, setConfiguredSpawns] = useState<CharacterSpawnConfig[]>([]);
  const [setupError, setSetupError] = useState<string | null>(null);
  const [isApplyingSetup, setIsApplyingSetup] = useState(false);
  const [isGeneratingAssets, setIsGeneratingAssets] = useState(false);
  const [assetPipelineError, setAssetPipelineError] = useState<string | null>(null);
  const [assetPipelineResults, setAssetPipelineResults] = useState<CharacterPipelineResult[]>([]);
  const [resumeSnapshotMeta, setResumeSnapshotMeta] = useState<PersistedWorldSnapshotMeta | null>(
    null
  );
  const [characterRenderStates, setCharacterRenderStates] = useState<
    Record<string, CharacterRenderStatus>
  >({});
  const [pendingPipelineIds, setPendingPipelineIds] = useState<Record<string, true>>({});
  const [pendingGeneratedRenderIds, setPendingGeneratedRenderIds] = useState<
    Record<string, true>
  >({});
  const [runtimeCaptureCycle, setRuntimeCaptureCycle] = useState(0);
  const [runtimeCaptureStatus, setRuntimeCaptureStatus] = useState<string | null>(null);
  const runtimeReviewInFlightRef = useRef(false);
  const runtimeReviewHistoryRef = useRef<VisualReviewHistoryEntry[]>([]);
  const orbitControlsRef = useRef<OrbitControlsHandle | null>(null);

  const activeId = activeInteractionId;
  const previousActiveId = useRef<string | null>(null);
  const requestVersionRef = useRef(0);
  const assetPipelineVersionRef = useRef(0);
  const persistenceConfigured = Boolean(
    process.env.NEXT_PUBLIC_CONVEX_URL && hasGeneratedConvexApi
  );
  const allCharactersRendered =
    configuredSpawns.length > 0 &&
    Object.keys(pendingPipelineIds).length === 0 &&
    Object.keys(pendingGeneratedRenderIds).length === 0 &&
    configuredSpawns.every((spawn) => {
      const status = characterRenderStates[spawn.instanceId];
      return status?.stage === 'ready' || status?.stage === 'placeholder';
    });
  const isBootstrappingScene = configuredSpawns.length > 0 && !allCharactersRendered;
  const showWorldSetup = !worldManifest || !isWorldAgentPipelineComplete;
  const showSetupPanel =
    !showWorldSetup &&
    isWorldAgentPipelineComplete &&
    (configuredSpawns.length === 0 || isBootstrappingScene);
  const showWorldAgentProgress =
    !isWorldAgentPipelineComplete && worldBuildEvents.length > 0;
  const firstPersonReady = FPS_MODE_ENABLED && allCharactersRendered;
  const applyWorldSnapshot = useCallback((snapshot: PersistedWorldSnapshot) => {
    setActiveWorldId(snapshot.activeWorldId ?? null);
    setWorldPrompt(snapshot.worldPrompt);
    setWorldManifest(snapshot.worldManifest);
    setWorldDraft(null);
    setWorldTitle(snapshot.worldTitle);
    setWorldFacts([...snapshot.worldFacts]);
    setSceneTags([...snapshot.sceneTags]);
    setCharacterCount(snapshot.characterCount);
    setCharacterIdeas([...snapshot.characterIdeas]);
    setConfiguredSpawns(
      snapshot.configuredSpawns.map((spawn) => ({
        ...spawn,
        position: [...spawn.position] as [number, number, number],
      }))
    );
    setCharacterRenderStates(buildRestoredCharacterRenderStates(snapshot.configuredSpawns));
    setPendingPipelineIds({});
    setPendingGeneratedRenderIds({});
    setWorldError(null);
    setSetupError(null);
    setIsGeneratingWorld(false);
    setIsWorldAgentPipelineComplete(Boolean(snapshot.worldManifest));
    setIsApplyingSetup(false);
    setIsGeneratingAssets(false);
    setAssetPipelineError(null);
    setAssetPipelineResults([]);
    setResumeSnapshotMeta(toPersistedWorldSnapshotMeta(snapshot));
  }, []);

  useEffect(() => {
    if (!worldBuildStartedAt || isWorldAgentPipelineComplete) return;
    const id = setInterval(() => {
      setWorldBuildElapsed(Date.now() - worldBuildStartedAt);
    }, 100);
    return () => clearInterval(id);
  }, [isWorldAgentPipelineComplete, worldBuildStartedAt]);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const storedSessionId = window.localStorage.getItem(SESSION_STORAGE_KEY);
    const nextSessionId = storedSessionId ?? crypto.randomUUID();
    if (!storedSessionId) {
      window.localStorage.setItem(SESSION_STORAGE_KEY, nextSessionId);
    }
    setSessionId(nextSessionId);
    window.localStorage.removeItem(APP_VIEW_STORAGE_KEY);

    const storedWorldId = window.localStorage.getItem(WORLD_STORAGE_KEY);
    if (storedWorldId) {
      setActiveWorldId(storedWorldId);
    }

    const storedSnapshot = parsePersistedWorldSnapshot(
      window.localStorage.getItem(WORLD_SNAPSHOT_STORAGE_KEY)
    );
    if (storedSnapshot) {
      setResumeSnapshotMeta(toPersistedWorldSnapshotMeta(storedSnapshot));
      if (!storedWorldId && storedSnapshot.activeWorldId) {
        setActiveWorldId(storedSnapshot.activeWorldId);
      }
      const navigationEntry = window.performance.getEntriesByType('navigation')[0] as
        | PerformanceNavigationTiming
        | undefined;
      const navigationType = navigationEntry?.type ?? null;
      const persistedView = window.sessionStorage.getItem(APP_VIEW_STORAGE_KEY);
      if (
        shouldAutoResumeStoredWorld({
          persistedView,
          navigationType,
        })
      ) {
        applyWorldSnapshot(storedSnapshot);
      }
    }

    setHasHydratedLocalState(true);
  }, [applyWorldSnapshot]);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    if (activeWorldId) {
      window.localStorage.setItem(WORLD_STORAGE_KEY, activeWorldId);
    } else {
      window.localStorage.removeItem(WORLD_STORAGE_KEY);
    }
  }, [activeWorldId]);

  useEffect(() => {
    if (typeof window === 'undefined' || !hasHydratedLocalState) return;

    window.sessionStorage.setItem(APP_VIEW_STORAGE_KEY, worldManifest ? 'world' : 'main');
    if (!worldManifest) {
      return;
    }

    const snapshot = buildPersistedWorldSnapshot({
      activeWorldId,
      worldPrompt,
      worldTitle,
      worldFacts,
      sceneTags,
      worldManifest,
      characterCount,
      characterIdeas,
      configuredSpawns,
    });

    window.localStorage.setItem(WORLD_SNAPSHOT_STORAGE_KEY, JSON.stringify(snapshot));
    setResumeSnapshotMeta(toPersistedWorldSnapshotMeta(snapshot));
  }, [
    activeWorldId,
    characterCount,
    characterIdeas,
    configuredSpawns,
    hasHydratedLocalState,
    sceneTags,
    worldFacts,
    worldManifest,
    worldPrompt,
    worldTitle,
  ]);

  useEffect(() => {
    if (!process.env.NEXT_PUBLIC_AZURE_SPEECH_KEY) return;
    void warmAzureSpeech().catch(() => {
      // Best-effort warmup only.
    });
  }, []);

  useEffect(() => {
    if (!worldManifest || !isWorldAgentPipelineComplete) {
      if (!worldManifest) {
        setRuntimeCaptureStatus(null);
      }
      return;
    }
    setRuntimeCaptureStatus('Capturing scene screenshots...');
    setRuntimeCaptureCycle((value) => value + 1);
  }, [isWorldAgentPipelineComplete, worldManifest?.scene_id]);

  const appendWorldBuildEvent = useCallback((event: PlannerEvent) => {
    setWorldBuildEvents((previous) => [...previous, event]);
  }, []);

  const handleRuntimeSceneCapture = useCallback(
    async (captures: VisualViewCapture[]) => {
      if (!worldManifest) return;

      if (!isWorldAgentPipelineComplete && worldDraft) {
        if (runtimeReviewInFlightRef.current) return;
        runtimeReviewInFlightRef.current = true;
        const passIndex = runtimeReviewHistoryRef.current.length + 1;

        if (passIndex > MAX_RUNTIME_WORLD_REVIEW_PASSES) {
          setIsWorldAgentPipelineComplete(true);
          setIsGeneratingWorld(false);
          runtimeReviewInFlightRef.current = false;
          return;
        }

        try {
          appendWorldBuildEvent({
            stage: 'seer_start',
            progress: 0.9,
            message: `Seer analyzing ${captures.length} views`,
            data: {
              pass_index: passIndex,
              capture_count: captures.length,
              scene_id: worldManifest.scene_id,
            },
          });
          setRuntimeCaptureStatus(`Seer analyzing ${captures.length} views...`);

          await downloadSceneCaptures(worldManifest.scene_id, captures, 'runtime', passIndex);

          const seerResponse = await fetch('/api/scene-feedback', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              screenshots: captures,
              manifest: worldManifest,
              draft: worldDraft,
              original_prompt: worldPrompt,
              pass_index: passIndex,
              review_history: runtimeReviewHistoryRef.current,
            }),
            signal: AbortSignal.timeout(30_000),
          });

          const seerPayload = (await seerResponse.json().catch(() => null)) as
            | {
                ok?: boolean;
                images_analyzed?: number;
                seer_report?: VisualSeerReport;
              }
            | null;

          if (!seerResponse.ok || !seerPayload?.ok || !seerPayload.seer_report) {
            throw new Error('Seer review failed.');
          }

          appendWorldBuildEvent({
            stage: 'seer_review',
            progress: 0.95,
            message: `Seer score ${((seerPayload.seer_report.overall_score ?? 0) * 100).toFixed(0)}%`,
            data: {
              pass_index: passIndex,
              scene_id: worldManifest.scene_id,
              overall_score: seerPayload.seer_report.overall_score ?? null,
              should_revise: seerPayload.seer_report.should_revise,
              images_analyzed: seerPayload.images_analyzed ?? captures.length,
            },
          });

          let revisedManifest = worldManifest;
          let revisedDraft = worldDraft;
          let reasonerReview: ReasonerReview | null = null;

          if (seerPayload.seer_report.should_revise) {
            appendWorldBuildEvent({
              stage: 'seer_reasoner',
              progress: 0.97,
              message: 'Builder applying Seer feedback',
              data: {
                pass_index: passIndex,
                scene_id: worldManifest.scene_id,
              },
            });

            const reviseResponse = await fetch('/api/visual-revise', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                prompt: worldPrompt.trim(),
                draft: worldDraft,
                manifest: worldManifest,
                seer_report: seerPayload.seer_report,
                pass_index: passIndex,
                review_history: runtimeReviewHistoryRef.current,
                iterate_with_builder: true,
              }),
              signal: AbortSignal.timeout(120_000),
            });

            const revisePayload = (await reviseResponse.json().catch(() => null)) as
              | (WorldPlannerResponse & {
                  reasoner_review?: ReasonerReview | null;
                  tool_results?: Array<{
                    tool_name?: string;
                    ok?: boolean;
                    payload?: { manifest?: CompiledSceneManifest };
                  }>;
                })
              | null;

            if (!reviseResponse.ok || !revisePayload) {
              throw new Error('Builder revision failed after Seer review.');
            }

            reasonerReview = revisePayload.reasoner_review ?? null;
            revisedManifest =
              revisePayload.compiled_manifest ??
              revisePayload.tool_results?.find(
                (result) =>
                  result.tool_name === 'compile_scene' && result.ok && result.payload?.manifest,
              )?.payload?.manifest ??
              worldManifest;
            revisedDraft = revisePayload.director_turn?.draft ?? worldDraft;
          }

          runtimeReviewHistoryRef.current = [
            ...runtimeReviewHistoryRef.current,
            {
              pass_index: passIndex,
              seer_summary: seerPayload.seer_report.summary,
              seer_should_revise: seerPayload.seer_report.should_revise,
              seer_blocking_issues: seerPayload.seer_report.blocking_visual_issues,
              reasoner_summary: reasonerReview?.summary ?? null,
              reasoner_satisfied: reasonerReview?.satisfied ?? null,
            },
          ];

          setWorldManifest(revisedManifest);
          setWorldDraft(revisedDraft);
          setWorldTitle(deriveWorldTitle(worldPrompt, revisedManifest));
          setWorldFacts(deriveWorldFacts(worldPrompt, revisedManifest));
          setSceneTags(deriveSceneTags(worldPrompt, revisedManifest));
          setIsWorldAgentPipelineComplete(true);
          setIsGeneratingWorld(false);
          appendWorldBuildEvent({
            stage: 'seer_done',
            progress: 1,
            message: seerPayload.seer_report.should_revise
              ? 'Seer review applied and scene updated'
              : 'Seer accepted the scene',
            data: {
              pass_index: passIndex,
              scene_id: revisedManifest.scene_id,
              reasoner_satisfied: reasonerReview?.satisfied ?? null,
            },
          });
          setRuntimeCaptureStatus(
            seerPayload.seer_report.should_revise
              ? 'Seer review applied. Preparing character setup...'
              : 'Seer accepted the scene. Preparing character setup...',
          );
          setTimeout(() => setRuntimeCaptureStatus(null), 4000);
          return;
        } catch (error) {
          const message = error instanceof Error ? error.message : 'Visual review failed';
          appendWorldBuildEvent({
            stage: 'error',
            progress: 1,
            message,
            data: {
              scene_id: worldManifest.scene_id,
              pass_index: passIndex,
            },
          });
          setWorldError(message);
          setRuntimeCaptureStatus(message);
          setIsGeneratingWorld(false);
          return;
        } finally {
          runtimeReviewInFlightRef.current = false;
        }
      }

      try {
        console.info('[runtime-scene-capture] downloading screenshots', {
          scene_id: worldManifest.scene_id,
          captureCount: captures.length,
        });
        await downloadSceneCaptures(worldManifest.scene_id, captures, 'runtime', 1);

        console.info('[runtime-scene-capture] screenshots-saved', {
          scene_id: worldManifest.scene_id,
          saved_count: captures.length,
        });
        setRuntimeCaptureStatus(
          `Downloaded ${captures.length} runtime screenshots`,
        );
        setTimeout(() => setRuntimeCaptureStatus(null), 5000);
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Runtime scene capture failed';
        console.error('[runtime-scene-capture] save failed', {
          message,
          scene_id: worldManifest.scene_id,
          captureCount: captures.length,
        });
        setRuntimeCaptureStatus(`Screenshot save failed: ${message}`);
      }
    },
    [
      appendWorldBuildEvent,
      isWorldAgentPipelineComplete,
      worldDraft,
      worldManifest,
      worldPrompt,
    ],
  );

  const handleWorldSetupSubmit = useCallback(async () => {
    const trimmedPrompt = worldPrompt.trim();
    if (!trimmedPrompt) {
      setWorldError('Enter an environment prompt before continuing.');
      return;
    }

    setWorldError(null);
    setIsGeneratingWorld(true);
    setIsWorldAgentPipelineComplete(false);
    setWorldBuildEvents([]);
    setWorldDraft(null);
    const buildStartedAt = Date.now();
    setWorldBuildStartedAt(buildStartedAt);
    setWorldBuildElapsed(0);
    runtimeReviewHistoryRef.current = [];
    runtimeReviewInFlightRef.current = false;

    try {
      const response = await fetch('/api/orchestrate-stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: trimmedPrompt, provider: 'openrouter' }),
      });

      if (!response.ok || !response.body) {
        const fallbackResponse = await fetch('/api/orchestrate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ prompt: trimmedPrompt, provider: 'openrouter' }),
        });

        const fallbackPayload = (await fallbackResponse.json().catch(() => null)) as
          | WorldPlannerResponse
          | null;

        if (!fallbackResponse.ok || !fallbackPayload?.compiled_manifest) {
          throw new Error(
            fallbackPayload?.detail ??
              fallbackPayload?.error ??
              'World generation failed before character setup could start.'
          );
        }

        const fallbackManifest = fallbackPayload.compiled_manifest;
        const fallbackDraft = fallbackPayload.director_turn?.draft ?? null;
        setWorldManifest(fallbackManifest);
        setWorldDraft(fallbackDraft);
        setWorldTitle(deriveWorldTitle(trimmedPrompt, fallbackManifest));
        setWorldFacts(deriveWorldFacts(trimmedPrompt, fallbackManifest));
        setSceneTags(deriveSceneTags(trimmedPrompt, fallbackManifest));
        if (fallbackDraft) {
          setRuntimeCaptureStatus('Capturing scene screenshots for Seer review...');
          setRuntimeCaptureCycle((value) => value + 1);
        } else {
          setIsWorldAgentPipelineComplete(true);
          setIsGeneratingWorld(false);
        }
        return;
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let finalResponse: WorldPlannerResponse | null = null;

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
            const event = JSON.parse(jsonStr) as PlannerEvent;
            setWorldBuildEvents((previous) => [...previous, event]);

            if (event.stage === 'complete' && event.data.response) {
              finalResponse = event.data.response as WorldPlannerResponse;
            }

            if (event.stage === 'error') {
              throw new Error(event.message || 'World generation failed.');
            }
          } catch (error) {
            if (error instanceof Error) {
              throw error;
            }
          }
        }
      }

      if (!finalResponse?.compiled_manifest) {
        throw new Error(
          finalResponse?.detail ??
            finalResponse?.error ??
            'World generation failed before character setup could start.'
        );
      }

      const manifest = finalResponse.compiled_manifest;
      const nextDraft = finalResponse.director_turn?.draft ?? null;
      setWorldManifest(manifest);
      setWorldDraft(nextDraft);
      setWorldTitle(deriveWorldTitle(trimmedPrompt, manifest));
      setWorldFacts(deriveWorldFacts(trimmedPrompt, manifest));
      setSceneTags(deriveSceneTags(trimmedPrompt, manifest));
      if (nextDraft) {
        setRuntimeCaptureStatus('Capturing scene screenshots for Seer review...');
        setRuntimeCaptureCycle((value) => value + 1);
      } else {
        setIsWorldAgentPipelineComplete(true);
        setIsGeneratingWorld(false);
      }
    } catch (error) {
      setWorldError(
        error instanceof Error ? error.message : 'World generation failed.'
      );
      setIsGeneratingWorld(false);
    } finally {
      if (!worldManifest) {
        setIsGeneratingWorld(false);
      }
    }
  }, [worldManifest, worldPrompt]);

  const handleCharacterCountChange = useCallback((count: number) => {
    setCharacterCount(count);
    setCharacterIdeas((current) => {
      const next = current.slice(0, count);
      while (next.length < count) {
        next.push('');
      }
      return next;
    });
  }, []);

  const handleCharacterIdeaChange = useCallback((index: number, value: string) => {
    setCharacterIdeas((current) => {
      const next = [...current];
      next[index] = value;
      return next;
    });
  }, []);

  const resetSpeechState = useCallback(() => {
    requestVersionRef.current += 1;
    cancelSpeech();
    const state = useCharacterStore.getState();
    Object.keys(state.characters).forEach((instanceId) => {
      state.setSpeaking(instanceId, false);
      state.setListening(instanceId, false);
      state.clearBlendshapes(instanceId);
    });
  }, []);

  const handleResumeStoredWorld = useCallback(() => {
    if (typeof window === 'undefined') return;

    const storedSnapshot = parsePersistedWorldSnapshot(
      window.localStorage.getItem(WORLD_SNAPSHOT_STORAGE_KEY)
    );

    if (!storedSnapshot) {
      setResumeSnapshotMeta(null);
      setWorldError('No saved world snapshot was found on this device.');
      return;
    }

    assetPipelineVersionRef.current += 1;
    resetSpeechState();
    resetWorldState();
    setActiveInteraction(null);
    applyWorldSnapshot(storedSnapshot);
  }, [applyWorldSnapshot, resetSpeechState, resetWorldState, setActiveInteraction]);

  const handleReturnToMainMenu = useCallback(() => {
    assetPipelineVersionRef.current += 1;
    resetSpeechState();
    resetWorldState();
    setActiveInteraction(null);
    setActiveWorldId(null);
    setWorldPrompt(DEFAULT_WORLD_PROMPT);
    setWorldManifest(null);
    setWorldDraft(null);
    setWorldTitle('Moonlit Forest');
    setWorldFacts([...DEFAULT_WORLD_FACTS]);
    setSceneTags([...DEFAULT_SCENE_TAGS]);
    setCharacterCount(DEFAULT_CHARACTER_COUNT);
    setCharacterIdeas([...DEFAULT_CHARACTER_IDEAS]);
    setConfiguredSpawns([]);
    setCharacterRenderStates({});
    setPendingPipelineIds({});
    setPendingGeneratedRenderIds({});
    setWorldError(null);
    setSetupError(null);
    setIsGeneratingWorld(false);
    setIsWorldAgentPipelineComplete(false);
    setIsApplyingSetup(false);
    setIsGeneratingAssets(false);
    setAssetPipelineError(null);
    setAssetPipelineResults([]);
  }, [resetSpeechState, resetWorldState, setActiveInteraction]);

  const handleCharacterSetupSubmit = useCallback(async () => {
    const ideas = characterIdeas
      .slice(0, characterCount)
      .map((idea) => idea.trim())
      .filter(Boolean);

    if (ideas.length !== characterCount) {
      setSetupError('Enter a character idea for each requested slot before starting the scene.');
      return;
    }

    setIsApplyingSetup(true);
    setSetupError(null);

    try {
      const response = await fetch('/api/character-setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          characters: ideas.map((prompt) => ({ prompt })),
        }),
      });

      const payload = await response.json().catch(() => null);
      if (!response.ok || !payload || !Array.isArray(payload.characters)) {
        throw new Error(
          payload && typeof payload.error === 'string'
            ? payload.error
            : 'Character setup failed.'
        );
      }

      const definitions = payload.characters as CharacterSetupDefinition[];

      resetSpeechState();
      resetWorldState();
      setActiveInteraction(null);
      setConfiguredSpawns(buildRuntimeSpawns(definitions));
      setCharacterRenderStates({});
      setPendingPipelineIds(
        createPendingGeneratedRenderMap(definitions.map((definition) => definition.instanceId))
      );
      setPendingGeneratedRenderIds({});
      setAssetPipelineResults([]);
      setAssetPipelineError(null);

      const assetPipelineVersion = ++assetPipelineVersionRef.current;
      setIsGeneratingAssets(true);

      void (async () => {
        try {
          const pipelineResponse = await fetch('/api/character-pipeline', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              characters: ideas.map((description, index) => ({
                requestId: definitions[index]?.instanceId ?? slugifyCharacterId(inferDisplayName(description, index), index),
                preferredName:
                  definitions[index]?.displayName || inferDisplayName(description, index),
                description,
              })),
              options: {
                riggingStrategy: 'mixamo_manual',
              },
            }),
          });

          const pipelinePayload = await pipelineResponse.json().catch(() => null);
          if (assetPipelineVersionRef.current !== assetPipelineVersion) return;

          if (!pipelineResponse.ok || !pipelinePayload || !Array.isArray(pipelinePayload.results)) {
            throw new Error(
              pipelinePayload && typeof pipelinePayload.error === 'string'
                ? pipelinePayload.error
                : 'Character asset pipeline failed.'
            );
          }

          const pipelineResults = pipelinePayload.results as CharacterPipelineResult[];
          setAssetPipelineResults(pipelineResults);

          const runtimeAssetDetails = new Map(
            pipelineResults.map((result) => [
              result.requestId,
              {
                generatedAvatarUrl: toGeneratedAvatarProxyUrl(result.mesh3d?.glbUrl),
                generatedAvatarPreviewUrl: result.mesh3d?.previewUrl,
                generatedRiggedAvatarUrl: toGeneratedAvatarProxyUrl(
                  result.facialRigging.riggedGlbUrl ?? result.rigging.riggedGlbUrl
                ),
              },
            ])
          );
          const instancesWithGeneratedAvatars = pipelineResults
            .filter(
              (result) =>
                result.mesh3d?.glbUrl ||
                result.facialRigging.riggedGlbUrl ||
                result.rigging.riggedGlbUrl
            )
            .map((result) => result.requestId);
          const pipelineFailures = pipelineResults
            .filter((result) => result.stageErrors)
            .map((result) => ({
              requestId: result.requestId,
              ...result.stageErrors,
            }));

          setAssetPipelineError(
            instancesWithGeneratedAvatars.length > 0
              ? null
              : pipelineFailures.length > 0
                ? pipelineFailures
                    .map((failure) => {
                      const stageMessage =
                        failure.fal ??
                        failure.meshy ??
                        failure.facialRigging ??
                        failure.rigging ??
                        'Unknown pipeline failure';
                      return `${failure.requestId}: ${stageMessage}`;
                    })
                    .join(' | ')
                : null
          );

          setCharacterRenderStates((current) => {
            const next = { ...current };
            for (const instanceId of instancesWithGeneratedAvatars) {
              const runtimeDetails = runtimeAssetDetails.get(instanceId);
              next[instanceId] = {
                instanceId,
                stage: 'checking',
                source: 'generated',
                avatarUrl:
                  runtimeDetails?.generatedRiggedAvatarUrl ??
                  runtimeDetails?.generatedAvatarUrl ??
                  null,
                detail: 'Waiting for generated avatar proxy and GLTF load.',
              };
            }
            for (const result of pipelineResults) {
              if (instancesWithGeneratedAvatars.includes(result.requestId)) {
                continue;
              }
              if (!result.stageErrors) {
                continue;
              }
              const detail =
                result.stageErrors.fal ??
                result.stageErrors.meshy ??
                result.stageErrors.facialRigging ??
                result.stageErrors.rigging ??
                'Generated avatar pipeline completed without a GLB URL.';
              next[result.requestId] = {
                instanceId: result.requestId,
                stage: 'placeholder',
                source: 'fallback',
                avatarUrl: null,
                detail: `No generated avatar assigned. ${detail}`,
              };
            }
            return next;
          });

          setPendingGeneratedRenderIds(
            createPendingGeneratedRenderMap(instancesWithGeneratedAvatars)
          );
          setPendingPipelineIds({});

          setConfiguredSpawns((current) =>
            current.map((spawn) => {
              const runtimeDetails = runtimeAssetDetails.get(spawn.instanceId);
              if (!runtimeDetails) return spawn;

              return {
                ...spawn,
                ...runtimeDetails,
              };
            })
          );

          for (const [instanceId, runtimeDetails] of runtimeAssetDetails) {
            updateCharacterRuntimeDetails(instanceId, runtimeDetails);
          }
        } catch (error) {
          if (assetPipelineVersionRef.current !== assetPipelineVersion) return;
          setAssetPipelineResults([]);
          setAssetPipelineError(
            error instanceof Error ? error.message : 'Character asset pipeline failed.'
          );
          setPendingPipelineIds({});
          setPendingGeneratedRenderIds({});
        } finally {
          if (assetPipelineVersionRef.current === assetPipelineVersion) {
            setIsGeneratingAssets(false);
          }
        }
      })();
    } catch (error) {
      setSetupError(
        error instanceof Error ? error.message : 'Character setup failed.'
      );
    } finally {
      setIsApplyingSetup(false);
    }
  }, [
    characterCount,
    characterIdeas,
    resetSpeechState,
    resetWorldState,
    setActiveInteraction,
    updateCharacterRuntimeDetails,
  ]);


  useEffect(() => {
    if (FPS_MODE_ENABLED) return;

    setPlayerPosition(DEFAULT_PLAYER_POSITION);
    return () => {
      const { playerPosition } = useCharacterStore.getState();
      if (
        playerPosition &&
        playerPosition[0] === DEFAULT_PLAYER_POSITION[0] &&
        playerPosition[1] === DEFAULT_PLAYER_POSITION[1] &&
        playerPosition[2] === DEFAULT_PLAYER_POSITION[2]
      ) {
        setPlayerPosition(null);
      }
    };
  }, [setPlayerPosition]);

  // Keyboard: Escape closes dialogue
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        resetSpeechState();
        setActiveInteraction(null);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [resetSpeechState, setActiveInteraction]);

  useEffect(() => () => resetSpeechState(), [resetSpeechState]);

  useEffect(() => {
    if (previousActiveId.current && previousActiveId.current !== activeInteractionId) {
      resetSpeechState();
    }
    previousActiveId.current = activeInteractionId;
  }, [activeInteractionId, resetSpeechState]);

  const handleInteract = useCallback(
    (instanceId: string) => {
      if (!allCharactersRendered) return;
      if (activeInteractionId && activeInteractionId !== instanceId) {
        resetSpeechState();
      }
      setAction(instanceId, 'face_player');
      setActiveInteraction(instanceId);
    },
    [activeInteractionId, allCharactersRendered, resetSpeechState, setAction, setActiveInteraction]
  );

  const handleCharacterRenderStatus = useCallback((status: CharacterRenderStatus) => {
    setCharacterRenderStates((current) => {
      const previous = current[status.instanceId];
      if (
        previous &&
        previous.stage === status.stage &&
        previous.source === status.source &&
        previous.avatarUrl === status.avatarUrl &&
        previous.detail === status.detail
      ) {
        return current;
      }

      return {
        ...current,
        [status.instanceId]: status,
      };
    });

    setPendingGeneratedRenderIds((current) => {
      if (!current[status.instanceId]) {
        return current;
      }

      if (status.stage !== 'ready' && status.stage !== 'placeholder') {
        return current;
      }

      const next = { ...current };
      delete next[status.instanceId];
      return next;
    });
  }, [pendingPipelineIds]);

  const handlePlayerInput = useCallback(
    async (text: string, instanceId: string) => {
      const character = characters[instanceId];
      if (!character) return;
      resetSpeechState();
      const requestVersion = ++requestVersionRef.current;

      const isRequestCurrent = () =>
        requestVersionRef.current === requestVersion &&
        useCharacterStore.getState().activeInteractionId === instanceId;

      // 1. Add player turn to history
      const playerTurn: DialogueTurn = { role: 'player', text, timestamp: Date.now() };
      addDialogueTurn(instanceId, playerTurn);
      setListening(instanceId, true);

      try {
        // 2. Build dialogue context
        const ctx = buildDialogueContext(
          character,
          dialogueHistory[instanceId] ?? [],
          memory[instanceId] ?? { instanceId, entries: [], summary: '', lastSummarizedAt: 0 },
          text,
          worldFacts,
          sceneTags
        );

        // 3. Call Actor model via API route (keeps API key server-side)
        const response = await fetch('/api/actor-turn', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            context: ctx,
            memory: memory[instanceId] ?? { instanceId, entries: [], summary: '', lastSummarizedAt: 0 },
            turnIndex: (dialogueHistory[instanceId]?.length ?? 0) + 2,
          }),
        });

        const payload = await response.json().catch(() => null);
        if (!response.ok) {
          const message =
            payload && typeof payload.error === 'string'
              ? payload.error
              : `Actor API error: ${response.status}`;
          throw new Error(message);
        }
        const { turn, memorySummary } = payload as {
          turn: ActorTurn;
          memorySummary?: { summary: string; lastSummarizedAt: number } | null;
        };
        if (!isRequestCurrent()) return;

        // 4. Apply state changes
        setListening(instanceId, false);
        applyActorTurn(instanceId, turn);

        // 5. Add NPC turn to history
        const npcTurn: DialogueTurn = {
          role: 'npc',
          text: turn.spoken_text,
          emotion: turn.emotion,
          timestamp: Date.now(),
        };
        addDialogueTurn(instanceId, npcTurn);
        if (memorySummary) {
          updateMemorySummary(instanceId, memorySummary.summary, memorySummary.lastSummarizedAt);
        }

        // 6. Speak via TTS
        const archetype = getArchetype(character.archetypeId);
        const storedVoiceProfile =
          ALLOWED_VOICE_PROFILES.find(
            (voice) => voice === character.voiceProfileId || voice === archetype.voiceProfileId
          ) ?? AZURE_VOICE_FALLBACK;
        const voiceName = inferVoiceProfileId(
          `${character.displayName ?? ''} ${character.sourcePrompt ?? ''} ${character.contentSummary ?? ''}`,
          0,
          storedVoiceProfile
        );

        const hasAzureKey = Boolean(process.env.NEXT_PUBLIC_AZURE_SPEECH_KEY);
        if (hasAzureKey) {
          const { speakText } = await import('@/lib/voice/azureSpeech');
          await speakText(turn.spoken_text, {
            voiceName,
            speakingRate: 1.08,
            onStart: () => {
              if (!isRequestCurrent()) return;
              setSpeaking(instanceId, true);
            },
            onComplete: () => {
              if (!isRequestCurrent()) return;
              setSpeaking(instanceId, false);
              clearBlendshapes(instanceId);
            },
            onError: (err) => {
              console.warn('TTS error:', err);
              if (!isRequestCurrent()) return;
              setSpeaking(instanceId, false);
              clearBlendshapes(instanceId);
            },
          });
        } else {
          // Fallback: browser speech synthesis
          await speakTextMock(turn.spoken_text, {
            voiceName,
            speakingRate: 1.08,
            onStart: () => {
              if (!isRequestCurrent()) return;
              setSpeaking(instanceId, true);
            },
            onComplete: () => {
              if (!isRequestCurrent()) return;
              setSpeaking(instanceId, false);
              clearBlendshapes(instanceId);
            },
            onError: () => {
              if (!isRequestCurrent()) return;
              setSpeaking(instanceId, false);
              clearBlendshapes(instanceId);
            },
          });
        }
        } catch (err) {
        console.warn('Actor turn failed:', err);
        if (!isRequestCurrent()) return;
        setListening(instanceId, false);
        setSpeaking(instanceId, false);
        clearBlendshapes(instanceId);

        // Show error in dialogue history so it's visible
        addDialogueTurn(instanceId, {
          role: 'npc',
          text:
            err instanceof Error
              ? `[Error: ${err.message}]`
              : '[Error: actor response failed]',
          timestamp: Date.now(),
        });
      }
    },
    [
      characters,
      dialogueHistory,
      memory,
      addDialogueTurn,
      applyActorTurn,
      applyVisemeEvent,
      clearBlendshapes,
      setListening,
      setSpeaking,
      updateMemorySummary,
      resetSpeechState,
      worldFacts,
      sceneTags,
    ]
  );

  return (
    <main className="w-screen h-screen relative">
      {persistenceConfigured && sessionId && activeWorldId && (
        <PersistentWorldBridge
          sessionId={sessionId}
          worldInstanceId={activeWorldId}
        />
      )}

      {/* 3D Scene */}
      <Canvas
        camera={{ position: [0, 1.2, 5], fov: 60 }}
        shadows={{ type: PCFShadowMap }}
        className="absolute inset-0"
      >
        <Suspense fallback={null}>
          {worldManifest ? <WorldModuleRenderer manifest={worldManifest} /> : <DefaultRuntimeWorld />}

          {/* Physics layer — wraps colliders and player body */}
          <PhysicsWorld>
            {/* Invisible static colliders (ground + perimeter walls) */}
            <StaticColliders />

            {/* First-person player controller — disabled by default so
                OrbitControls remains active for testing.
                Set enabled={true} to switch to FPS mode. */}
            <PlayerController
              enabled={firstPersonReady && !activeId}
              spawnPosition={[0, 0.3, 4]}
            />
          </PhysicsWorld>

          {/* NPC System */}
          <NPCManager
            key={activeWorldId ?? 'default-world'}
            spawns={configuredSpawns}
            onInteract={handleInteract}
            pathfinder={pathfinder}
            onRenderStatusChange={handleCharacterRenderStatus}
            overlaysVisible={allCharactersRendered}
          />

          {/* Navmesh debug overlay — set visible={true} to inspect during dev */}
          <NavmeshDebug pathfinder={pathfinder} visible={false} />

          {/* Camera controls */}
          <OrbitControls
            ref={(value) => {
              orbitControlsRef.current = (value as OrbitControlsHandle | null) ?? null;
            }}
            enabled={!firstPersonReady || !!activeId}
            target={[0, 1.05, -2.5]}
            maxPolarAngle={Math.PI / 2.1}
            minDistance={2}
            maxDistance={15}
            panSpeed={activeId ? -0.9 : 1}
          />
          <TalkingCameraKeyboardControls
            enabled={Boolean(activeId)}
            controlsRef={orbitControlsRef}
          />
          {worldManifest ? (
            <SceneScreenshotCapture
              key={`${worldManifest.scene_id}-${runtimeCaptureCycle}`}
              manifest={worldManifest}
              captureCycle={runtimeCaptureCycle}
              onCapture={handleRuntimeSceneCapture}
              disabled={false}
              logPrefix="[runtime-scene-capture]"
              maxViews={3}
              maxWidth={960}
            />
          ) : null}
        </Suspense>
      </Canvas>

      {/* Controls HUD */}
      <ControlsHUD
        mode={firstPersonReady ? 'fps' : 'orbit'}
        hideWhenTalking
        activeConversation={!!activeId}
        visible={!showSetupPanel}
      />

      {/* Scene title card */}
      <SceneTitle
        visible={!showSetupPanel}
        title={worldTitle}
        subtitle={firstPersonReady ? 'Press F for first-person mode' : ''}
      />

      {/* NPC count indicator */}
      <div className="fixed bottom-4 right-4 text-white/40 text-xs pointer-events-none">
        {Object.keys(characters).length} NPC{Object.keys(characters).length !== 1 ? 's' : ''} in scene
      </div>

      {runtimeCaptureStatus ? (
        <div className="absolute top-16 left-4 z-20 rounded-lg border border-white/10 bg-black/60 px-3 py-2 text-xs text-white/75">
          {runtimeCaptureStatus}
        </div>
      ) : null}

      <div className="absolute top-4 right-4 z-10 flex items-center gap-3">
        <button
          onClick={() => setIsWorldSelectOpen(true)}
          className="bg-black/60 hover:bg-black/75 text-white text-xs px-3 py-1.5 rounded-lg transition-colors border border-white/10"
        >
          Worlds
        </button>

        <Link
          href="/impact"
          className="bg-black/60 hover:bg-black/75 text-white text-xs px-3 py-1.5 rounded-lg transition-colors border border-white/10"
        >
          Impact
        </Link>

        <Link
          href="/create"
          className="bg-indigo-600/80 hover:bg-indigo-500 text-white text-xs px-3 py-1.5 rounded-lg transition-colors"
        >
          Advanced World Builder
        </Link>
      </div>

      {false && (
        <div className="absolute left-4 bottom-16 z-50 w-80 rounded-2xl border border-white/10 bg-black/75 px-4 py-3 text-white">
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs uppercase tracking-[0.2em] text-white/45">
              Render Debug
            </p>
            <span className="text-[11px] text-white/55">
              {allCharactersRendered ? 'Ready' : 'Waiting'}
            </span>
          </div>

          <div className="mt-3 space-y-2 text-xs">
            {configuredSpawns.map((spawn) => {
              const status = characterRenderStates[spawn.instanceId];
              return (
                <div
                  key={spawn.instanceId}
                  className="rounded-xl border border-white/10 bg-white/5 px-3 py-2"
                >
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-medium text-white">
                      {spawn.displayName ?? spawn.instanceId}
                    </span>
                    <span className="text-white/55">
                      {status?.stage ?? 'pending'}
                    </span>
                  </div>
                  <div className="mt-1 text-[11px] text-white/45">
                    {status
                      ? `${status.source}${status.avatarUrl ? ` · ${status.avatarUrl}` : ''}`
                      : 'No render status reported yet.'}
                  </div>
                  {(pendingPipelineIds[spawn.instanceId] || pendingGeneratedRenderIds[spawn.instanceId]) && (
                    <div className="mt-1 text-[11px] text-sky-200/70">
                      {pendingPipelineIds[spawn.instanceId]
                        ? 'Waiting for generated character pipeline result.'
                        : 'Waiting for generated avatar proxy and GLTF load.'}
                    </div>
                  )}
                  {status?.detail && (
                    <div className="mt-1 text-[11px] text-amber-200/70">
                      {status.detail}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Dialogue UI */}
      <DialogueOverlay onPlayerInput={handlePlayerInput} />

      {showWorldSetup && (
        <div className="absolute inset-0 z-[70] bg-black/70 backdrop-blur-sm flex items-center justify-center px-4 pointer-events-none">
          <div className="w-full max-w-3xl rounded-3xl border border-white/10 bg-zinc-950/95 shadow-2xl p-6 md:p-8 text-white pointer-events-auto">
            <div className="flex flex-col gap-2">
              <p className="text-xs uppercase tracking-[0.3em] text-white/35">
                World Setup
              </p>
              <h1 className="text-3xl md:text-4xl font-semibold tracking-tight">
                Describe your world
              </h1>
              <p className="text-sm text-white/50 leading-relaxed">
                Agents will build the scene, then you'll choose who lives in it.
              </p>
            </div>

            <div className="mt-6">
              <textarea
                value={worldPrompt}
                onChange={(event) => setWorldPrompt(event.target.value)}
                rows={4}
                disabled={isGeneratingWorld || (!isWorldAgentPipelineComplete && !!worldManifest)}
                placeholder="A moonlit magical forest with ancient ruins, drifting lanterns, and soft blue fog…"
                className="w-full rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-white placeholder:text-white/20 outline-none focus:border-indigo-400/60 transition-colors resize-none"
              />
            </div>

            {showWorldAgentProgress && (
              <div className="mt-4 rounded-2xl border border-white/10 bg-black/35 p-2">
                <div className="relative min-h-[300px] overflow-hidden rounded-[18px] border border-white/6 bg-black/25">
                  <AgentProgress
                    events={worldBuildEvents}
                    prompt={worldPrompt.trim()}
                    elapsed={worldBuildElapsed}
                  />
                </div>
              </div>
            )}

            {resumeSnapshotMeta && (
              <div className="mt-4 rounded-2xl border border-emerald-500/20 bg-emerald-500/10 p-4">
                <p className="text-xs uppercase tracking-[0.24em] text-emerald-100/75">
                  Resume Last World
                </p>
                <div className="mt-3 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                  <div>
                    <p className="text-sm font-medium text-white">
                      {resumeSnapshotMeta.worldTitle}
                    </p>
                    <p className="mt-1 text-xs text-emerald-50/75">
                      {resumeSnapshotMeta.configuredSpawnCount > 0
                        ? `${resumeSnapshotMeta.configuredSpawnCount} character${resumeSnapshotMeta.configuredSpawnCount === 1 ? '' : 's'} already staged.`
                        : 'World generated and ready to continue.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleResumeStoredWorld}
                    disabled={isGeneratingWorld}
                    className="rounded-xl border border-emerald-300/30 bg-emerald-400/15 px-4 py-2 text-sm font-medium text-emerald-50 transition-colors hover:bg-emerald-400/25 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    Resume world
                  </button>
                </div>
              </div>
            )}

            {worldError && (
              <div className="mt-4 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-200">
                {worldError}
              </div>
            )}

            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={handleWorldSetupSubmit}
                disabled={
                  isGeneratingWorld ||
                  (!isWorldAgentPipelineComplete && !!worldManifest) ||
                  !worldPrompt.trim()
                }
                className="rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {isGeneratingWorld || (!isWorldAgentPipelineComplete && !!worldManifest)
                  ? 'Building…'
                  : 'Continue →'}
              </button>
            </div>
          </div>
        </div>
      )}

      {showSetupPanel && (
        <CharacterSetupPanel
          count={characterCount}
          ideas={characterIdeas}
          isSubmitting={isApplyingSetup || isBootstrappingScene}
          isLocked={isApplyingSetup || isBootstrappingScene}
          error={setupError}
          title={isBootstrappingScene ? 'Rendering your characters' : undefined}
          description={
            isBootstrappingScene
              ? 'The experience stays on this first screen until every requested character becomes visible in the world. Generated avatars may still resolve to placeholders if their final GLB does not render cleanly.'
              : `Your characters will be generated into this world: ${worldPrompt.trim()}`
              
          }
          assetPipelineStatus={
            isBootstrappingScene
              ? isGeneratingAssets
                ? 'Preparing concept art, 3D conversion, rigging metadata, and final render state.'
                : 'Waiting for each requested character to reach a visible rendered state.'
              : isGeneratingAssets
                ? 'Preparing concept art, 3D conversion, and rigging metadata in the background.'
              : assetPipelineResults.length > 0
                ? `Completed ${assetPipelineResults.length} generated character pipeline run${assetPipelineResults.length === 1 ? '' : 's'}.`
                : null
          }
          assetPipelineError={assetPipelineError}
          onCountChange={handleCharacterCountChange}
          onIdeaChange={handleCharacterIdeaChange}
          onSubmit={handleCharacterSetupSubmit}
        />
      )}

      {sessionId && (
        <WorldSelect
          open={isWorldSelectOpen}
          onClose={() => setIsWorldSelectOpen(false)}
          onSelectWorld={(worldInstanceId) => setActiveWorldId(worldInstanceId)}
          sessionId={sessionId}
        />
      )}
    </main>
  );
}
