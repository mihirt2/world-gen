'use client';

import { useEffect } from 'react';
import { NPCCharacter } from './NPCCharacter';
import { useCharacterStore } from '@/lib/character/store';
import type { Pathfinder } from '@/lib/nav/pathfinder';

interface NPCSpawnConfig {
  instanceId: string;
  archetypeId: string;
  spawnAnchor: string;
  position: [number, number, number];
  sceneRole?: string;
}

interface NPCManagerProps {
  spawns: NPCSpawnConfig[];
  onInteract?: (instanceId: string) => void;
  /** Optional pathfinder for navmesh-based NPC movement. */
  pathfinder?: Pathfinder | null;
}

// NPCManager owns character instantiation lifecycle and renders all NPCCharacter nodes.
export function NPCManager({ spawns, onInteract, pathfinder }: NPCManagerProps) {
  const spawnCharacter = useCharacterStore((s) => s.spawnCharacter);
  const despawnCharacter = useCharacterStore((s) => s.despawnCharacter);
  const characters = useCharacterStore((s) => s.characters);

  useEffect(() => {
    // Spawn all configured characters
    spawns.forEach(({ instanceId, archetypeId, spawnAnchor, position, sceneRole }) => {
      spawnCharacter(instanceId, archetypeId, spawnAnchor, position, sceneRole);
    });

    // Despawn on unmount
    return () => {
      spawns.forEach(({ instanceId }) => despawnCharacter(instanceId));
    };
    // spawns identity assumed stable (pass memoized array from parent)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <>
      {Object.keys(characters).map((instanceId) => (
        <NPCCharacter
          key={instanceId}
          instanceId={instanceId}
          onInteract={onInteract}
          pathfinder={pathfinder}
        />
      ))}
    </>
  );
}
