import { describe, expect, it } from "vitest";

import {
  parsePlanningRequest,
  PlanningResponseSchema,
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
});
