import { describe, expect, it } from "vitest";

import {
  CompiledSceneManifestSchema,
  parsePlanningRequest,
  PlanningResponseSchema,
  ResolvedAnchorSchema,
  RuntimeSocketSchema,
  ScenePlanningToolCallSchema,
} from "../index";

const validDraft = {
  scene_id: "moonlit-forest-v0",
  dsl_version: "0.1",
  world_family: "magical_forest",
  layout: {
    modules: [
      {
        module_id: "forest_path_A",
        instance_id: "m1",
        transform: {
          position: [0, 0, 0],
          rotation: [0, 0, 0],
          scale: [1, 1, 1],
        },
      },
    ],
    connections: [],
  },
  atmosphere: {
    skybox: "night_fog_soft",
    lighting: "moonlit_blue",
    fog_density: 0.25,
    ambient_audio: "forest_wind_low",
  },
  props: [],
  ui: {
    subtitle_mode: "bottom_center",
    talk_prompt: true,
    world_journal: true,
    debug_panel: true,
  },
  constraints: {
    max_props: 4,
    max_budget_points: 20,
    interaction_radius: 3,
  },
} as const;

describe("orchestrator schema", () => {
  it("parses planning requests with defaults", () => {
    const request = parsePlanningRequest({
      prompt: "Moonlit magical forest with lanterns.",
    });

    expect(request.provider).toBe("stub");
    expect(request.max_iterations).toBe(3);
  });

  it("rejects unknown tool calls", () => {
    const result = ScenePlanningToolCallSchema.safeParse({
      tool_name: "delete_files",
      arguments: {},
    });

    expect(result.success).toBe(false);
  });

  it("accepts typed planning responses", () => {
    const result = PlanningResponseSchema.safeParse({
      provider: "stub",
      director_turn: {
        intent: {
          prompt: "Moonlit magical forest with lanterns.",
          world_family_hint: "magical_forest",
          environment_tags: ["forest"],
          mood_tags: ["moonlit"],
          object_motifs: ["lanterns"],
          complexity: "medium",
        },
        draft: validDraft,
        tool_calls: [
          {
            tool_name: "validate_scene",
            arguments: {
              draft: validDraft,
            },
          },
        ],
      },
      tool_results: [
        {
          tool_name: "validate_scene",
          ok: true,
          issues: [],
          budget: {
            module_points: 5,
            prop_points: 0,
            total_points: 5,
            max_budget_points: 20,
          },
        },
      ],
      validation_issues: [],
    });

    expect(result.success).toBe(true);
  });

  it("accepts compiled manifests with render and runtime contracts", () => {
    const result = CompiledSceneManifestSchema.safeParse({
      scene_id: "moonlit-forest-v0",
      dsl_version: "0.1",
      world_family: "magical_forest",
      modules: [
        {
          instance_id: "m1",
          module_id: "forest_path_A",
          tags: ["forest", "path"],
          color: "#345f4a",
          transform: {
            position: [0, 0, 0],
            rotation: [0, 0, 0],
            scale: [1, 1, 1],
          },
          size: [12, 4, 12],
          connectors: [
            {
              id: "entry_south",
              type: "path",
              world_position: [0, 0, 6],
            },
          ],
          anchors: [
            {
              id: "anchor_lantern_02",
              kind: "prop",
              tags: ["hanging", "path_edge"],
              world_position: [4, 2, -1],
            },
          ],
        },
      ],
      connections: [],
      props: [
        {
          prop_id: "lantern_hanging",
          anchor_ref: "m1.anchor_lantern_02",
          attached_module_instance_id: "m1",
          world_position: [4, 2, -1],
          size: [1, 2, 1],
          color: "#ffd86b",
        },
      ],
      atmosphere: validDraft.atmosphere,
      ui: validDraft.ui,
      constraints: validDraft.constraints,
      budget: {
        module_points: 5,
        prop_points: 1,
        total_points: 6,
        max_budget_points: 20,
      },
      render_plan: {
        version: "0.1",
        theme: {
          world_family: "magical_forest",
          palette_id: "forest",
          lighting_preset_id: "forest_moonlit",
          environment_preset_id: "forest_moonlit",
          ground_preset_id: "dirt_path",
        },
        nodes: [
          {
            node_id: "module:m1",
            kind: "module_recipe",
            source_module_instance_id: "m1",
            source_module_id: "forest_path_A",
            template_id: "path_segment",
            theme_variant: "forest",
            surface_id: "dirt_path",
            transform: {
              position: [0, 0, 0],
              rotation: [0, 0, 0],
              scale: [1, 1, 1],
            },
            size: [12, 4, 12],
            opening_sides: ["south", "north"],
            params: {
              width: 12,
              depth: 12,
              variant: "forest_path",
            },
          },
          {
            node_id: "prop:m1.anchor_lantern_02",
            kind: "prop_recipe",
            source_prop_id: "lantern_hanging",
            source_anchor_ref: "m1.anchor_lantern_02",
            template_id: "lantern",
            theme_variant: "forest",
            world_position: [4, 2, -1],
            params: {
              variant: "hanging_lantern",
              emissive: true,
            },
          },
        ],
      },
      runtime_surfaces: {
        walkable_footprints: [
          {
            module_instance_id: "m1",
            surface_kind: "path",
            transform: {
              position: [0, 0, 0],
              rotation: [0, 0, 0],
              scale: [1, 1, 1],
            },
            size: [12, 4, 12],
          },
        ],
        sockets: [
          {
            socket_id: "socket_anchor_lantern_02",
            role: "prop_attach",
            module_instance_id: "m1",
            world_position: [4, 2, -1],
            tags: ["hanging", "path_edge"],
            source_anchor_id: "anchor_lantern_02",
          },
        ],
      },
      trace: {
        request_id: "local-compile",
        snapshot_id: "registry-live",
        iteration_count: 0,
        termination_reason: "compiled",
        stage_latencies_ms: {},
      },
    });

    expect(result.success).toBe(true);
  });

  it("accepts forward-compatible anchor and socket roles", () => {
    const anchor = ResolvedAnchorSchema.safeParse({
      id: "anchor_spawn_01",
      kind: "character_spawn",
      tags: ["conversation", "default_spawn"],
      world_position: [0, 0, 0],
    });

    const socket = RuntimeSocketSchema.safeParse({
      socket_id: "npc_spawn_01",
      role: "npc_spawn",
      module_instance_id: "m1",
      world_position: [0, 0, 0],
      tags: ["conversation", "default_spawn"],
    });

    expect(anchor.success).toBe(true);
    expect(socket.success).toBe(true);
  });

  it("rejects invalid render metadata in compiled manifests", () => {
    const result = CompiledSceneManifestSchema.safeParse({
      scene_id: "moonlit-forest-v0",
      dsl_version: "0.1",
      world_family: "magical_forest",
      modules: [
        {
          instance_id: "m1",
          module_id: "forest_path_A",
          tags: ["forest", "path"],
          color: "#345f4a",
          transform: {
            position: [0, 0, 0],
            rotation: [0, 0, 0],
            scale: [1, 1, 1],
          },
          size: [12, 4, 12],
          connectors: [
            {
              id: "entry_south",
              type: "path",
              world_position: [0, 0, 6],
            },
          ],
          anchors: [
            {
              id: "anchor_lantern_02",
              kind: "prop",
              tags: ["hanging", "path_edge"],
              world_position: [4, 2, -1],
            },
          ],
        },
      ],
      connections: [],
      props: [
        {
          prop_id: "lantern_hanging",
          anchor_ref: "m1.anchor_lantern_02",
          attached_module_instance_id: "m1",
          world_position: [4, 2, -1],
          size: [1, 2, 1],
          color: "#ffd86b",
        },
      ],
      atmosphere: validDraft.atmosphere,
      ui: validDraft.ui,
      constraints: validDraft.constraints,
      budget: {
        module_points: 5,
        prop_points: 1,
        total_points: 6,
        max_budget_points: 20,
      },
      render_plan: {
        version: "0.1",
        theme: {
          world_family: "magical_forest",
          palette_id: "forest",
          lighting_preset_id: "forest_moonlit",
          environment_preset_id: "forest_moonlit",
          ground_preset_id: "not_a_surface",
        },
        nodes: [
          {
            node_id: "module:m1",
            kind: "module_recipe",
            source_module_instance_id: "m1",
            source_module_id: "forest_path_A",
            template_id: "totally_new_template",
            theme_variant: "forest",
            surface_id: "dirt_path",
            transform: {
              position: [0, 0, 0],
              rotation: [0, 0, 0],
              scale: [1, 1, 1],
            },
            size: [12, 4, 12],
            opening_sides: ["south", "north"],
            params: {
              width: 12,
              depth: 12,
            },
          },
        ],
      },
      runtime_surfaces: {
        walkable_footprints: [
          {
            module_instance_id: "m1",
            surface_kind: "path",
            transform: {
              position: [0, 0, 0],
              rotation: [0, 0, 0],
              scale: [1, 1, 1],
            },
            size: [12, 4, 12],
          },
        ],
        sockets: [
          {
            socket_id: "socket_anchor_lantern_02",
            role: "prop_attach",
            module_instance_id: "m1",
            world_position: [4, 2, -1],
            tags: ["hanging", "path_edge"],
            source_anchor_id: "anchor_lantern_02",
          },
        ],
      },
      trace: {
        request_id: "local-compile",
        snapshot_id: "registry-live",
        iteration_count: 0,
        termination_reason: "compiled",
        stage_latencies_ms: {},
      },
    });

    expect(result.success).toBe(false);
  });
});
