import { Euler, Vector3 as ThreeVector3 } from "three";

import { defaultSceneRegistry, type SceneRegistry } from "@world-gen/asset-registry";
import {
  CompiledSceneManifestSchema,
  type CompiledSceneManifest,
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

function transformPoint(localPoint: Vector3, transform: SceneSpecDraft["layout"]["modules"][number]["transform"]): Vector3 {
  const point = toVector3(localPoint);
  const scale = toVector3(transform.scale);
  const position = toVector3(transform.position);
  const rotation = new Euler(transform.rotation[0], transform.rotation[1], transform.rotation[2], "XYZ");

  point.multiply(scale);
  point.applyEuler(rotation);
  point.add(position);

  return fromVector3(point);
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
  const modules = draft.layout.modules.map((moduleRef) => {
    const module = registry.modulesById.get(moduleRef.module_id);

    if (!module) {
      throw new Error(`Module '${moduleRef.module_id}' was validated but is missing during compilation.`);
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
    const fromConnector = fromModule?.connectors.find((connector) => connector.id === fromRef.targetId);
    const toConnector = toModule?.connectors.find((connector) => connector.id === toRef.targetId);

    if (!fromModule || !toModule || !fromConnector || !toConnector) {
      throw new Error(`Connection '${connection.from} -> ${connection.to}' is missing compiled connector data.`);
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
      throw new Error(`Prop '${propRef.prop_id}' could not resolve anchor '${propRef.anchor_ref}'.`);
    }

    return {
      prop_id: propRef.prop_id,
      anchor_ref: propRef.anchor_ref,
      attached_module_instance_id: resolvedAnchor.module.instance_id,
      world_position: resolvedAnchor.anchor.world_position,
      size: prop.size,
      color: prop.color,
    };
  });

  const manifest = CompiledSceneManifestSchema.parse({
    scene_id: draft.scene_id,
    dsl_version: draft.dsl_version,
    world_family: draft.world_family,
    modules,
    connections,
    props,
    atmosphere: draft.atmosphere,
    ui: draft.ui,
    constraints: draft.constraints,
    budget: validation.budget,
  });

  return {
    ok: true,
    manifest,
    issues: validation.issues,
  };
}
