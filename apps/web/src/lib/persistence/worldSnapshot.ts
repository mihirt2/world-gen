import type { CompiledSceneManifest } from '@world-gen/scene-schema';
import type { CharacterSpawnConfig } from '../character/spawnPlan';

export interface PersistedWorldSnapshot {
  version: 1;
  savedAt: number;
  activeWorldId: string | null;
  worldPrompt: string;
  worldTitle: string;
  worldFacts: string[];
  sceneTags: string[];
  worldManifest: CompiledSceneManifest;
  characterCount: number;
  characterIdeas: string[];
  configuredSpawns: CharacterSpawnConfig[];
}

export interface PersistedWorldSnapshotMeta {
  worldTitle: string;
  savedAt: number;
  characterCount: number;
  configuredSpawnCount: number;
}

export interface StoredWorldRestoreDecision {
  persistedView: string | null;
  navigationType?: string | null;
}

export interface RestoredCharacterRenderStatus {
  instanceId: string;
  stage: 'ready';
  source: 'generated' | 'archetype' | 'fallback';
  avatarUrl?: string | null;
  detail?: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((entry) => typeof entry === 'string');
}

function isNumberTriplet(value: unknown): value is [number, number, number] {
  return (
    Array.isArray(value) &&
    value.length === 3 &&
    value.every((entry) => typeof entry === 'number' && Number.isFinite(entry))
  );
}

function isCharacterSpawnConfig(value: unknown): value is CharacterSpawnConfig {
  if (!isRecord(value)) return false;

  return (
    typeof value.instanceId === 'string' &&
    typeof value.archetypeId === 'string' &&
    typeof value.spawnAnchor === 'string' &&
    isNumberTriplet(value.position) &&
    (value.sceneRole === undefined || typeof value.sceneRole === 'string') &&
    (value.displayName === undefined || typeof value.displayName === 'string') &&
    (value.roleLabel === undefined || typeof value.roleLabel === 'string') &&
    (value.personaPrompt === undefined || typeof value.personaPrompt === 'string') &&
    (value.contentSummary === undefined || typeof value.contentSummary === 'string') &&
    (value.sourcePrompt === undefined || typeof value.sourcePrompt === 'string') &&
    (value.voiceProfileId === undefined || typeof value.voiceProfileId === 'string') &&
    (value.generatedAvatarUrl === undefined || typeof value.generatedAvatarUrl === 'string') &&
    (value.generatedAvatarPreviewUrl === undefined ||
      typeof value.generatedAvatarPreviewUrl === 'string') &&
    (value.generatedRiggedAvatarUrl === undefined ||
      typeof value.generatedRiggedAvatarUrl === 'string')
  );
}

export function buildPersistedWorldSnapshot(
  input: Omit<PersistedWorldSnapshot, 'version' | 'savedAt'>
): PersistedWorldSnapshot {
  return {
    version: 1,
    savedAt: Date.now(),
    ...input,
  };
}

export function parsePersistedWorldSnapshot(raw: string | null): PersistedWorldSnapshot | null {
  if (!raw) return null;

  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!isRecord(parsed)) return null;
    if (parsed.version !== 1) return null;
    if (typeof parsed.savedAt !== 'number' || !Number.isFinite(parsed.savedAt)) return null;
    if (parsed.activeWorldId !== null && typeof parsed.activeWorldId !== 'string') return null;
    if (typeof parsed.worldPrompt !== 'string' || typeof parsed.worldTitle !== 'string') {
      return null;
    }
    if (!isStringArray(parsed.worldFacts) || !isStringArray(parsed.sceneTags)) return null;
    if (typeof parsed.characterCount !== 'number' || !Number.isFinite(parsed.characterCount)) {
      return null;
    }
    if (!isStringArray(parsed.characterIdeas)) return null;
    if (!Array.isArray(parsed.configuredSpawns) || !parsed.configuredSpawns.every(isCharacterSpawnConfig)) {
      return null;
    }
    if (!isRecord(parsed.worldManifest)) return null;

    return {
      version: 1,
      savedAt: parsed.savedAt,
      activeWorldId: parsed.activeWorldId,
      worldPrompt: parsed.worldPrompt,
      worldTitle: parsed.worldTitle,
      worldFacts: parsed.worldFacts,
      sceneTags: parsed.sceneTags,
      worldManifest: parsed.worldManifest as CompiledSceneManifest,
      characterCount: parsed.characterCount,
      characterIdeas: parsed.characterIdeas,
      configuredSpawns: parsed.configuredSpawns,
    };
  } catch {
    return null;
  }
}

export function toPersistedWorldSnapshotMeta(
  snapshot: PersistedWorldSnapshot
): PersistedWorldSnapshotMeta {
  return {
    worldTitle: snapshot.worldTitle,
    savedAt: snapshot.savedAt,
    characterCount: snapshot.characterCount,
    configuredSpawnCount: snapshot.configuredSpawns.length,
  };
}

export function shouldAutoResumeStoredWorld({
  persistedView,
  navigationType,
}: StoredWorldRestoreDecision): boolean {
  return persistedView === 'world' && navigationType === 'reload';
}

export function buildRestoredCharacterRenderStates(
  configuredSpawns: CharacterSpawnConfig[]
): Record<string, RestoredCharacterRenderStatus> {
  return Object.fromEntries(
    configuredSpawns.map((spawn) => {
      const restoredAvatarUrl =
        spawn.generatedRiggedAvatarUrl ?? spawn.generatedAvatarUrl ?? null;
      const source = restoredAvatarUrl ? 'generated' : 'archetype';

      return [
        spawn.instanceId,
        {
          instanceId: spawn.instanceId,
          stage: 'ready',
          source,
          avatarUrl: restoredAvatarUrl,
          detail: restoredAvatarUrl
            ? 'Restored from saved world snapshot.'
            : 'Restored from saved world snapshot using archetype avatar.',
        },
      ] satisfies [string, RestoredCharacterRenderStatus];
    })
  );
}
