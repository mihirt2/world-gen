import {
  defaultSceneRegistry,
  getAtmosphereSupportedVisualControls,
  getLightSupportedVisualControls,
  getModuleSupportedVisualControls,
  getPropSupportedVisualControls,
  type ModuleCatalogEntry,
  type PropCatalogEntry,
  type SceneRegistry,
} from "@world-gen/asset-registry";
import {
  ScenePlanningToolCallSchema,
  ScenePlanningToolResultSchema,
  type ModuleCatalogSummary,
  type PropCatalogSummary,
  type ScenePlanningToolCall,
  type ScenePlanningToolResult,
} from "@world-gen/scene-schema";
import { Euler, Vector3 as ThreeVector3 } from "three";

import { compileScene } from "./compiler";
import { validateSceneSpec } from "./validator";

type Side = "north" | "south" | "east" | "west";

function sideFromConnectorId(id: string): Side | null {
  if (id.endsWith("_north")) return "north";
  if (id.endsWith("_south")) return "south";
  if (id.endsWith("_east")) return "east";
  if (id.endsWith("_west")) return "west";
  return null;
}

function oppositeSide(side: Side): Side {
  switch (side) {
    case "north":
      return "south";
    case "south":
      return "north";
    case "east":
      return "west";
    case "west":
      return "east";
  }
}

function rotateSideY(side: Side, quarterTurns: 0 | 1 | 2 | 3): Side {
  const order: Side[] = ["north", "east", "south", "west"];
  const index = order.indexOf(side);
  return order[(index + quarterTurns) % 4]!;
}

function quarterTurnsForMapping(from: Side, to: Side): 0 | 1 | 2 | 3 {
  for (const turns of [0, 1, 2, 3] as const) {
    if (rotateSideY(from, turns) === to) return turns;
  }
  return 0;
}

function rotatePointY(
  local: [number, number, number],
  turns: 0 | 1 | 2 | 3,
): [number, number, number] {
  switch (turns) {
    case 0:
      return [local[0], local[1], local[2]];
    case 1:
      return [local[2], local[1], -local[0]];
    case 2:
      return [-local[0], local[1], -local[2]];
    case 3:
      return [-local[2], local[1], local[0]];
  }
}

function chooseConnectorId(
  module: ModuleCatalogEntry,
  preferredPrefix: "entry_" | "exit_",
): ModuleCatalogEntry["connectors"][number] {
  return (
    module.connectors.find((c) => c.id.startsWith(preferredPrefix)) ??
    module.connectors[0]!
  );
}

function computeAutoLayout(
  modules: Array<{ module_id: string; instance_id: string }>,
  registry: SceneRegistry,
  rootPosition: [number, number, number] = [0, 0, 0],
) {
  const placed: Array<{
    module_id: string;
    instance_id: string;
    transform: {
      position: [number, number, number];
      rotation: [number, number, number];
      scale: [number, number, number];
    };
  }> = [];

  const connections: Array<{ from: string; to: string }> = [];

  if (modules.length === 0) {
    return { modules: placed, connections };
  }

  placed.push({
    module_id: modules[0]!.module_id,
    instance_id: modules[0]!.instance_id,
    transform: {
      position: rootPosition,
      rotation: [0, 0, 0],
      scale: [1, 1, 1],
    },
  });

  for (let i = 1; i < modules.length; i += 1) {
    const previousPlaced = placed[i - 1]!;
    const previousCatalog = registry.modulesById.get(previousPlaced.module_id)!;
    const nextInput = modules[i]!;
    const nextCatalog = registry.modulesById.get(nextInput.module_id)!;

    const previousConnector = chooseConnectorId(previousCatalog, "exit_");
    const nextConnector = chooseConnectorId(nextCatalog, "entry_");

    const previousSide = sideFromConnectorId(previousConnector.id) ?? "north";
    const nextSide = sideFromConnectorId(nextConnector.id) ?? "south";

    const desiredNextSide = oppositeSide(previousSide);
    const quarterTurns = quarterTurnsForMapping(nextSide, desiredNextSide);
    const rotationY = (Math.PI / 2) * quarterTurns;

    const previousWorld = [
      previousPlaced.transform.position[0] + previousConnector.local_position[0],
      previousPlaced.transform.position[1] + previousConnector.local_position[1],
      previousPlaced.transform.position[2] + previousConnector.local_position[2],
    ] as [number, number, number];

    const rotatedNextLocal = rotatePointY(
      nextConnector.local_position,
      quarterTurns,
    );

    const nextPosition: [number, number, number] = [
      previousWorld[0] - rotatedNextLocal[0],
      previousWorld[1] - rotatedNextLocal[1],
      previousWorld[2] - rotatedNextLocal[2],
    ];

    placed.push({
      module_id: nextInput.module_id,
      instance_id: nextInput.instance_id,
      transform: {
        position: nextPosition,
        rotation: [0, rotationY, 0],
        scale: [1, 1, 1],
      },
    });

    connections.push({
      from: `${previousPlaced.instance_id}.${previousConnector.id}`,
      to: `${nextInput.instance_id}.${nextConnector.id}`,
    });
  }

  return { modules: placed, connections };
}

function moduleFootprintBounds(
  moduleRef: {
    transform: {
      position: [number, number, number];
      rotation: [number, number, number];
      scale: [number, number, number];
    };
  },
  module: ModuleCatalogEntry,
) {
  const hx = (module.size[0] * moduleRef.transform.scale[0]) / 2;
  const hz = (module.size[2] * moduleRef.transform.scale[2]) / 2;

  const corners: Array<[number, number, number]> = [
    [-hx, 0, -hz],
    [hx, 0, -hz],
    [-hx, 0, hz],
    [hx, 0, hz],
  ];

  const euler = new Euler(
    moduleRef.transform.rotation[0],
    moduleRef.transform.rotation[1],
    moduleRef.transform.rotation[2],
    "XYZ",
  );

  const transformed = corners.map((corner) => {
    const v = new ThreeVector3(corner[0], corner[1], corner[2]);
    v.applyEuler(euler);
    v.add(
      new ThreeVector3(
        moduleRef.transform.position[0],
        moduleRef.transform.position[1],
        moduleRef.transform.position[2],
      ),
    );
    return v;
  });

  return {
    minX: Math.min(...transformed.map((v) => v.x)),
    maxX: Math.max(...transformed.map((v) => v.x)),
    minZ: Math.min(...transformed.map((v) => v.z)),
    maxZ: Math.max(...transformed.map((v) => v.z)),
  };
}

function summarizeModule(module: ModuleCatalogEntry): ModuleCatalogSummary {
  return {
    module_id: module.module_id,
    world_family: module.world_family,
    tags: module.tags,
    budget_points: module.budget_points,
    connector_ids: module.connectors.map((connector) => connector.id),
    anchor_ids: module.anchors.map((anchor) => anchor.id),
  };
}

function summarizeProp(prop: PropCatalogEntry): PropCatalogSummary {
  return {
    prop_id: prop.prop_id,
    valid_anchor_kinds: prop.valid_anchor_kinds,
    required_tags: prop.required_tags,
    budget_points: prop.budget_points,
  };
}

export function executePlanningToolCall(
  input: unknown,
  registry: SceneRegistry = defaultSceneRegistry,
): ScenePlanningToolResult {
  const call = ScenePlanningToolCallSchema.parse(input);

  switch (call.tool_name) {
    case "list_modules": {
      const modules = registry.modules
        .filter(
          (module) =>
            !call.arguments.world_family ||
            module.world_family === call.arguments.world_family,
        )
        .filter((module) =>
          call.arguments.required_tags.every((tag) => module.tags.includes(tag)),
        )
        .map(summarizeModule);

      return ScenePlanningToolResultSchema.parse({
        tool_name: "list_modules",
        ok: true,
        modules,
      });
    }

    case "get_module_details": {
      const module = registry.modulesById.get(call.arguments.module_id);
      if (!module) {
        throw new Error(`Unknown module '${call.arguments.module_id}'.`);
      }

      return ScenePlanningToolResultSchema.parse({
        tool_name: "get_module_details",
        ok: true,
        module: {
          module_id: module.module_id,
          world_family: module.world_family,
          tags: module.tags,
          budget_points: module.budget_points,
          connectors: module.connectors,
          anchors: module.anchors,
        },
      });
    }

    case "list_props": {
      const props = registry.props
        .filter(
          (prop) =>
            !call.arguments.valid_anchor_kind ||
            prop.valid_anchor_kinds.includes(call.arguments.valid_anchor_kind),
        )
        .filter((prop) =>
          call.arguments.required_tags.every((tag) =>
            prop.required_tags.includes(tag),
          ),
        )
        .map(summarizeProp);

      return ScenePlanningToolResultSchema.parse({
        tool_name: "list_props",
        ok: true,
        props,
      });
    }

    case "get_prop_details": {
      const prop = registry.propsById.get(call.arguments.prop_id);
      if (!prop) {
        throw new Error(`Unknown prop '${call.arguments.prop_id}'.`);
      }

      return ScenePlanningToolResultSchema.parse({
        tool_name: "get_prop_details",
        ok: true,
        prop: {
          prop_id: prop.prop_id,
          valid_anchor_kinds: prop.valid_anchor_kinds,
          required_tags: prop.required_tags,
          budget_points: prop.budget_points,
          size: prop.size,
        },
      });
    }

    case "get_visual_controls": {
      switch (call.arguments.target_kind) {
        case "module": {
          if (!call.arguments.module_id) {
            throw new Error("get_visual_controls(target_kind='module') requires module_id.");
          }

          return ScenePlanningToolResultSchema.parse({
            tool_name: "get_visual_controls",
            ok: true,
            controls: getModuleSupportedVisualControls(call.arguments.module_id),
          });
        }

        case "prop": {
          if (!call.arguments.prop_id) {
            throw new Error("get_visual_controls(target_kind='prop') requires prop_id.");
          }

          return ScenePlanningToolResultSchema.parse({
            tool_name: "get_visual_controls",
            ok: true,
            controls: getPropSupportedVisualControls(call.arguments.prop_id),
          });
        }

        case "light": {
          return ScenePlanningToolResultSchema.parse({
            tool_name: "get_visual_controls",
            ok: true,
            controls: getLightSupportedVisualControls(),
          });
        }

        case "atmosphere": {
          return ScenePlanningToolResultSchema.parse({
            tool_name: "get_visual_controls",
            ok: true,
            controls: getAtmosphereSupportedVisualControls(),
          });
        }
      }
    }

    case "auto_layout_scene": {
      const result = computeAutoLayout(
        call.arguments.modules,
        registry,
        call.arguments.root_position,
      );

      return ScenePlanningToolResultSchema.parse({
        tool_name: "auto_layout_scene",
        ok: true,
        modules: result.modules,
        connections: result.connections,
      });
    }

    case "suggest_prop_placements": {
      const draft = call.arguments.draft;
      const occupied = new Set(draft.props.map((p) => p.anchor_ref));

      const placements: Array<{
        prop_id: string;
        anchor_ref: string;
        module_id: string;
        anchor_tags: string[];
        budget_points: number;
      }> = [];

      for (const moduleRef of draft.layout.modules) {
        const module = registry.modulesById.get(moduleRef.module_id);
        if (!module) continue;

        for (const anchor of module.anchors) {
          const anchorRef = `${moduleRef.instance_id}.${anchor.id}`;
          if (occupied.has(anchorRef)) continue;

          for (const prop of registry.props) {
            const kindOk = prop.valid_anchor_kinds.includes(anchor.kind);
            const tagsOk = prop.required_tags.every((tag) =>
              anchor.tags.includes(tag),
            );
            if (!kindOk || !tagsOk) continue;

            placements.push({
              prop_id: prop.prop_id,
              anchor_ref: anchorRef,
              module_id: moduleRef.module_id,
              anchor_tags: anchor.tags,
              budget_points: prop.budget_points,
            });
          }
        }
      }

      return ScenePlanningToolResultSchema.parse({
        tool_name: "suggest_prop_placements",
        ok: true,
        placements,
      });
    }

    case "inspect_scene": {
      const validation = validateSceneSpec(call.arguments.draft, registry);
      const parsed = validation.draft;

      const overlaps: Array<{
        a: string;
        b: string;
        overlap_x: number;
        overlap_z: number;
      }> = [];

      const connector_gaps: Array<{
        from: string;
        to: string;
        distance: number;
      }> = [];

      const unoccupied_anchor_refs: string[] = [];

      if (parsed) {
        const byInstance = new Map(
          parsed.layout.modules.map((m) => [m.instance_id, m]),
        );
        const occupied = new Set(parsed.props.map((p) => p.anchor_ref));

        for (const moduleRef of parsed.layout.modules) {
          const module = registry.modulesById.get(moduleRef.module_id);
          if (!module) continue;

          for (const anchor of module.anchors) {
            const anchorRef = `${moduleRef.instance_id}.${anchor.id}`;
            if (!occupied.has(anchorRef)) {
              unoccupied_anchor_refs.push(anchorRef);
            }
          }
        }

        for (let i = 0; i < parsed.layout.modules.length; i += 1) {
          for (let j = i + 1; j < parsed.layout.modules.length; j += 1) {
            const aRef = parsed.layout.modules[i]!;
            const bRef = parsed.layout.modules[j]!;
            const a = registry.modulesById.get(aRef.module_id);
            const b = registry.modulesById.get(bRef.module_id);
            if (!a || !b) continue;

            const aBox = moduleFootprintBounds(aRef, a);
            const bBox = moduleFootprintBounds(bRef, b);

            const overlapX = Math.max(
              0,
              Math.min(aBox.maxX, bBox.maxX) - Math.max(aBox.minX, bBox.minX),
            );
            const overlapZ = Math.max(
              0,
              Math.min(aBox.maxZ, bBox.maxZ) - Math.max(aBox.minZ, bBox.minZ),
            );

            if (overlapX > 0.25 && overlapZ > 0.25) {
              overlaps.push({
                a: aRef.instance_id,
                b: bRef.instance_id,
                overlap_x: overlapX,
                overlap_z: overlapZ,
              });
            }
          }
        }

        for (const connection of parsed.layout.connections) {
          const [fromInstance, fromConnectorId] = connection.from.split(".");
          const [toInstance, toConnectorId] = connection.to.split(".");

          const fromRef = fromInstance
            ? byInstance.get(fromInstance)
            : undefined;
          const toRef = toInstance ? byInstance.get(toInstance) : undefined;

          const fromModule = fromRef
            ? registry.modulesById.get(fromRef.module_id)
            : undefined;
          const toModule = toRef
            ? registry.modulesById.get(toRef.module_id)
            : undefined;

          const fromConnector = fromModule?.connectors.find(
            (c) => c.id === fromConnectorId,
          );
          const toConnector = toModule?.connectors.find(
            (c) => c.id === toConnectorId,
          );

          if (!fromRef || !toRef || !fromConnector || !toConnector) continue;

          const fromWorld = new ThreeVector3(
            fromRef.transform.position[0] + fromConnector.local_position[0],
            fromRef.transform.position[1] + fromConnector.local_position[1],
            fromRef.transform.position[2] + fromConnector.local_position[2],
          );

          const toWorld = new ThreeVector3(
            toRef.transform.position[0] + toConnector.local_position[0],
            toRef.transform.position[1] + toConnector.local_position[1],
            toRef.transform.position[2] + toConnector.local_position[2],
          );

          connector_gaps.push({
            from: connection.from,
            to: connection.to,
            distance: fromWorld.distanceTo(toWorld),
          });
        }
      }

      return ScenePlanningToolResultSchema.parse({
        tool_name: "inspect_scene",
        ok: true,
        issues: validation.issues,
        budget: validation.budget,
        overlaps,
        connector_gaps,
        unoccupied_anchor_refs,
      });
    }

    case "validate_scene": {
      const result = validateSceneSpec(call.arguments.draft, registry);

      return ScenePlanningToolResultSchema.parse({
        tool_name: "validate_scene",
        ok: result.ok,
        issues: result.issues,
        budget: result.budget,
      });
    }

    case "compile_scene": {
      const result = compileScene(call.arguments.draft, registry);

      return ScenePlanningToolResultSchema.parse({
        tool_name: "compile_scene",
        ok: result.ok,
        issues: result.issues,
        manifest: result.ok ? result.manifest : undefined,
      });
    }
  }
}

export function executePlanningToolCalls(
  calls: readonly ScenePlanningToolCall[],
  registry: SceneRegistry = defaultSceneRegistry,
): ScenePlanningToolResult[] {
  return calls.map((call) => executePlanningToolCall(call, registry));
}
