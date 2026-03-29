export interface CharacterSpawnConfig {
  instanceId: string;
  archetypeId: string;
  spawnAnchor: string;
  position: [number, number, number];
  sceneRole?: string;
  displayName?: string;
  roleLabel?: string;
  personaPrompt?: string;
  contentSummary?: string;
  sourcePrompt?: string;
  voiceProfileId?: string;
  generatedAvatarUrl?: string;
  generatedAvatarPreviewUrl?: string;
  generatedRiggedAvatarUrl?: string;
}

export interface CharacterSpawnPlan {
  spawn: CharacterSpawnConfig[];
  despawn: string[];
  reposition: Array<{
    instanceId: string;
    position: [number, number, number];
  }>;
}

function samePosition(
  left: [number, number, number],
  right: [number, number, number]
): boolean {
  return left[0] === right[0] && left[1] === right[1] && left[2] === right[2];
}

export function findMissingCharacterSpawns(
  activeInstanceIds: Iterable<string>,
  desired: CharacterSpawnConfig[]
): CharacterSpawnConfig[] {
  const activeIds = new Set(activeInstanceIds);
  return desired.filter(({ instanceId }) => !activeIds.has(instanceId));
}

export function planCharacterSpawnSync(
  previous: CharacterSpawnConfig[],
  next: CharacterSpawnConfig[]
): CharacterSpawnPlan {
  const previousById = new Map(previous.map((spawn) => [spawn.instanceId, spawn]));
  const nextById = new Map(next.map((spawn) => [spawn.instanceId, spawn]));

  const plan: CharacterSpawnPlan = {
    spawn: [],
    despawn: [],
    reposition: [],
  };

  for (const previousSpawn of previous) {
    const nextSpawn = nextById.get(previousSpawn.instanceId);
    if (!nextSpawn) {
      plan.despawn.push(previousSpawn.instanceId);
      continue;
    }

    const identityChanged =
      previousSpawn.archetypeId !== nextSpawn.archetypeId ||
      previousSpawn.spawnAnchor !== nextSpawn.spawnAnchor ||
      (previousSpawn.sceneRole ?? '') !== (nextSpawn.sceneRole ?? '') ||
      (previousSpawn.displayName ?? '') !== (nextSpawn.displayName ?? '') ||
      (previousSpawn.roleLabel ?? '') !== (nextSpawn.roleLabel ?? '') ||
      (previousSpawn.personaPrompt ?? '') !== (nextSpawn.personaPrompt ?? '') ||
      (previousSpawn.contentSummary ?? '') !== (nextSpawn.contentSummary ?? '') ||
      (previousSpawn.sourcePrompt ?? '') !== (nextSpawn.sourcePrompt ?? '') ||
      (previousSpawn.voiceProfileId ?? '') !== (nextSpawn.voiceProfileId ?? '');

    if (identityChanged) {
      plan.despawn.push(previousSpawn.instanceId);
      plan.spawn.push(nextSpawn);
      continue;
    }

    if (!samePosition(previousSpawn.position, nextSpawn.position)) {
      plan.reposition.push({
        instanceId: nextSpawn.instanceId,
        position: nextSpawn.position,
      });
    }
  }

  for (const nextSpawn of next) {
    if (!previousById.has(nextSpawn.instanceId)) {
      plan.spawn.push(nextSpawn);
    }
  }

  return plan;
}
