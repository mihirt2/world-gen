import { describe, expect, it } from "vitest";

import type { SceneSpecDraft } from "@world-gen/scene-schema";

import { executePlanningToolCall, executePlanningToolCalls } from "../tools";

const validDraft: SceneSpecDraft = {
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
      {
        module_id: "forest_clearing_B",
        instance_id: "m2",
        transform: {
          position: [0, 0, -15],
          rotation: [0, 0, 0],
          scale: [1, 1, 1],
        },
      },
    ],
    connections: [{ from: "m1.exit_north", to: "m2.entry_south" }],
  },
  atmosphere: {
    skybox: "night_fog_soft",
    lighting: "moonlit_blue",
    fog_density: 0.25,
    ambient_audio: "forest_wind_low",
  },
  props: [
    {
      prop_id: "lantern_hanging",
      anchor_ref: "m1.anchor_lantern_02",
    },
  ],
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
  visual_overrides: {
    module_overrides: [],
    prop_overrides: [],
    light_overrides: [],
  },
};

describe("planning tools", () => {
  it("lists filtered modules", () => {
    const result = executePlanningToolCall({
      tool_name: "list_modules",
      arguments: {
        world_family: "magical_forest",
        required_tags: ["path"],
      },
    });

    expect(result.tool_name).toBe("list_modules");

    if (result.tool_name !== "list_modules") {
      throw new Error("Expected list_modules result.");
    }

    expect(result.modules.some((module) => module.module_id === "forest_path_A")).toBe(true);
  });

  it("validates drafts through the bounded tool surface", () => {
    const result = executePlanningToolCall({
      tool_name: "validate_scene",
      arguments: {
        draft: validDraft,
      },
    });

    expect(result.tool_name).toBe("validate_scene");

    if (result.tool_name !== "validate_scene") {
      throw new Error("Expected validate_scene result.");
    }

    expect(result.ok).toBe(true);
    expect(result.issues).toHaveLength(0);
  });

  it("compiles drafts through the bounded tool surface", () => {
    const result = executePlanningToolCall({
      tool_name: "compile_scene",
      arguments: {
        draft: validDraft,
      },
    });

    expect(result.tool_name).toBe("compile_scene");

    if (result.tool_name !== "compile_scene") {
      throw new Error("Expected compile_scene result.");
    }

    expect(result.ok).toBe(true);
    expect(result.manifest?.modules).toHaveLength(2);
    expect(result.manifest?.render_plan.nodes.length).toBeGreaterThan(0);
    expect(
      result.manifest?.render_plan.nodes.find((node) => node.kind === "module_recipe"),
    ).toMatchObject({
      kind: "module_recipe",
      scatter_layers: expect.any(Array),
    });
    expect(result.manifest?.runtime_surfaces.walkable_footprints).toHaveLength(2);
    expect(result.manifest?.trace.termination_reason).toBe("compiled");
  });

  it("runs multiple tool calls deterministically", () => {
    const firstRun = executePlanningToolCalls([
      {
        tool_name: "validate_scene",
        arguments: {
          draft: validDraft,
        },
      },
      {
        tool_name: "compile_scene",
        arguments: {
          draft: validDraft,
        },
      },
    ]);
    const secondRun = executePlanningToolCalls([
      {
        tool_name: "validate_scene",
        arguments: {
          draft: validDraft,
        },
      },
      {
        tool_name: "compile_scene",
        arguments: {
          draft: validDraft,
        },
      },
    ]);

    expect(firstRun).toEqual(secondRun);
  });
});
