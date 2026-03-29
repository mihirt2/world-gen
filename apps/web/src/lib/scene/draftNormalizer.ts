import { defaultSceneRegistry, type ModuleCatalogEntry } from '@world-gen/asset-registry';
import type { SceneSpecDraft } from '@world-gen/scene-schema';
import { Euler, Vector3 as ThreeVector3 } from 'three';

type Side = 'north' | 'south' | 'east' | 'west';

function transformPoint(
  localPoint: [number, number, number],
  transform: {
    position: [number, number, number];
    rotation: [number, number, number];
    scale: [number, number, number];
  }
): [number, number, number] {
  const point = new ThreeVector3(localPoint[0], localPoint[1], localPoint[2]);
  const scale = new ThreeVector3(transform.scale[0], transform.scale[1], transform.scale[2]);
  const position = new ThreeVector3(transform.position[0], transform.position[1], transform.position[2]);
  const rotation = new Euler(
    transform.rotation[0],
    transform.rotation[1],
    transform.rotation[2],
    'XYZ',
  );

  point.multiply(scale);
  point.applyEuler(rotation);
  point.add(position);

  return [point.x, point.y, point.z];
}

function sideFromConnectorId(id: string): Side | null {
  if (id.endsWith('_north')) return 'north';
  if (id.endsWith('_south')) return 'south';
  if (id.endsWith('_east')) return 'east';
  if (id.endsWith('_west')) return 'west';
  return null;
}

function oppositeSide(side: Side): Side {
  switch (side) {
    case 'north':
      return 'south';
    case 'south':
      return 'north';
    case 'east':
      return 'west';
    case 'west':
      return 'east';
  }
}

function rotateSideY(side: Side, quarterTurns: 0 | 1 | 2 | 3): Side {
  const order: Side[] = ['north', 'east', 'south', 'west'];
  const index = order.indexOf(side);
  return order[(index + quarterTurns) % 4]!;
}

function quarterTurnsForMapping(from: Side, to: Side): 0 | 1 | 2 | 3 {
  for (const turns of [0, 1, 2, 3] as const) {
    if (rotateSideY(from, turns) === to) return turns;
  }
  return 0;
}

function footprintBounds(
  transform: {
    position: [number, number, number];
    rotation: [number, number, number];
    scale: [number, number, number];
  },
  size: [number, number, number],
) {
  const halfX = size[0] / 2;
  const halfZ = size[2] / 2;
  const corners: Array<[number, number, number]> = [
    [-halfX, 0, -halfZ],
    [halfX, 0, -halfZ],
    [-halfX, 0, halfZ],
    [halfX, 0, halfZ],
  ];
  const worldCorners = corners.map((corner) => transformPoint(corner, transform));

  return {
    minX: Math.min(...worldCorners.map((corner) => corner[0])),
    maxX: Math.max(...worldCorners.map((corner) => corner[0])),
    minZ: Math.min(...worldCorners.map((corner) => corner[2])),
    maxZ: Math.max(...worldCorners.map((corner) => corner[2])),
  };
}

function modulesOverlap(
  aRef: SceneSpecDraft['layout']['modules'][number],
  bRef: SceneSpecDraft['layout']['modules'][number],
): boolean {
  const a = defaultSceneRegistry.modulesById.get(aRef.module_id);
  const b = defaultSceneRegistry.modulesById.get(bRef.module_id);
  if (!a || !b) {
    return false;
  }

  const aBox = footprintBounds(aRef.transform, a.size);
  const bBox = footprintBounds(bRef.transform, b.size);
  const overlapX = Math.max(0, Math.min(aBox.maxX, bBox.maxX) - Math.max(aBox.minX, bBox.minX));
  const overlapZ = Math.max(0, Math.min(aBox.maxZ, bBox.maxZ) - Math.max(aBox.minZ, bBox.minZ));

  return overlapX > 0.25 && overlapZ > 0.25;
}

function canPlaceWithoutOverlap(
  candidate: SceneSpecDraft['layout']['modules'][number],
  placed: SceneSpecDraft['layout']['modules'],
): boolean {
  return placed.every((existing) => !modulesOverlap(existing, candidate));
}

function chooseWorldFamily(draft: SceneSpecDraft): string {
  const validModules = draft.layout.modules
    .map((moduleRef) => defaultSceneRegistry.modulesById.get(moduleRef.module_id))
    .filter((module): module is ModuleCatalogEntry => Boolean(module));

  const counts = new Map<string, number>();
  for (const module of validModules) {
    counts.set(module.world_family, (counts.get(module.world_family) ?? 0) + 1);
  }

  const best = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  return best ?? draft.world_family;
}

function normalizeModules(draft: SceneSpecDraft): SceneSpecDraft['layout']['modules'] {
  const worldFamily = chooseWorldFamily(draft);
  const filtered = draft.layout.modules
    .filter((moduleRef) => defaultSceneRegistry.modulesById.has(moduleRef.module_id))
    .filter((moduleRef) => {
      const module = defaultSceneRegistry.modulesById.get(moduleRef.module_id)!;
      return module.world_family === worldFamily;
    })
    .slice(0, 4)
    .map((moduleRef, index) => ({
      module_id: moduleRef.module_id,
      instance_id: moduleRef.instance_id?.trim() || `m${index + 1}`,
      transform: {
        position: [0, 0, 0] as [number, number, number],
        rotation: [0, 0, 0] as [number, number, number],
        scale: [1, 1, 1] as [number, number, number],
      },
    }));

  const seen = new Set<string>();
  return filtered.map((moduleRef, index) => {
    const fallback = `m${index + 1}`;
    const baseId = moduleRef.instance_id || fallback;
    const instance_id = seen.has(baseId) ? `${fallback}_${index + 1}` : baseId;
    seen.add(instance_id);
    return { ...moduleRef, instance_id };
  });
}

function autoLayoutModules(
  modules: SceneSpecDraft['layout']['modules']
): Pick<SceneSpecDraft['layout'], 'modules' | 'connections'> {
  if (modules.length === 0) {
    return { modules: [], connections: [] };
  }

  const placed: SceneSpecDraft['layout']['modules'] = [
    {
      ...modules[0]!,
      transform: {
        position: [0, 0, 0],
        rotation: [0, 0, 0],
        scale: [1, 1, 1],
      },
    },
  ];
  const connections: SceneSpecDraft['layout']['connections'] = [];
  const usedConnectorRefs = new Set<string>();
  const droppedModules: Array<{ instance_id: string; module_id: string; reason: string }> = [];

  for (let i = 1; i < modules.length; i += 1) {
    const nextInput = modules[i]!;
    const nextCatalog = defaultSceneRegistry.modulesById.get(nextInput.module_id)!;
    let accepted:
      | {
          module: SceneSpecDraft['layout']['modules'][number];
          connection: SceneSpecDraft['layout']['connections'][number];
        }
      | null = null;

    for (let placedIndex = placed.length - 1; placedIndex >= 0 && !accepted; placedIndex -= 1) {
      const previousPlaced = placed[placedIndex]!;
      const previousCatalog = defaultSceneRegistry.modulesById.get(previousPlaced.module_id)!;
      const previousConnectors = previousCatalog.connectors
        .filter((connector) => connector.id.startsWith('exit_'));
      const nextConnectors = nextCatalog.connectors
        .filter((connector) => connector.id.startsWith('entry_'));

      if (previousConnectors.length === 0 || nextConnectors.length === 0) {
        continue;
      }

      for (const previousConnector of previousConnectors) {
        const previousRef = `${previousPlaced.instance_id}.${previousConnector.id}`;
        if (usedConnectorRefs.has(previousRef)) continue;

        for (const nextConnector of nextConnectors) {
          const nextRef = `${nextInput.instance_id}.${nextConnector.id}`;
          if (usedConnectorRefs.has(nextRef)) continue;

          const previousSide = sideFromConnectorId(previousConnector.id) ?? 'north';
          const nextSide = sideFromConnectorId(nextConnector.id) ?? 'south';
          const desiredNextSide = oppositeSide(previousSide);
          const quarterTurns = quarterTurnsForMapping(nextSide, desiredNextSide);
          const rotationY = (Math.PI / 2) * quarterTurns;

          const previousWorld = transformPoint(
            previousConnector.local_position,
            previousPlaced.transform,
          ) as [number, number, number];
          const rotatedNextLocal = transformPoint(nextConnector.local_position, {
            position: [0, 0, 0],
            rotation: [0, rotationY, 0],
            scale: [1, 1, 1],
          }) as [number, number, number];

          const candidateModule: SceneSpecDraft['layout']['modules'][number] = {
            ...nextInput,
            transform: {
              position: [
                previousWorld[0] - rotatedNextLocal[0],
                previousWorld[1] - rotatedNextLocal[1],
                previousWorld[2] - rotatedNextLocal[2],
              ],
              rotation: [0, rotationY, 0],
              scale: [1, 1, 1],
            },
          };

          if (!canPlaceWithoutOverlap(candidateModule, placed)) {
            continue;
          }

          accepted = {
            module: candidateModule,
            connection: {
              from: previousRef,
              to: nextRef,
            },
          };
          break;
        }
      }
    }

    if (!accepted) {
      droppedModules.push({
        instance_id: nextInput.instance_id,
        module_id: nextInput.module_id,
        reason: 'no non-overlapping exit_to_entry placement found',
      });
      continue;
    }

    placed.push(accepted.module);
    connections.push(accepted.connection);
    usedConnectorRefs.add(accepted.connection.from);
    usedConnectorRefs.add(accepted.connection.to);
  }

  if (droppedModules.length > 0) {
    console.warn('[scene-normalizer] dropped modules during auto-layout', {
      droppedModules,
      keptModuleIds: placed.map((moduleRef) => ({
        instance_id: moduleRef.instance_id,
        module_id: moduleRef.module_id,
      })),
      connections,
    });
  }

  return { modules: placed, connections };
}

function normalizeProps(
  draft: SceneSpecDraft,
  modules: SceneSpecDraft['layout']['modules'],
  worldFamily: string,
): SceneSpecDraft['props'] {
  const occupied = new Set<string>();
  const byInstance = new Map(modules.map((moduleRef) => [moduleRef.instance_id, moduleRef]));
  let totalBudget = modules.reduce((sum, moduleRef) => {
    const module = defaultSceneRegistry.modulesById.get(moduleRef.module_id);
    return sum + (module?.budget_points ?? 0);
  }, 0);

  const props: SceneSpecDraft['props'] = [];
  const candidateProps = draft.props.filter((propRef) => defaultSceneRegistry.propsById.has(propRef.prop_id));

  for (const propRef of candidateProps) {
    const prop = defaultSceneRegistry.propsById.get(propRef.prop_id)!;
    if (totalBudget + prop.budget_points > draft.constraints.max_budget_points) {
      continue;
    }

    let chosenAnchorRef: string | null = null;
    const [requestedInstanceId, requestedAnchorId] = propRef.anchor_ref.split('.');

    if (requestedInstanceId && requestedAnchorId) {
      const moduleRef = byInstance.get(requestedInstanceId);
      const module = moduleRef ? defaultSceneRegistry.modulesById.get(moduleRef.module_id) : null;
      const anchor = module?.anchors.find((entry) => entry.id === requestedAnchorId);
      const validRequested =
        module &&
        module.world_family === worldFamily &&
        anchor &&
        prop.valid_anchor_kinds.includes(anchor.kind) &&
        prop.required_tags.every((tag) => anchor.tags.includes(tag)) &&
        !occupied.has(propRef.anchor_ref);

      if (validRequested) {
        chosenAnchorRef = propRef.anchor_ref;
      }
    }

    if (!chosenAnchorRef) {
      for (const moduleRef of modules) {
        const module = defaultSceneRegistry.modulesById.get(moduleRef.module_id)!;
        for (const anchor of module.anchors) {
          const candidateAnchorRef = `${moduleRef.instance_id}.${anchor.id}`;
          if (occupied.has(candidateAnchorRef)) continue;
          if (!prop.valid_anchor_kinds.includes(anchor.kind)) continue;
          if (!prop.required_tags.every((tag) => anchor.tags.includes(tag))) continue;
          chosenAnchorRef = candidateAnchorRef;
          break;
        }
        if (chosenAnchorRef) break;
      }
    }

    if (!chosenAnchorRef) {
      continue;
    }

    occupied.add(chosenAnchorRef);
    totalBudget += prop.budget_points;
    props.push({
      prop_id: propRef.prop_id,
      anchor_ref: chosenAnchorRef,
    });
  }

  return props.slice(0, draft.constraints.max_props);
}

export function normalizeSceneDraft(draft: SceneSpecDraft): SceneSpecDraft {
  const world_family = chooseWorldFamily(draft);
  const seedModules = normalizeModules(draft);
  const { modules, connections } = autoLayoutModules(seedModules);
  const props = normalizeProps(draft, modules, world_family);

  return {
    ...draft,
    world_family,
    layout: {
      modules,
      connections,
    },
    props,
  };
}
