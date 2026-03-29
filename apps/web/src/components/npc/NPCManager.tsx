'use client';

import { useEffect, useRef } from 'react';
import { NPCCharacter } from './NPCCharacter';
import type { CharacterRenderStatus } from './CharacterAvatar';
import { useCharacterStore } from '@/lib/character/store';
import type { Pathfinder } from '@/lib/nav/pathfinder';
import {
  findMissingCharacterSpawns,
  planCharacterSpawnSync,
  type CharacterSpawnConfig as NPCSpawnConfig,
} from '@/lib/character/spawnPlan';


interface NPCManagerProps {
  spawns: NPCSpawnConfig[];
  onInteract?: (instanceId: string) => void;
  /** Optional pathfinder for navmesh-based NPC movement. */
  pathfinder?: Pathfinder | null;
  onRenderStatusChange?: (status: CharacterRenderStatus) => void;
  overlaysVisible?: boolean;
}

// NPCManager owns character instantiation lifecycle and renders all NPCCharacter nodes.
export function NPCManager({
  spawns,
  onInteract,
  pathfinder,
  onRenderStatusChange,
  overlaysVisible = true,
}: NPCManagerProps) {
  const spawnCharacter = useCharacterStore((s) => s.spawnCharacter);
  const despawnCharacter = useCharacterStore((s) => s.despawnCharacter);
  const setCharacterPosition = useCharacterStore((s) => s.setCharacterPosition);
  const characters = useCharacterStore((s) => s.characters);
  const previousSpawnsRef = useRef<NPCSpawnConfig[]>([]);

  useEffect(() => {
    const plan = planCharacterSpawnSync(previousSpawnsRef.current, spawns);

    plan.despawn.forEach((instanceId) => {
      despawnCharacter(instanceId);
    });

    plan.spawn.forEach(
      ({
        instanceId,
        archetypeId,
        spawnAnchor,
        position,
        sceneRole,
        displayName,
        roleLabel,
        personaPrompt,
        contentSummary,
        sourcePrompt,
        voiceProfileId,
        generatedAvatarUrl,
        generatedAvatarPreviewUrl,
        generatedRiggedAvatarUrl,
      }) => {
        spawnCharacter(instanceId, archetypeId, spawnAnchor, position, sceneRole, {
          displayName,
          roleLabel,
          personaPrompt,
          contentSummary,
          sourcePrompt,
          voiceProfileId,
          generatedAvatarUrl,
          generatedAvatarPreviewUrl,
          generatedRiggedAvatarUrl,
        });
      }
    );

    plan.reposition.forEach(({ instanceId, position }) => {
      setCharacterPosition(instanceId, position);
    });

    const missingSpawns = findMissingCharacterSpawns(Object.keys(characters), spawns);
    missingSpawns.forEach(
      ({
        instanceId,
        archetypeId,
        spawnAnchor,
        position,
        sceneRole,
        displayName,
        roleLabel,
        personaPrompt,
        contentSummary,
        sourcePrompt,
        voiceProfileId,
        generatedAvatarUrl,
        generatedAvatarPreviewUrl,
        generatedRiggedAvatarUrl,
      }) => {
        spawnCharacter(instanceId, archetypeId, spawnAnchor, position, sceneRole, {
          displayName,
          roleLabel,
          personaPrompt,
          contentSummary,
          sourcePrompt,
          voiceProfileId,
          generatedAvatarUrl,
          generatedAvatarPreviewUrl,
          generatedRiggedAvatarUrl,
        });
      }
    );

    previousSpawnsRef.current = spawns;
  }, [characters, despawnCharacter, setCharacterPosition, spawnCharacter, spawns]);

  return (
    <>
      {spawns
        .map(({ instanceId }) => instanceId)
        .filter((instanceId) => Boolean(characters[instanceId]))
        .map((instanceId) => (
        <NPCCharacter
          key={instanceId}
          instanceId={instanceId}
          onInteract={onInteract}
          pathfinder={pathfinder}
          onRenderStatusChange={onRenderStatusChange}
          overlaysVisible={overlaysVisible}
        />
      ))}
    </>
  );
}
