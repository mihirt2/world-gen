import { describe, expect, it } from 'vitest';
import {
  findMissingCharacterSpawns,
  planCharacterSpawnSync,
  type CharacterSpawnConfig,
} from './spawnPlan';

describe('planCharacterSpawnSync', () => {
  it('spawns new characters and despawns removed ones', () => {
    const previous: CharacterSpawnConfig[] = [
      {
        instanceId: 'elara_01',
        archetypeId: 'young_supportive_wizard',
        spawnAnchor: 'anchor_npc_01',
        position: [0, 0, -3],
        sceneRole: 'companion',
      },
    ];

    const next: CharacterSpawnConfig[] = [
      {
        instanceId: 'aldric_01',
        archetypeId: 'ancient_scholar',
        spawnAnchor: 'anchor_npc_02',
        position: [2.5, 0, -2],
        sceneRole: 'quest_giver',
      },
    ];

    expect(planCharacterSpawnSync(previous, next)).toEqual({
      spawn: [next[0]],
      despawn: ['elara_01'],
      reposition: [],
    });
  });

  it('repositions stable characters without resetting their identity', () => {
    const previous: CharacterSpawnConfig[] = [
      {
        instanceId: 'elara_01',
        archetypeId: 'young_supportive_wizard',
        spawnAnchor: 'anchor_npc_01',
        position: [0, 0, -3],
        sceneRole: 'companion',
      },
    ];

    const next: CharacterSpawnConfig[] = [
      {
        instanceId: 'elara_01',
        archetypeId: 'young_supportive_wizard',
        spawnAnchor: 'anchor_npc_01',
        position: [1, 0, -1],
        sceneRole: 'companion',
      },
    ];

    expect(planCharacterSpawnSync(previous, next)).toEqual({
      spawn: [],
      despawn: [],
      reposition: [{ instanceId: 'elara_01', position: [1, 0, -1] }],
    });
  });

  it('respawns a character when its archetype metadata changes', () => {
    const previous: CharacterSpawnConfig[] = [
      {
        instanceId: 'npc_01',
        archetypeId: 'young_supportive_wizard',
        spawnAnchor: 'anchor_npc_01',
        position: [0, 0, 0],
      },
    ];

    const next: CharacterSpawnConfig[] = [
      {
        instanceId: 'npc_01',
        archetypeId: 'ancient_scholar',
        spawnAnchor: 'anchor_npc_01',
        position: [0, 0, 0],
      },
    ];

    expect(planCharacterSpawnSync(previous, next)).toEqual({
      spawn: [next[0]],
      despawn: ['npc_01'],
      reposition: [],
    });
  });

  it('does not respawn a character when only generated avatar metadata changes', () => {
    const previous: CharacterSpawnConfig[] = [
      {
        instanceId: 'npc_01',
        archetypeId: 'young_supportive_wizard',
        spawnAnchor: 'anchor_npc_01',
        position: [0, 0, 0],
      },
    ];

    const next: CharacterSpawnConfig[] = [
      {
        ...previous[0],
        generatedAvatarUrl: 'https://example.com/generated/npc_01.glb',
        generatedRiggedAvatarUrl: 'https://example.com/generated/npc_01_rigged.glb',
      },
    ];

    expect(planCharacterSpawnSync(previous, next)).toEqual({
      spawn: [],
      despawn: [],
      reposition: [],
    });
  });
});

describe('findMissingCharacterSpawns', () => {
  it('returns only desired characters that are currently missing', () => {
    const desired: CharacterSpawnConfig[] = [
      {
        instanceId: 'elara_01',
        archetypeId: 'young_supportive_wizard',
        spawnAnchor: 'anchor_npc_01',
        position: [0, 0, -3],
        sceneRole: 'companion',
      },
      {
        instanceId: 'aldric_01',
        archetypeId: 'ancient_scholar',
        spawnAnchor: 'anchor_npc_02',
        position: [2.5, 0, -2],
        sceneRole: 'quest_giver',
      },
    ];

    expect(findMissingCharacterSpawns(['elara_01'], desired)).toEqual([desired[1]]);
    expect(findMissingCharacterSpawns(['elara_01', 'aldric_01'], desired)).toEqual([]);
  });
});
