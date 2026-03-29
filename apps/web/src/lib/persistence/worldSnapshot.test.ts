import { describe, expect, it, vi } from 'vitest';
import {
  buildPersistedWorldSnapshot,
  buildRestoredCharacterRenderStates,
  parsePersistedWorldSnapshot,
  shouldAutoResumeStoredWorld,
  toPersistedWorldSnapshotMeta,
} from './worldSnapshot';

describe('parsePersistedWorldSnapshot', () => {
  it('returns null for malformed JSON', () => {
    expect(parsePersistedWorldSnapshot('{')).toBeNull();
  });

  it('returns null for snapshots with an invalid spawn shape', () => {
    expect(
      parsePersistedWorldSnapshot(
        JSON.stringify({
          version: 1,
          savedAt: Date.now(),
          activeWorldId: null,
          worldPrompt: 'forest',
          worldTitle: 'Forest',
          worldFacts: ['A forest'],
          sceneTags: ['forest'],
          worldManifest: { scene_id: 'forest' },
          characterCount: 1,
          characterIdeas: ['wizard'],
          configuredSpawns: [{ instanceId: 'npc_01' }],
        })
      )
    ).toBeNull();
  });
});

describe('buildPersistedWorldSnapshot', () => {
  it('round-trips a valid snapshot payload', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-03-29T12:00:00.000Z'));

    const snapshot = buildPersistedWorldSnapshot({
      activeWorldId: 'world_123',
      worldPrompt: 'A bright forest with floating lanterns.',
      worldTitle: 'Bright Forest',
      worldFacts: ['Lanterns drift between the trees.'],
      sceneTags: ['forest', 'bright'],
      worldManifest: { scene_id: 'bright_forest' } as never,
      characterCount: 2,
      characterIdeas: ['Harry Potter', 'Hermione Granger'],
      configuredSpawns: [
        {
          instanceId: 'harry_01',
          archetypeId: 'young_supportive_wizard',
          spawnAnchor: 'anchor_1',
          position: [0, 0, -2],
          displayName: 'Harry Potter',
          personaPrompt: 'You are Harry Potter.',
        },
      ],
    });

    const parsed = parsePersistedWorldSnapshot(JSON.stringify(snapshot));

    expect(parsed).toEqual(snapshot);
    expect(toPersistedWorldSnapshotMeta(snapshot)).toEqual({
      worldTitle: 'Bright Forest',
      savedAt: snapshot.savedAt,
      characterCount: 2,
      configuredSpawnCount: 1,
    });

    vi.useRealTimers();
  });
});

describe('shouldAutoResumeStoredWorld', () => {
  it('does not auto-resume on a normal page load even when a world snapshot exists', () => {
    expect(
      shouldAutoResumeStoredWorld({
        persistedView: 'world',
        navigationType: 'navigate',
      })
    ).toBe(false);
  });

  it('auto-resumes when the current tab reloads from an active world', () => {
    expect(
      shouldAutoResumeStoredWorld({
        persistedView: 'world',
        navigationType: 'reload',
      })
    ).toBe(true);
  });
});

describe('buildRestoredCharacterRenderStates', () => {
  it('marks restored generated avatars and archetype avatars as ready', () => {
    expect(
      buildRestoredCharacterRenderStates([
        {
          instanceId: 'generated_01',
          archetypeId: 'young_supportive_wizard',
          spawnAnchor: 'anchor_1',
          position: [0, 0, -2],
          generatedRiggedAvatarUrl: '/avatars/generated_01.glb',
        },
        {
          instanceId: 'archetype_01',
          archetypeId: 'ancient_scholar',
          spawnAnchor: 'anchor_2',
          position: [1, 0, -2],
        },
      ])
    ).toEqual({
      generated_01: {
        instanceId: 'generated_01',
        stage: 'ready',
        source: 'generated',
        avatarUrl: '/avatars/generated_01.glb',
        detail: 'Restored from saved world snapshot.',
      },
      archetype_01: {
        instanceId: 'archetype_01',
        stage: 'ready',
        source: 'archetype',
        avatarUrl: null,
        detail: 'Restored from saved world snapshot using archetype avatar.',
      },
    });
  });
});
