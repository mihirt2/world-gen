'use client';

// ─── NPCCharacter ─────────────────────────────────────────────────────────────
// Handles positioning, orientation, HUD overlays, and interaction triggers for
// a single NPC instance.  Geometry / animation are fully delegated to
// <CharacterAvatar> which decides whether to use real GLTF or placeholder mesh.

import { useRef, useCallback } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import { useCharacterStore } from '@/lib/character/store';
import { getArchetype } from '@/lib/character/archetypes';
import { NPCMovementController } from '@/lib/character/movementController';
import type { Pathfinder } from '@/lib/nav/pathfinder';
import { CharacterAvatar } from './CharacterAvatar';

// ─── Actions that require navmesh path-following ──────────────────────────────
const WALK_ACTIONS = new Set(['walk_to_anchor', 'take_small_step_closer']);

interface NPCCharacterProps {
  instanceId: string;
  onInteract?: (instanceId: string) => void;
  pathfinder?: Pathfinder | null;
}

export function NPCCharacter({ instanceId, onInteract, pathfinder }: NPCCharacterProps) {
  const character = useCharacterStore((s) => s.characters[instanceId]);
  const setAction = useCharacterStore((s) => s.setAction);

  const groupRef = useRef<THREE.Group>(null!);
  const bobPhase = useRef(0);

  // Path-following state
  const currentPath = useRef<THREE.Vector3[]>([]);
  const pathIndex = useRef(0);
  const lastAction = useRef<string>('');

  // Stable movement controller instance per NPC.
  const movementController = useRef(new NPCMovementController(instanceId));

  // Memoised callback to avoid recreating it every frame.
  const doSetAction = useCallback(
    (action: Parameters<typeof setAction>[1]) => setAction(instanceId, action),
    [instanceId, setAction]
  );

  // Hooks must be called unconditionally, before any early return.
  useFrame((_, delta) => {
    if (!groupRef.current || !character) return;

    const action = character.currentAction;

    // ── Clear path when the action changes away from a walk intent ────────────
    if (action !== lastAction.current) {
      if (!WALK_ACTIONS.has(action)) {
        currentPath.current = [];
        pathIndex.current = 0;
      }
      lastAction.current = action;
    }

    // ── Path-following for walk intents ───────────────────────────────────────
    if (WALK_ACTIONS.has(action) && pathfinder) {
      const currentPos = groupRef.current.position.clone();
      currentPos.y = character.position[1]; // keep Y from state

      // Determine target position from character state.
      // For walk_to_anchor the target is the NPC's spawn anchor position — in a
      // fuller implementation the scene compiler would resolve a world-space
      // position from the anchor id.  For now we fall back to a sensible default.
      const targetPos = new THREE.Vector3(0, character.position[1], 0);

      // Request a new path if we don't have one yet.
      if (currentPath.current.length === 0) {
        const snappedFrom = pathfinder.getClosestPoint(currentPos);
        const snappedTo = pathfinder.getClosestPoint(targetPos);
        const path = pathfinder.findPath(snappedFrom, snappedTo);
        if (path && path.length > 0) {
          currentPath.current = path;
          pathIndex.current = 0;
        } else {
          // No navmesh path found — fall back to direct movement via the
          // existing step() logic so the NPC is not frozen.
          const result = movementController.current.step(
            currentPos,
            action,
            { type: 'anchor', position: [targetPos.x, targetPos.y, targetPos.z] },
            delta
          );
          groupRef.current.position.copy(result.position);
          if (result.facingAngle !== null) {
            groupRef.current.rotation.y = THREE.MathUtils.lerp(
              groupRef.current.rotation.y,
              result.facingAngle,
              delta * 5
            );
          }
          return;
        }
      }

      // Advance along the path.
      const stepResult = movementController.current.stepAlongPath(
        currentPos,
        currentPath.current,
        delta,
        pathIndex.current
      );

      groupRef.current.position.copy(stepResult.position);
      pathIndex.current = stepResult.pathIndex;

      // Face the direction of movement.
      if (!stepResult.arrived && currentPath.current.length > 0) {
        const waypoint = currentPath.current[stepResult.pathIndex];
        if (waypoint) {
          const dir = waypoint.clone().sub(stepResult.position);
          dir.y = 0;
          if (dir.lengthSq() > 0.0001) {
            const angle = Math.atan2(dir.x, dir.z);
            groupRef.current.rotation.y = THREE.MathUtils.lerp(
              groupRef.current.rotation.y,
              angle,
              delta * 5
            );
          }
        }
      }

      if (stepResult.arrived) {
        currentPath.current = [];
        pathIndex.current = 0;
        doSetAction('idle');
      }

      return;
    }

    // ── Idle bob: gentle vertical oscillation when not speaking ───────────────
    if (!character.isSpeaking) {
      bobPhase.current += delta * 1.2;
      groupRef.current.position.y =
        character.position[1] + Math.sin(bobPhase.current) * 0.03;
    } else {
      // Keep group Y stable while CharacterAvatar drives head bob internally.
      groupRef.current.position.y = character.position[1];
    }

    // ── Face player: rotate the whole group toward world origin (simplified) ──
    if (character.currentAction === 'face_player' || character.isSpeaking) {
      const target = new THREE.Vector3(0, groupRef.current.position.y, 0);
      const dir = target.clone().sub(groupRef.current.position).normalize();
      if (dir.lengthSq() > 0.001) {
        const angle = Math.atan2(dir.x, dir.z);
        groupRef.current.rotation.y = THREE.MathUtils.lerp(
          groupRef.current.rotation.y,
          angle,
          delta * 4,
        );
      }
    }
  });

  if (!character) return null;

  const archetype = getArchetype(character.archetypeId);

  return (
    <group
      ref={groupRef}
      position={character.position}
      onClick={() => onInteract?.(instanceId)}
    >
      {/* ── Avatar geometry + animation (GLTF or placeholder) ── */}
      <CharacterAvatar
        instanceId={instanceId}
        archetypeId={character.archetypeId}
        blendshapeWeights={character.blendshapeWeights}
        currentAction={character.currentAction}
        isSpeaking={character.isSpeaking}
      />

      {/* ── Speaking indicator ring ── */}
      {character.isSpeaking && (
        <mesh position={[0, 2.0, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.3, 0.02, 8, 32]} />
          <meshStandardMaterial
            color="#2ecc71"
            emissive="#2ecc71"
            emissiveIntensity={1.5}
          />
        </mesh>
      )}

      {/* ── Listening indicator ring ── */}
      {character.isListening && (
        <mesh position={[0, 2.0, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.3, 0.02, 8, 32]} />
          <meshStandardMaterial
            color="#9b59b6"
            emissive="#9b59b6"
            emissiveIntensity={1.5}
          />
        </mesh>
      )}

      {/* ── Name label — always faces camera via Html ── */}
      <Html position={[0, 2.3, 0]} center distanceFactor={6}>
        <div className="text-white text-xs font-bold bg-black/60 px-2 py-0.5 rounded pointer-events-none select-none whitespace-nowrap">
          {archetype.displayName}
        </div>
      </Html>

      {/* ── Interact prompt ── */}
      {!character.isSpeaking && !character.isListening && (
        <Html position={[0, -0.1, 0]} center distanceFactor={8}>
          <div className="text-white/70 text-xs bg-black/40 px-2 py-0.5 rounded pointer-events-none select-none">
            [click to talk]
          </div>
        </Html>
      )}
    </group>
  );
}
