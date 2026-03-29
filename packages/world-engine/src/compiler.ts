import { Euler, Vector3 as ThreeVector3 } from "three";

import { defaultSceneRegistry, type SceneRegistry } from "@world-gen/asset-registry";
import {
  CompiledSceneManifestSchema,
  type CompiledSceneManifest,
  type LightVisualOverride,
  type ModuleVisualOverride,
  type RenderLightNode,
  type RenderModuleNode,
  type RenderPropNode,
  type PropVisualOverride,
  type SceneSpecDraft,
  type ValidationIssue,
  type Vector3,
} from "@world-gen/scene-schema";

import { validateSceneSpec } from "./validator";

export interface CompileSuccess {
  ok: true;
  manifest: CompiledSceneManifest;
  issues: ValidationIssue[];
}

export interface CompileFailure {
  ok: false;
  issues: ValidationIssue[];
}

export type CompileResult = CompileSuccess | CompileFailure;

interface ParsedReference {
  instanceId: string;
  targetId: string;
}

function parseReference(reference: string): ParsedReference {
  const [instanceId, targetId] = reference.split(".");

  if (!instanceId || !targetId) {
    throw new Error(`Invalid reference '${reference}'.`);
  }

  return { instanceId, targetId };
}

function toVector3(value: Vector3): ThreeVector3 {
  return new ThreeVector3(value[0], value[1], value[2]);
}

function fromVector3(value: ThreeVector3): Vector3 {
  return [value.x, value.y, value.z];
}

function transformPoint(
  localPoint: Vector3,
  transform: SceneSpecDraft["layout"]["modules"][number]["transform"],
): Vector3 {
  const point = toVector3(localPoint);
  const scale = toVector3(transform.scale);
  const position = toVector3(transform.position);
  const rotation = new Euler(
    transform.rotation[0],
    transform.rotation[1],
    transform.rotation[2],
    "XYZ",
  );

  point.multiply(scale);
  point.applyEuler(rotation);
  point.add(position);

  return fromVector3(point);
}

function openingSidesForConnectors(connectorIds: string[]): Array<"north" | "south" | "east" | "west"> {
  const sides = new Set<"north" | "south" | "east" | "west">();

  for (const connectorId of connectorIds) {
    if (connectorId.endsWith("_north")) sides.add("north");
    if (connectorId.endsWith("_south")) sides.add("south");
    if (connectorId.endsWith("_east")) sides.add("east");
    if (connectorId.endsWith("_west")) sides.add("west");
  }

  return [...sides];
}

function lightColor(kind: "torch" | "lantern" | "neon" | "magic"): string {
  switch (kind) {
    case "torch":
      return "#ff7a2f";
    case "lantern":
      return "#ffd86b";
    case "neon":
      return "#ff00ff";
    case "magic":
      return "#aa88ff";
  }
}

function mergeNodeParams<T extends Record<string, string | number | boolean>>(
  current: T,
  overrides: Record<string, string | number | boolean>,
): T {
  return {
    ...current,
    ...overrides,
  };
}

function styleFromOverride(
  override: { style?: RenderModuleNode["style"] | RenderPropNode["style"] } | undefined,
) {
  return override?.style;
}

function findModuleOverride(
  draft: SceneSpecDraft,
  nodeId: string,
): ModuleVisualOverride | undefined {
  return draft.visual_overrides?.module_overrides.find((entry) => entry.node_id === nodeId);
}

function findPropOverride(
  draft: SceneSpecDraft,
  nodeId: string,
): PropVisualOverride | undefined {
  return draft.visual_overrides?.prop_overrides.find((entry) => entry.node_id === nodeId);
}

function findLightOverride(
  draft: SceneSpecDraft,
  nodeId: string,
): LightVisualOverride | undefined {
  return draft.visual_overrides?.light_overrides.find((entry) => entry.node_id === nodeId);
}

function paletteIdForWorld(worldFamily: string): string {
  switch (worldFamily) {
    case "magical_forest":
      return "forest";
    case "enchanted_castle":
      return "castle";
    case "neon_city":
      return "neon";
    case "wizard_academy":
      return "academy";
    default:
      return "default";
  }
}

export function compileScene(
  input: unknown,
  registry: SceneRegistry = defaultSceneRegistry,
): CompileResult {
  const validation = validateSceneSpec(input, registry);

  if (!validation.ok || !validation.draft || !validation.budget) {
    return {
      ok: false,
      issues: validation.issues,
    };
  }

  const draft = validation.draft;
  const effectiveAtmosphere = {
    ...draft.atmosphere,
    ...(draft.visual_overrides?.atmosphere_override ?? {}),
  };
  const modules = draft.layout.modules.map((moduleRef) => {
    const module = registry.modulesById.get(moduleRef.module_id);

    if (!module) {
      throw new Error(
        `Module '${moduleRef.module_id}' was validated but is missing during compilation.`,
      );
    }

    return {
      instance_id: moduleRef.instance_id,
      module_id: moduleRef.module_id,
      tags: module.tags,
      color: module.color,
      transform: moduleRef.transform,
      size: module.size,
      connectors: module.connectors.map((connector) => ({
        id: connector.id,
        type: connector.type,
        world_position: transformPoint(connector.local_position, moduleRef.transform),
      })),
      anchors: module.anchors.map((anchor) => ({
        id: anchor.id,
        kind: anchor.kind,
        tags: anchor.tags,
        world_position: transformPoint(anchor.local_position, moduleRef.transform),
      })),
    };
  });

  const moduleMap = new Map(modules.map((module) => [module.instance_id, module]));
  const anchorMap = new Map<
    string,
    {
      module: (typeof modules)[number];
      anchor: (typeof modules)[number]["anchors"][number];
    }
  >();

  for (const module of modules) {
    for (const anchor of module.anchors) {
      anchorMap.set(`${module.instance_id}.${anchor.id}`, { module, anchor });
    }
  }

  const connections = draft.layout.connections.map((connection) => {
    const fromRef = parseReference(connection.from);
    const toRef = parseReference(connection.to);
    const fromModule = moduleMap.get(fromRef.instanceId);
    const toModule = moduleMap.get(toRef.instanceId);
    const fromConnector = fromModule?.connectors.find(
      (connector) => connector.id === fromRef.targetId,
    );
    const toConnector = toModule?.connectors.find(
      (connector) => connector.id === toRef.targetId,
    );

    if (!fromModule || !toModule || !fromConnector || !toConnector) {
      throw new Error(
        `Connection '${connection.from} -> ${connection.to}' is missing compiled connector data.`,
      );
    }

    return {
      from: {
        module_instance_id: fromModule.instance_id,
        connector_id: fromConnector.id,
        world_position: fromConnector.world_position,
      },
      to: {
        module_instance_id: toModule.instance_id,
        connector_id: toConnector.id,
        world_position: toConnector.world_position,
      },
    };
  });

  const props = draft.props.map((propRef) => {
    const prop = registry.propsById.get(propRef.prop_id);
    const resolvedAnchor = anchorMap.get(propRef.anchor_ref);

    if (!prop || !resolvedAnchor) {
      throw new Error(
        `Prop '${propRef.prop_id}' could not resolve anchor '${propRef.anchor_ref}'.`,
      );
    }

    const nodeId = `prop:${propRef.anchor_ref}`;
    const propOverride = findPropOverride(draft, nodeId);

    return {
      prop_id: propRef.prop_id,
      anchor_ref: propRef.anchor_ref,
      attached_module_instance_id: resolvedAnchor.module.instance_id,
      world_position: propOverride?.world_position ?? resolvedAnchor.anchor.world_position,
      size: prop.size,
      color: prop.color,
    };
  });

  const renderModuleNodes: RenderModuleNode[] = draft.layout.modules.map((moduleRef) => {
    const module = registry.modulesById.get(moduleRef.module_id);

    if (!module) {
      throw new Error(
        `Module '${moduleRef.module_id}' is missing registry metadata for render plan generation.`,
      );
    }
    const nodeId = `module:${moduleRef.instance_id}`;
    const moduleOverride = findModuleOverride(draft, nodeId);

    return {
      node_id: nodeId,
      kind: "module_recipe",
      source_module_instance_id: moduleRef.instance_id,
      source_module_id: module.module_id,
      template_id: module.render_recipe.template_id,
      theme_variant: module.render_recipe.theme_variant,
      surface_id: (moduleOverride?.surface_id as RenderModuleNode["surface_id"] | undefined)
        ?? module.render_recipe.surface_id,
      transform: moduleOverride?.rotation
        ? {
            ...moduleRef.transform,
            rotation: moduleOverride.rotation,
          }
        : moduleRef.transform,
      size: moduleOverride?.size ?? module.size,
      opening_sides: openingSidesForConnectors(
        module.connectors.map((connector) => connector.id),
      ),
      params: mergeNodeParams(module.render_recipe.params, moduleOverride?.params ?? {}),
      scatter_layers: (moduleOverride?.scatter_layers as RenderModuleNode["scatter_layers"] | undefined)
        ?? module.render_recipe.scatter_layers
        ?? [],
      style: styleFromOverride(moduleOverride),
    };
  });

  const renderPropNodes: RenderPropNode[] = draft.props.map((propRef) => {
    const prop = registry.propsById.get(propRef.prop_id);
    const resolvedAnchor = anchorMap.get(propRef.anchor_ref);

    if (!prop || !resolvedAnchor) {
      throw new Error(
        `Prop '${propRef.prop_id}' is missing render metadata for '${propRef.anchor_ref}'.`,
      );
    }

    const nodeId = `prop:${propRef.anchor_ref}`;
    const propOverride = findPropOverride(draft, nodeId);

    return {
      node_id: nodeId,
      kind: "prop_recipe",
      source_prop_id: prop.prop_id,
      source_anchor_ref: propRef.anchor_ref,
      template_id: prop.render_recipe.template_id,
      theme_variant: prop.render_recipe.theme_variant,
      world_position: propOverride?.world_position ?? resolvedAnchor.anchor.world_position,
      anchor_offset: propOverride?.anchor_offset ?? prop.render_recipe.anchor_offset,
      rotation: propOverride?.rotation,
      scale: propOverride?.scale,
      params: mergeNodeParams(prop.render_recipe.params, propOverride?.params ?? {}),
      style: styleFromOverride(propOverride),
    };
  });

  const renderLightNodes: RenderLightNode[] = draft.layout.modules.flatMap((moduleRef) => {
    const module = registry.modulesById.get(moduleRef.module_id);

    if (!module?.render_recipe.embedded_lights?.length) {
      return [];
    }

    return module.render_recipe.embedded_lights.flatMap((lightSpec, lightIndex) => {
      const positions: Vector3[] = [];

      for (const anchorId of lightSpec.anchor_ids ?? []) {
        const anchor = module.anchors.find((entry) => entry.id === anchorId);
        if (anchor) {
          positions.push(transformPoint(anchor.local_position, moduleRef.transform));
        }
      }

      for (const localPosition of lightSpec.local_positions ?? []) {
        positions.push(transformPoint(localPosition, moduleRef.transform));
      }

      return positions.map((position, positionIndex) => {
        const nodeId = `light:${moduleRef.instance_id}:${lightIndex}:${positionIndex}`;
        const lightOverride = findLightOverride(draft, nodeId);

        return {
          node_id: nodeId,
          kind: "light",
          light_type: "point",
          position: lightOverride?.position ?? position,
          color: lightOverride?.color ?? lightColor(lightSpec.kind),
          intensity: lightOverride?.intensity ?? lightSpec.intensity ?? 1,
          distance: lightOverride?.distance ?? 8,
        };
      });
    });
  });

  const runtimeSurfaces: CompiledSceneManifest["runtime_surfaces"] = {
    walkable_footprints: draft.layout.modules.map((moduleRef) => {
      const module = registry.modulesById.get(moduleRef.module_id);

      if (!module) {
        throw new Error(
          `Module '${moduleRef.module_id}' is missing runtime metadata for walkable footprint generation.`,
        );
      }

      return {
        module_instance_id: moduleRef.instance_id,
        surface_kind: module.runtime_profile.walkable_surface_kind,
        transform: moduleRef.transform,
        size: module.size,
      };
    }),
    sockets: draft.layout.modules.flatMap((moduleRef) => {
      const module = registry.modulesById.get(moduleRef.module_id);

      if (!module) {
        throw new Error(
          `Module '${moduleRef.module_id}' is missing runtime metadata for socket generation.`,
        );
      }

      return module.runtime_profile.socket_defs.map((socket) => ({
        socket_id: `${moduleRef.instance_id}.${socket.id}`,
        role: socket.role,
        module_instance_id: moduleRef.instance_id,
        world_position: transformPoint(socket.local_position, moduleRef.transform),
        tags: socket.tags,
        source_anchor_id: socket.source_anchor_id,
      }));
    }),
  };

  const firstModule = draft.layout.modules[0]
    ? registry.modulesById.get(draft.layout.modules[0].module_id)
    : undefined;

  const manifest = CompiledSceneManifestSchema.parse({
    scene_id: draft.scene_id,
    dsl_version: draft.dsl_version,
    world_family: draft.world_family,
    modules,
    connections,
    props,
    atmosphere: effectiveAtmosphere,
    ui: draft.ui,
    constraints: draft.constraints,
    budget: validation.budget,
    render_plan: {
      version: "0.1",
      theme: {
        world_family: draft.world_family,
        palette_id: paletteIdForWorld(draft.world_family),
        lighting_preset_id: effectiveAtmosphere.lighting,
        environment_preset_id: effectiveAtmosphere.skybox,
        ground_preset_id: firstModule?.render_recipe.surface_id ?? "forest_ground",
      },
      nodes: [...renderModuleNodes, ...renderPropNodes, ...renderLightNodes],
    },
    runtime_surfaces: runtimeSurfaces,
    trace: {
      request_id: "local-compile",
      snapshot_id: "registry-live",
      iteration_count: 0,
      termination_reason: "compiled",
      stage_latencies_ms: {},
    },
  });

  return {
    ok: true,
    manifest,
    issues: validation.issues,
  };
}
