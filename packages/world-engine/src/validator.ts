import {
  defaultSceneRegistry,
  type ModuleAnchorDefinition,
  type ModuleCatalogEntry,
  type SceneRegistry,
} from "@world-gen/asset-registry";
import {
  SceneSpecDraftSchema,
  type BudgetReport,
  type SceneSpecDraft,
  type ValidationIssue,
} from "@world-gen/scene-schema";

interface ParsedConnectionEndpoint {
  instanceId: string;
  connectorId: string;
}

export interface SceneValidationResult {
  ok: boolean;
  issues: ValidationIssue[];
  draft?: SceneSpecDraft;
  budget?: BudgetReport;
}

function issue(
  code: string,
  message: string,
  path: string[] = [],
  severity: ValidationIssue["severity"] = "error",
  suggestion?: string,
): ValidationIssue {
  return suggestion
    ? { code, message, path, severity, suggestion }
    : { code, message, path, severity };
}

function parseEndpoint(reference: string): ParsedConnectionEndpoint | null {
  const [instanceId, connectorId] = reference.split(".");

  if (!instanceId || !connectorId) {
    return null;
  }

  return { instanceId, connectorId };
}

function getAnchor(
  module: ModuleCatalogEntry,
  anchorId: string,
): ModuleAnchorDefinition | undefined {
  return module.anchors.find((anchor) => anchor.id === anchorId);
}

function estimateBudget(draft: SceneSpecDraft, registry: SceneRegistry): BudgetReport {
  const modulePoints = draft.layout.modules.reduce((total, moduleRef) => {
    return total + (registry.modulesById.get(moduleRef.module_id)?.budget_points ?? 0);
  }, 0);

  const propPoints = draft.props.reduce((total, propRef) => {
    return total + (registry.propsById.get(propRef.prop_id)?.budget_points ?? 0);
  }, 0);

  return {
    module_points: modulePoints,
    prop_points: propPoints,
    total_points: modulePoints + propPoints,
    max_budget_points: draft.constraints.max_budget_points,
  };
}

export function validateSceneSpec(
  input: unknown,
  registry: SceneRegistry = defaultSceneRegistry,
): SceneValidationResult {
  const parseResult = SceneSpecDraftSchema.safeParse(input);

  if (!parseResult.success) {
    return {
      ok: false,
      issues: parseResult.error.issues.map((entry) =>
        issue(
          "SCHEMA_INVALID",
          entry.message,
          entry.path.map((segment) => String(segment)),
        ),
      ),
    };
  }

  const draft = parseResult.data;
  const issues: ValidationIssue[] = [];
  const instanceToModule = new Map<string, ModuleCatalogEntry>();
  const usedConnectorRefs = new Set<string>();
  const graph = new Map<string, Set<string>>();
  const occupiedAnchorRefs = new Set<string>();

  for (const moduleRef of draft.layout.modules) {
    graph.set(moduleRef.instance_id, new Set<string>());

    if (instanceToModule.has(moduleRef.instance_id)) {
      issues.push(
        issue(
          "DUPLICATE_INSTANCE_ID",
          `Module instance '${moduleRef.instance_id}' is declared more than once.`,
          ["layout", "modules", moduleRef.instance_id],
        ),
      );
      continue;
    }

    const module = registry.modulesById.get(moduleRef.module_id);

    if (!module) {
      const familyModules = registry.modules
        .filter((m) => m.world_family === draft.world_family)
        .map((m) => m.module_id);
      const suggestionList = familyModules.length > 0
        ? familyModules
        : registry.modules.map((m) => m.module_id);
      issues.push(
        issue(
          "MODULE_NOT_FOUND",
          `Module '${moduleRef.module_id}' does not exist in the registry.`,
          ["layout", "modules", moduleRef.instance_id, "module_id"],
          "error",
          `Available modules for world_family '${draft.world_family}': ${suggestionList.join(", ")}.`,
        ),
      );
      continue;
    }

    if (module.world_family !== draft.world_family) {
      const allFamilies = [...new Set(registry.modules.map((m) => m.world_family))];
      issues.push(
        issue(
          "WORLD_FAMILY_MISMATCH",
          `Module '${moduleRef.module_id}' belongs to '${module.world_family}', not '${draft.world_family}'.`,
          ["layout", "modules", moduleRef.instance_id, "module_id"],
          "error",
          `Either change world_family to '${module.world_family}' or pick a module from '${draft.world_family}'. Known world families: ${allFamilies.join(", ")}.`,
        ),
      );
      continue;
    }

    instanceToModule.set(moduleRef.instance_id, module);
  }

  draft.layout.connections.forEach((connection, index) => {
    const from = parseEndpoint(connection.from);
    const to = parseEndpoint(connection.to);

    if (!from || !to) {
      issues.push(
        issue(
          "CONNECTION_ENDPOINT_INVALID",
          "Connections must use the 'instance.connector' format.",
          ["layout", "connections", String(index)],
        ),
      );
      return;
    }

    if (from.instanceId === to.instanceId && from.connectorId === to.connectorId) {
      issues.push(
        issue(
          "CONNECTION_SELF_REFERENCE",
          `Connection '${connection.from}' cannot connect to itself.`,
          ["layout", "connections", String(index)],
        ),
      );
      return;
    }

    const fromModule = instanceToModule.get(from.instanceId);
    const toModule = instanceToModule.get(to.instanceId);

    if (!fromModule || !toModule) {
      issues.push(
        issue(
          "CONNECTION_MODULE_MISSING",
          "Connections reference a module instance that is not valid.",
          ["layout", "connections", String(index)],
        ),
      );
      return;
    }

    const fromConnector = fromModule.connectors.find((connector) => connector.id === from.connectorId);
    const toConnector = toModule.connectors.find((connector) => connector.id === to.connectorId);

    if (!fromConnector || !toConnector) {
      issues.push(
        issue(
          "CONNECTOR_NOT_FOUND",
          `Connection '${connection.from} -> ${connection.to}' references a connector that does not exist.`,
          ["layout", "connections", String(index)],
        ),
      );
      return;
    }

    if (fromConnector.type !== toConnector.type) {
      issues.push(
        issue(
          "CONNECTOR_TYPE_MISMATCH",
          `Connector '${connection.from}' is '${fromConnector.type}' but '${connection.to}' is '${toConnector.type}'.`,
          ["layout", "connections", String(index)],
        ),
      );
      return;
    }

    for (const ref of [connection.from, connection.to]) {
      if (usedConnectorRefs.has(ref)) {
        issues.push(
          issue(
            "CONNECTOR_REUSED",
            `Connector '${ref}' is already used by another connection.`,
            ["layout", "connections", String(index)],
          ),
        );
        return;
      }
    }

    usedConnectorRefs.add(connection.from);
    usedConnectorRefs.add(connection.to);
    graph.get(from.instanceId)?.add(to.instanceId);
    graph.get(to.instanceId)?.add(from.instanceId);
  });

  draft.props.forEach((propRef, index) => {
    const prop = registry.propsById.get(propRef.prop_id);

    if (!prop) {
      const allProps = registry.props.map((p) => p.prop_id);
      issues.push(
        issue(
          "PROP_NOT_FOUND",
          `Prop '${propRef.prop_id}' does not exist in the registry.`,
          ["props", String(index), "prop_id"],
          "error",
          `Available props: ${allProps.join(", ")}.`,
        ),
      );
      return;
    }

    const [instanceId, anchorId] = propRef.anchor_ref.split(".");
    const module = instanceToModule.get(instanceId);

    if (!module || !anchorId) {
      issues.push(
        issue(
          "PROP_ANCHOR_INVALID",
          `Anchor reference '${propRef.anchor_ref}' is invalid.`,
          ["props", String(index), "anchor_ref"],
        ),
      );
      return;
    }

    const anchor = getAnchor(module, anchorId);

    if (!anchor) {
      const availableAnchors = module.anchors.map((a) => `${instanceId}.${a.id}`);
      issues.push(
        issue(
          "PROP_ANCHOR_NOT_FOUND",
          `Anchor '${propRef.anchor_ref}' does not exist.`,
          ["props", String(index), "anchor_ref"],
          "error",
          `Available anchors for instance '${instanceId}': ${availableAnchors.join(", ")}.`,
        ),
      );
      return;
    }

    if (!prop.valid_anchor_kinds.includes(anchor.kind)) {
      issues.push(
        issue(
          "PROP_ANCHOR_KIND_MISMATCH",
          `Prop '${propRef.prop_id}' cannot be placed on anchor kind '${anchor.kind}'.`,
          ["props", String(index), "anchor_ref"],
        ),
      );
      return;
    }

    for (const requiredTag of prop.required_tags) {
      if (!anchor.tags.includes(requiredTag)) {
        const matchingAnchors = module.anchors
          .filter((a) => a.tags.includes(requiredTag))
          .map((a) => `${instanceId}.${a.id}`);
        const matchingSuggestion =
          matchingAnchors.length > 0
            ? `Anchors in '${instanceId}' with tag '${requiredTag}': ${matchingAnchors.join(", ")}.`
            : `No anchors in '${instanceId}' have tag '${requiredTag}'. Consider a different module instance or prop.`;
        issues.push(
          issue(
            "PROP_ANCHOR_TAG_MISMATCH",
            `Prop '${propRef.prop_id}' requires anchor tag '${requiredTag}', which '${propRef.anchor_ref}' does not provide.`,
            ["props", String(index), "anchor_ref"],
            "error",
            matchingSuggestion,
          ),
        );
        return;
      }
    }

    if (occupiedAnchorRefs.has(propRef.anchor_ref)) {
      issues.push(
        issue(
          "PROP_ANCHOR_OCCUPIED",
          `Anchor '${propRef.anchor_ref}' is already occupied by another prop.`,
          ["props", String(index), "anchor_ref"],
        ),
      );
      return;
    }

    occupiedAnchorRefs.add(propRef.anchor_ref);
  });

  if (draft.props.length > draft.constraints.max_props) {
    issues.push(
      issue(
        "PROP_LIMIT_EXCEEDED",
        `Scene requests ${draft.props.length} props but the limit is ${draft.constraints.max_props}.`,
        ["constraints", "max_props"],
      ),
    );
  }

  if (draft.layout.modules.length > 1 && draft.layout.connections.length === 0) {
    issues.push(
      issue(
        "LAYOUT_DISCONNECTED",
        "Scenes with multiple modules must define at least one connection.",
        ["layout", "connections"],
      ),
    );
  } else if (draft.layout.modules.length > 1) {
    const [firstModule] = draft.layout.modules;
    const visited = new Set<string>();
    const queue = firstModule ? [firstModule.instance_id] : [];

    while (queue.length > 0) {
      const current = queue.shift();

      if (!current || visited.has(current)) {
        continue;
      }

      visited.add(current);

      for (const neighbor of graph.get(current) ?? []) {
        if (!visited.has(neighbor)) {
          queue.push(neighbor);
        }
      }
    }

    if (visited.size !== draft.layout.modules.length) {
      issues.push(
        issue(
          "LAYOUT_DISCONNECTED",
          "The module connection graph is disconnected.",
          ["layout", "connections"],
        ),
      );
    }
  }

  const budget = estimateBudget(draft, registry);

  if (budget.total_points > draft.constraints.max_budget_points) {
    issues.push(
      issue(
        "BUDGET_EXCEEDED",
        `Scene budget is ${budget.total_points} but the maximum allowed budget is ${draft.constraints.max_budget_points}.`,
        ["constraints", "max_budget_points"],
      ),
    );
  }

  return {
    ok: issues.every((entry) => entry.severity !== "error"),
    issues,
    draft,
    budget,
  };
}

