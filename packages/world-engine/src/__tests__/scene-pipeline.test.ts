import { describe, expect, it } from "vitest";

import { compileScene } from "../compiler";
import { validateSceneSpec } from "../validator";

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
    {
      prop_id: "camp_stool",
      anchor_ref: "m2.anchor_stool_01",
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
} as const;

describe("scene pipeline", () => {
  it("accepts a valid draft", () => {
    const result = validateSceneSpec(validDraft);

    expect(result.ok).toBe(true);
    expect(result.issues).toHaveLength(0);
  });

  it("rejects missing modules", () => {
    const result = validateSceneSpec({
      ...validDraft,
      layout: {
        ...validDraft.layout,
        modules: [
          {
            ...validDraft.layout.modules[0],
            module_id: "missing_module",
          },
          validDraft.layout.modules[1],
        ],
      },
    });

    expect(result.ok).toBe(false);
    expect(result.issues.some((entry) => entry.code === "MODULE_NOT_FOUND")).toBe(true);
  });

  it("rejects bad connector references", () => {
    const result = validateSceneSpec({
      ...validDraft,
      layout: {
        ...validDraft.layout,
        connections: [{ from: "m1.not_real", to: "m2.entry_south" }],
      },
    });

    expect(result.ok).toBe(false);
    expect(result.issues.some((entry) => entry.code === "CONNECTOR_NOT_FOUND")).toBe(true);
  });

  it("rejects prop anchors that do not satisfy required tags", () => {
    const result = validateSceneSpec({
      ...validDraft,
      props: [
        {
          prop_id: "lantern_hanging",
          anchor_ref: "m2.anchor_stool_01",
        },
      ],
    });

    expect(result.ok).toBe(false);
    expect(result.issues.some((entry) => entry.code === "PROP_ANCHOR_TAG_MISMATCH")).toBe(true);
  });

  it("rejects disconnected layouts", () => {
    const result = validateSceneSpec({
      ...validDraft,
      layout: {
        ...validDraft.layout,
        connections: [],
      },
    });

    expect(result.ok).toBe(false);
    expect(result.issues.some((entry) => entry.code === "LAYOUT_DISCONNECTED")).toBe(true);
  });

  it("compiles deterministically", () => {
    const firstCompile = compileScene(validDraft);
    const secondCompile = compileScene(validDraft);

    expect(firstCompile.ok).toBe(true);
    expect(secondCompile.ok).toBe(true);

    if (!firstCompile.ok || !secondCompile.ok) {
      throw new Error("Expected successful compilation.");
    }

    expect(firstCompile.manifest).toEqual(secondCompile.manifest);
    expect(firstCompile.manifest.props[0]?.world_position).toEqual([4, 2, -1]);
    expect(firstCompile.manifest.props[1]?.world_position).toEqual([2, 0, -14]);
    expect(firstCompile.manifest.render_plan.nodes.length).toBeGreaterThanOrEqual(4);
    expect(firstCompile.manifest.runtime_surfaces.walkable_footprints).toHaveLength(2);
    expect(firstCompile.manifest.runtime_surfaces.sockets.length).toBeGreaterThan(0);
    expect(firstCompile.manifest.trace.termination_reason).toBe("compiled");

    const moduleNodes = firstCompile.manifest.render_plan.nodes.filter(
      (node) => node.kind === "module_recipe",
    );
    const propNodes = firstCompile.manifest.render_plan.nodes.filter(
      (node) => node.kind === "prop_recipe",
    );

    expect(moduleNodes).toHaveLength(2);
    expect(propNodes).toHaveLength(2);
    expect(moduleNodes[0]?.template_id).toBe("path_segment");
    expect(moduleNodes[0]?.scatter_layers[0]?.kind).toBe("trees");
    expect(propNodes[0]?.template_id).toBe("lantern");
  });

  it("applies visual overrides to render nodes and atmosphere", () => {
    const result = compileScene({
      ...validDraft,
      visual_overrides: {
        module_overrides: [
          {
            node_id: "module:m1",
            size: [14, 4, 14],
            surface_id: "forest_ground",
            style: {
              base_color: "#335544",
            },
            params: {
              width: 14,
            },
          },
        ],
        prop_overrides: [
          {
            node_id: "prop:m1.anchor_lantern_02",
            rotation: [0, 1.57, 0],
            scale: [1.2, 1.2, 1.2],
            style: {
              emissive_color: "#ffd86b",
              emissive_intensity: 1.4,
            },
          },
        ],
        light_overrides: [],
        atmosphere_override: {
          lighting: "cool_moonlight",
          fog_density: 0.4,
        },
      },
    });

    expect(result.ok).toBe(true);
    if (!result.ok) {
      throw new Error("Expected successful compilation with visual overrides.");
    }

    const moduleNode = result.manifest.render_plan.nodes.find(
      (node) => node.kind === "module_recipe" && node.node_id === "module:m1",
    );
    const propNode = result.manifest.render_plan.nodes.find(
      (node) => node.kind === "prop_recipe" && node.node_id === "prop:m1.anchor_lantern_02",
    );

    expect(result.manifest.atmosphere.lighting).toBe("cool_moonlight");
    expect(result.manifest.atmosphere.fog_density).toBe(0.4);
    expect(moduleNode).toMatchObject({
      surface_id: "forest_ground",
      size: [14, 4, 14],
      style: {
        base_color: "#335544",
      },
      params: expect.objectContaining({
        width: 14,
      }),
    });
    expect(propNode).toMatchObject({
      rotation: [0, 1.57, 0],
      scale: [1.2, 1.2, 1.2],
      style: {
        emissive_color: "#ffd86b",
        emissive_intensity: 1.4,
      },
    });
  });

  it("rejects visual overrides that target missing nodes", () => {
    const result = validateSceneSpec({
      ...validDraft,
      visual_overrides: {
        module_overrides: [
          {
            node_id: "module:missing",
            params: {
              width: 18,
            },
          },
        ],
        prop_overrides: [],
        light_overrides: [],
      },
    });

    expect(result.ok).toBe(false);
    expect(result.issues.some((entry) => entry.code === "VISUAL_OVERRIDE_TARGET_NOT_FOUND")).toBe(true);
  });
});
