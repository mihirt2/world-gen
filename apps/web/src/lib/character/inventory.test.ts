import { describe, expect, it } from 'vitest';
import type { CompiledSceneManifest } from '@world-gen/scene-schema';

import {
  planCharacterSpawns,
  resolvePromptCharacters,
} from './inventory';

function makeManifest(overrides?: Partial<CompiledSceneManifest>): CompiledSceneManifest {
  return {
    scene_id: 'forest-picnic-clearing',
    dsl_version: '0.1',
    world_family: 'magical_forest',
    modules: [
      {
        instance_id: 'm1',
        module_id: 'forest_camp_J',
        tags: ['forest'],
        color: '#345f4a',
        transform: {
          position: [0, 0, 0],
          rotation: [0, 0, 0],
          scale: [1, 1, 1],
        },
        size: [18, 4, 18],
        connectors: [],
        anchors: [],
      },
    ],
    connections: [],
    props: [],
    atmosphere: {
      skybox: 'bright_day',
      lighting: 'bright_daylight',
      fog_density: 0.05,
      ambient_audio: 'forest_day_ambient',
    },
    ui: {
      subtitle_mode: 'bottom_center',
      talk_prompt: true,
      world_journal: true,
      debug_panel: true,
    },
    constraints: {
      max_props: 8,
      max_budget_points: 30,
      interaction_radius: 3,
    },
    budget: {
      module_points: 5,
      prop_points: 0,
      total_points: 5,
      max_budget_points: 30,
    },
    render_plan: {
      version: '0.1',
      theme: {
        world_family: 'magical_forest',
        palette_id: 'forest',
        lighting_preset_id: 'bright_daylight',
        environment_preset_id: 'bright_day',
        ground_preset_id: 'forest_ground',
      },
      nodes: [],
    },
    runtime_surfaces: {
      walkable_footprints: [],
      sockets: [
        {
          socket_id: 'm1.npc_spawn_01',
          role: 'npc_spawn',
          module_instance_id: 'm1',
          world_position: [0, 0, -2],
          tags: ['conversation'],
        },
      ],
    },
    trace: {
      request_id: 'plan-test',
      snapshot_id: 'registry-live',
      iteration_count: 1,
      termination_reason: 'compiled',
      stage_latencies_ms: {},
      seer_views_captured: 0,
      visual_revision_applied: false,
      director_model: 'test',
      refiner_model: 'test',
    },
    ...overrides,
  };
}

describe('resolvePromptCharacters', () => {
  it('maps known inventory characters from the prompt', () => {
    const resolution = resolvePromptCharacters(
      'bright forest with tables, harry potter is standing by me',
    );

    expect(resolution.missingCharacterMentions).toEqual([]);
    expect(resolution.knownCharacters).toHaveLength(1);
    expect(resolution.knownCharacters[0]?.displayName).toBe('Harry Potter');
    expect(resolution.knownCharacters[0]?.archetypeId).toBe('young_supportive_wizard');
  });

  it('flags unknown characters for the stub path', () => {
    const resolution = resolvePromptCharacters(
      'bright forest at sunrise, gandalf is standing by me',
    );

    expect(resolution.knownCharacters).toHaveLength(0);
    expect(resolution.missingCharacterMentions).toEqual(['Gandalf']);
  });
});

describe('planCharacterSpawns', () => {
  it('uses npc spawn sockets from the compiled manifest', () => {
    const resolution = resolvePromptCharacters(
      'bright forest with tables, harry potter is standing by me',
    );
    const manifest = makeManifest();

    const spawns = planCharacterSpawns(manifest, resolution.knownCharacters);

    expect(spawns).toHaveLength(1);
    expect(spawns[0]?.spawnAnchor).toBe('m1.npc_spawn_01');
    expect(spawns[0]?.position).toEqual([0, 0, -2]);
  });

  it('falls back near the first module when no npc socket exists', () => {
    const resolution = resolvePromptCharacters(
      'bright forest, harry potter is standing by me, hermione is standing nearby',
    );
    const manifest = makeManifest({
      runtime_surfaces: {
        walkable_footprints: [],
        sockets: [],
      },
    });

    const spawns = planCharacterSpawns(manifest, resolution.knownCharacters);

    expect(spawns).toHaveLength(2);
    expect(spawns[0]?.position).toEqual([0, 0, -1.8]);
    expect(spawns[1]?.position).toEqual([1.8, 0, -2.4]);
  });
});
