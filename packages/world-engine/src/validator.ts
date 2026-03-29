import {
  defaultSceneRegistry,
  getAtmosphereSupportedVisualControls,
  getLightSupportedVisualControls,
  getModuleSupportedVisualControls,
  getPropSupportedVisualControls,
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

function connectorDirection(id: string): "entry" | "exit" | null {
  if (id.startsWith("entry_")) return "entry";
  if (id.startsWith("exit_")) return "exit";
  return null;
}

function connectorSide(id: string): "north" | "south" | "east" | "west" | null {
  if (id.endsWith("_north")) return "north";
  if (id.endsWith("_south")) return "south";
  if (id.endsWith("_east")) return "east";
  if (id.endsWith("_west")) return "west";
  return null;
}

function oppositeConnectorSide(side: "north" | "south" | "east" | "west") {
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

function rotatePointY(
  point: [number, number, number],
  rotationY: number,
): [number, number, number] {
  const cos = Math.cos(rotationY);
  const sin = Math.sin(rotationY);
  const [x, y, z] = point;

  return [
    x * cos + z * sin,
    y,
    -x * sin + z * cos,
  ];
}

function transformPoint(
  localPoint: [number, number, number],
  transform: {
    position: [number, number, number];
    rotation: [number, number, number];
    scale: [number, number, number];
  },
): [number, number, number] {
  const scaled: [number, number, number] = [
    localPoint[0] * transform.scale[0],
    localPoint[1] * transform.scale[1],
    localPoint[2] * transform.scale[2],
  ];

  const rotated = rotatePointY(scaled, transform.rotation[1]);

  return [
    rotated[0] + transform.position[0],
    rotated[1] + transform.position[1],
    rotated[2] + transform.position[2],
  ];
}

function footprintBounds(
  moduleRef: SceneSpecDraft["layout"]["modules"][number],
  module: ModuleCatalogEntry,
) {
  const halfX = (module.size[0] * moduleRef.transform.scale[0]) / 2;
  const halfZ = (module.size[2] * moduleRef.transform.scale[2]) / 2;

  const corners = ([
    [-halfX, 0, -halfZ],
    [halfX, 0, -halfZ],
    [-halfX, 0, halfZ],
    [halfX, 0, halfZ],
  ] as Array<[number, number, number]>).map((corner) => transformPoint(corner, moduleRef.transform));

  return {
    minX: Math.min(...corners.map((c) => c[0])),
    maxX: Math.max(...corners.map((c) => c[0])),
    minZ: Math.min(...corners.map((c) => c[2])),
    maxZ: Math.max(...corners.map((c) => c[2])),
  };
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

function collectExpectedLightNodeIds(
  draft: SceneSpecDraft,
  instanceToModule: Map<string, ModuleCatalogEntry>,
): Set<string> {
  const ids = new Set<string>();

  for (const moduleRef of draft.layout.modules) {
    const module = instanceToModule.get(moduleRef.instance_id);
    if (!module?.render_recipe.embedded_lights?.length) {
      continue;
    }

    module.render_recipe.embedded_lights.forEach((lightSpec, lightIndex) => {
      let positionCount = 0;

      for (const anchorId of lightSpec.anchor_ids ?? []) {
        if (module.anchors.some((anchor) => anchor.id === anchorId)) {
          ids.add(`light:${moduleRef.instance_id}:${lightIndex}:${positionCount}`);
          positionCount += 1;
        }
      }

      for (const _ of lightSpec.local_positions ?? []) {
        ids.add(`light:${moduleRef.instance_id}:${lightIndex}:${positionCount}`);
        positionCount += 1;
      }
    });
  }

  return ids;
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
      const suggestionList =
        familyModules.length > 0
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

    const fromConnector = fromModule.connectors.find(
      (connector) => connector.id === from.connectorId,
    );
    const toConnector = toModule.connectors.find(
      (connector) => connector.id === to.connectorId,
    );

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

    const fromDirection = connectorDirection(from.connectorId);
    const toDirection = connectorDirection(to.connectorId);

    if (fromDirection && toDirection && fromDirection === toDirection) {
      issues.push(
        issue(
          "CONNECTOR_FLOW_MISMATCH",
          `Connection '${connection.from} -> ${connection.to}' must connect an exit_* connector to an entry_* connector.`,
          ["layout", "connections", String(index)],
        ),
      );
      return;
    }

    const fromSide = connectorSide(from.connectorId);
    const toSide = connectorSide(to.connectorId);

    if (fromSide && toSide && oppositeConnectorSide(fromSide) !== toSide) {
      issues.push(
        issue(
          "CONNECTOR_SIDE_MISMATCH",
          `Connection '${connection.from} -> ${connection.to}' must connect opposite sides.`,
          ["layout", "connections", String(index)],
        ),
      );
      return;
    }

    const fromModuleRef = draft.layout.modules.find(
      (m) => m.instance_id === from.instanceId,
    );
    const toModuleRef = draft.layout.modules.find(
      (m) => m.instance_id === to.instanceId,
    );

    if (fromModuleRef && toModuleRef) {
      const fromWorld = transformPoint(
        fromConnector.local_position,
        fromModuleRef.transform,
      );
      const toWorld = transformPoint(
        toConnector.local_position,
        toModuleRef.transform,
      );

      const dx = fromWorld[0] - toWorld[0];
      const dy = fromWorld[1] - toWorld[1];
      const dz = fromWorld[2] - toWorld[2];
      const distance = Math.sqrt(dx * dx + dy * dy + dz * dz);

      if (distance > 0.25) {
        issues.push(
          issue(
            "CONNECTOR_GAP",
            `Connection '${connection.from} -> ${connection.to}' leaves a ${distance.toFixed(2)} unit gap. Use snapped module placement.`,
            ["layout", "connections", String(index)],
          ),
        );
        return;
      }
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

  const expectedModuleNodeIds = new Set(draft.layout.modules.map((moduleRef) => `module:${moduleRef.instance_id}`));
  const expectedPropNodeIds = new Set(draft.props.map((propRef) => `prop:${propRef.anchor_ref}`));
  const expectedLightNodeIds = collectExpectedLightNodeIds(draft, instanceToModule);
  const allowedAtmosphereControls = new Set(
    getAtmosphereSupportedVisualControls().map((control) => control.key),
  );

  draft.visual_overrides.module_overrides.forEach((override, index) => {
    if (!expectedModuleNodeIds.has(override.node_id)) {
      issues.push(
        issue(
          "VISUAL_OVERRIDE_TARGET_NOT_FOUND",
          `Module visual override target '${override.node_id}' does not exist in this draft.`,
          ["visual_overrides", "module_overrides", String(index), "node_id"],
        ),
      );
      return;
    }

    const instanceId = override.node_id.replace(/^module:/, "");
    const moduleRef = draft.layout.modules.find((entry) => entry.instance_id === instanceId);
    const supportedKeys = new Set(
      moduleRef
        ? getModuleSupportedVisualControls(moduleRef.module_id).map((control) => control.key)
        : [],
    );

    for (const key of Object.keys(override.params)) {
      if (!supportedKeys.has(key)) {
        issues.push(
          issue(
            "VISUAL_PARAM_UNSUPPORTED",
            `Visual parameter '${key}' is not supported for module override '${override.node_id}'.`,
            ["visual_overrides", "module_overrides", String(index), "params", key],
          ),
        );
      }
    }
  });

  draft.visual_overrides.prop_overrides.forEach((override, index) => {
    if (!expectedPropNodeIds.has(override.node_id)) {
      issues.push(
        issue(
          "VISUAL_OVERRIDE_TARGET_NOT_FOUND",
          `Prop visual override target '${override.node_id}' does not exist in this draft.`,
          ["visual_overrides", "prop_overrides", String(index), "node_id"],
        ),
      );
      return;
    }

    const anchorRef = override.node_id.replace(/^prop:/, "");
    const propRef = draft.props.find((entry) => entry.anchor_ref === anchorRef);
    const supportedKeys = new Set(
      propRef
        ? getPropSupportedVisualControls(propRef.prop_id).map((control) => control.key)
        : [],
    );

    for (const key of Object.keys(override.params)) {
      if (!supportedKeys.has(key)) {
        issues.push(
          issue(
            "VISUAL_PARAM_UNSUPPORTED",
            `Visual parameter '${key}' is not supported for prop override '${override.node_id}'.`,
            ["visual_overrides", "prop_overrides", String(index), "params", key],
          ),
        );
      }
    }
  });

  draft.visual_overrides.light_overrides.forEach((override, index) => {
    if (!expectedLightNodeIds.has(override.node_id)) {
      issues.push(
        issue(
          "VISUAL_OVERRIDE_TARGET_NOT_FOUND",
          `Light visual override target '${override.node_id}' does not exist for this draft.`,
          ["visual_overrides", "light_overrides", String(index), "node_id"],
        ),
      );
      return;
    }

    const supportedKeys = new Set(getLightSupportedVisualControls().map((control) => control.key));
    for (const key of Object.keys(override).filter((entry) => entry !== "node_id")) {
      if (!supportedKeys.has(key)) {
        issues.push(
          issue(
            "VISUAL_PARAM_UNSUPPORTED",
            `Light visual override key '${key}' is not supported for '${override.node_id}'.`,
            ["visual_overrides", "light_overrides", String(index), key],
          ),
        );
      }
    }
  });

  if (draft.visual_overrides.atmosphere_override) {
    for (const key of Object.keys(draft.visual_overrides.atmosphere_override)) {
      if (!allowedAtmosphereControls.has(key)) {
        issues.push(
          issue(
            "VISUAL_PARAM_UNSUPPORTED",
            `Atmosphere override key '${key}' is not supported.`,
            ["visual_overrides", "atmosphere_override", key],
          ),
        );
      }
    }
  }

  const moduleEntries = draft.layout.modules
    .map((moduleRef) => ({
      moduleRef,
      module: instanceToModule.get(moduleRef.instance_id),
    }))
    .filter(
      (
        entry,
      ): entry is {
        moduleRef: SceneSpecDraft["layout"]["modules"][number];
        module: ModuleCatalogEntry;
      } => Boolean(entry.module),
    );

  for (let i = 0; i < moduleEntries.length; i += 1) {
    for (let j = i + 1; j < moduleEntries.length; j += 1) {
      const a = moduleEntries[i]!;
      const b = moduleEntries[j]!;

      const aBox = footprintBounds(a.moduleRef, a.module);
      const bBox = footprintBounds(b.moduleRef, b.module);

      const overlapX = Math.max(
        0,
        Math.min(aBox.maxX, bBox.maxX) - Math.max(aBox.minX, bBox.minX),
      );
      const overlapZ = Math.max(
        0,
        Math.min(aBox.maxZ, bBox.maxZ) - Math.max(aBox.minZ, bBox.minZ),
      );

      if (overlapX > 0.25 && overlapZ > 0.25) {
        issues.push(
          issue(
            "MODULE_OVERLAP",
            `Modules '${a.moduleRef.instance_id}' and '${b.moduleRef.instance_id}' overlap in world space.`,
            ["layout", "modules"],
          ),
        );
      }
    }
  }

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
