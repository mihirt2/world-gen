import {
  defaultSceneRegistry,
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

import { compileScene } from "./compiler";
import { validateSceneSpec } from "./validator";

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
        .filter((module) => !call.arguments.world_family || module.world_family === call.arguments.world_family)
        .filter((module) => call.arguments.required_tags.every((tag) => module.tags.includes(tag)))
        .map(summarizeModule);

      return ScenePlanningToolResultSchema.parse({
        tool_name: "list_modules",
        ok: true,
        modules,
      });
    }
    case "list_props": {
      const props = registry.props
        .filter(
          (prop) =>
            !call.arguments.valid_anchor_kind ||
            prop.valid_anchor_kinds.includes(call.arguments.valid_anchor_kind),
        )
        .filter((prop) => call.arguments.required_tags.every((tag) => prop.required_tags.includes(tag)))
        .map(summarizeProp);

      return ScenePlanningToolResultSchema.parse({
        tool_name: "list_props",
        ok: true,
        props,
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
