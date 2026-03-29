'use client';

// ─── NPCCharacter ─────────────────────────────────────────────────────────────
// Handles positioning, orientation, HUD overlays, and interaction triggers for
// a single NPC instance.  Geometry / animation are fully delegated to
// <CharacterAvatar> which decides whether to use real GLTF or placeholder mesh.

import { useRef, useCallback, useEffect } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import { useCharacterStore } from '@/lib/character/store';
import { getArchetype } from '@/lib/character/archetypes';
import {
  createWanderState,
  getWanderProfile,
  NPCMovementController,
  planWanderStep,
  type WanderState,
} from '@/lib/character/movementController';
import type { ActionTag } from '@/lib/character/types';
import type { Pathfinder } from '@/lib/nav/pathfinder';
import { CharacterAvatar, type CharacterRenderStatus } from './CharacterAvatar';

function normalizeAngleDelta(target: number, current: number): number {
  let delta = target - current;
  while (delta > Math.PI) delta -= Math.PI * 2;
  while (delta < -Math.PI) delta += Math.PI * 2;
  return delta;
}

// ─── Actions that require navmesh path-following ──────────────────────────────
const WALK_ACTIONS = new Set(['walk_to_anchor', 'take_small_step_closer']);
const AMBIENT_IDLE_ACTIONS = new Set<ActionTag>(['idle', 'hold_position', 'look_around', 'walk_to_anchor']);
const AMBIENT_BOUNDS = {
  minX: -7.4,
  maxX: 7.4,
  minZ: -10.2,
  maxZ: -0.8,
};
const AMBIENT_TURN_STEP = 0.12;

function clampAmbientPosition(position: THREE.Vector3): THREE.Vector3 {
  position.x = THREE.MathUtils.clamp(position.x, AMBIENT_BOUNDS.minX, AMBIENT_BOUNDS.maxX);
  position.z = THREE.MathUtils.clamp(position.z, AMBIENT_BOUNDS.minZ, AMBIENT_BOUNDS.maxZ);
  return position;
}

interface NPCCharacterProps {
  instanceId: string;
  onInteract?: (instanceId: string) => void;
  pathfinder?: Pathfinder | null;
  onRenderStatusChange?: (status: CharacterRenderStatus) => void;
  overlaysVisible?: boolean;
}

export function NPCCharacter({
  instanceId,
  onInteract,
  pathfinder,
  onRenderStatusChange,
  overlaysVisible = true,
}: NPCCharacterProps) {
  const character = useCharacterStore((s) => s.characters[instanceId]);
  const playerPosition = useCharacterStore((s) => s.playerPosition);
  const setAction = useCharacterStore((s) => s.setAction);
  const setCharacterPosition = useCharacterStore((s) => s.setCharacterPosition);
  const activeInteractionId = useCharacterStore((s) => s.activeInteractionId);
  const dialogueHistory = useCharacterStore((s) => s.dialogueHistory);
  const camera = useThree((state) => state.camera);

  const groupRef = useRef<THREE.Group>(null!);
  const bobPhase = useRef(0);
  const lastFacingLogRef = useRef<string | null>(null);
  const wanderStateRef = useRef<WanderState | null>(null);

  // Path-following state
  const currentPath = useRef<THREE.Vector3[]>([]);
  const pathIndex = useRef(0);
  const lastAction = useRef<string>('');

  // Stable movement controller instance per NPC.
  const movementController = useRef(new NPCMovementController(instanceId, 1.1));

  // Memoised callback to avoid recreating it every frame.
  const doSetAction = useCallback(
    (action: Parameters<typeof setAction>[1]) => setAction(instanceId, action),
    [instanceId, setAction]
  );

  useEffect(() => {
    if (activeInteractionId !== instanceId) return;

    const cameraPosition = new THREE.Vector3();
    camera.getWorldPosition(cameraPosition);
    const debugMessage = JSON.stringify({
      instanceId,
      targetSource: 'camera',
      cameraPosition: [
        Number(cameraPosition.x.toFixed(2)),
        Number(cameraPosition.y.toFixed(2)),
        Number(cameraPosition.z.toFixed(2)),
      ],
      playerPosition: playerPosition
        ? [
            Number(playerPosition[0].toFixed(2)),
            Number(playerPosition[1].toFixed(2)),
            Number(playerPosition[2].toFixed(2)),
          ]
        : null,
    });

    if (lastFacingLogRef.current !== debugMessage) {
      lastFacingLogRef.current = debugMessage;
      console.info('[npc-face] interaction target locked', JSON.parse(debugMessage));
    }
  }, [activeInteractionId, camera, instanceId, playerPosition]);

  // Hooks must be called unconditionally, before any early return.
  useFrame((_, delta) => {
    if (!groupRef.current || !character) return;

    const action = character.currentAction;
    const cameraTarget = new THREE.Vector3();
    camera.getWorldPosition(cameraTarget);
    const playerTarget = playerPosition
      ? new THREE.Vector3(playerPosition[0], character.position[1], playerPosition[2])
      : null;
    if (!wanderStateRef.current) {
      wanderStateRef.current = createWanderState(
        clampAmbientPosition(new THREE.Vector3(...character.position))
      );
    }
    const wanderProfile = getWanderProfile(
      getArchetype(character.archetypeId).movementProfileId
    );
    const activeConversationTarget =
      activeInteractionId === instanceId
        ? new THREE.Vector3(cameraTarget.x, character.position[1], cameraTarget.z)
        : playerTarget;
    const ambientActive =
      overlaysVisible &&
      activeInteractionId !== instanceId &&
      !character.isSpeaking &&
      !character.isListening;

    if (!ambientActive && wanderStateRef.current?.targetPosition) {
      wanderStateRef.current = {
        ...wanderStateRef.current,
        targetPosition: null,
      };
      currentPath.current = [];
      pathIndex.current = 0;
    }

    if (
      wanderStateRef.current?.targetPosition === null &&
      ambientActive &&
      character.currentAction !== 'idle' &&
      AMBIENT_IDLE_ACTIONS.has(character.currentAction)
    ) {
      doSetAction('idle');
    }

    if (!overlaysVisible && character.currentAction === 'walk_to_anchor') {
      if (wanderStateRef.current) {
        wanderStateRef.current = {
          ...wanderStateRef.current,
          targetPosition: null,
        };
      }
      currentPath.current = [];
      pathIndex.current = 0;
      doSetAction('idle');
    }

    if (ambientActive && wanderStateRef.current) {
      const currentPos = groupRef.current.position.clone();
      currentPos.y = character.position[1];

      const wanderStep = planWanderStep(
        wanderStateRef.current,
        currentPos,
        delta,
        wanderProfile
      );
      wanderStateRef.current = {
        ...wanderStep.state,
        anchorPosition: clampAmbientPosition(wanderStep.state.anchorPosition.clone()),
        targetPosition: wanderStep.state.targetPosition
          ? clampAmbientPosition(wanderStep.state.targetPosition.clone())
          : null,
      };

      if (wanderStateRef.current.targetPosition) {
        if (action !== 'walk_to_anchor') {
          currentPath.current = [];
          pathIndex.current = 0;
          doSetAction('walk_to_anchor');
        }

        const target = wanderStateRef.current.targetPosition;
        const targetDir = target.clone().sub(currentPos);
        targetDir.y = 0;
        if (targetDir.lengthSq() > 0.0001) {
          const desiredAngle = Math.atan2(targetDir.x, targetDir.z);
          const deltaAngle = normalizeAngleDelta(desiredAngle, groupRef.current.rotation.y);
          const turnStep = THREE.MathUtils.clamp(
            deltaAngle,
            -AMBIENT_TURN_STEP,
            AMBIENT_TURN_STEP
          );
          groupRef.current.rotation.y += turnStep;

          const alignedForWalk = Math.abs(deltaAngle) < 0.22;
          if (alignedForWalk) {
            const ambientResult = new NPCMovementController(
              instanceId,
              wanderProfile.speed
            ).step(
              currentPos,
              'walk_to_anchor',
              {
                type: 'anchor',
                position: [target.x, target.y, target.z],
              },
              delta
            );
            groupRef.current.position.copy(ambientResult.position);
            if (
              Math.abs(ambientResult.position.x - character.position[0]) > 0.001 ||
              Math.abs(ambientResult.position.z - character.position[2]) > 0.001
            ) {
              setCharacterPosition(instanceId, [
                ambientResult.position.x,
                character.position[1],
                ambientResult.position.z,
              ]);
            }
          }
        }
        return;
      }

      if (action === 'walk_to_anchor') {
        doSetAction('idle');
      }
    }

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

      const targetPos = activeConversationTarget ?? playerTarget;
      if (!targetPos) return;

      // Request a new path if we don't have one yet.
      if (currentPath.current.length === 0) {
        const snappedFrom = pathfinder.getClosestPoint(currentPos);
        const snappedTo = pathfinder.getClosestPoint(targetPos);
        const path = pathfinder.findPath(snappedFrom, snappedTo);
        if (path && path.length > 0) {
          currentPath.current = path;
          pathIndex.current = 0;
        } else {
          const result = movementController.current.step(
            currentPos,
            action,
            { type: 'anchor', position: [targetPos.x, targetPos.y, targetPos.z] },
            delta
          );
          groupRef.current.position.copy(result.position);
          if (
            Math.abs(result.position.x - character.position[0]) > 0.001 ||
            Math.abs(result.position.z - character.position[2]) > 0.001
          ) {
            setCharacterPosition(instanceId, [
              result.position.x,
              character.position[1],
              result.position.z,
            ]);
          }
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
      if (
        Math.abs(stepResult.position.x - character.position[0]) > 0.001 ||
        Math.abs(stepResult.position.z - character.position[2]) > 0.001
      ) {
        setCharacterPosition(instanceId, [
          stepResult.position.x,
          character.position[1],
          stepResult.position.z,
        ]);
      }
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
      groupRef.current.position.y = character.position[1];
    }

    // ── Face player during active conversation or explicit face-player actions ──
    if (
      character.currentAction === 'face_player' ||
      character.isSpeaking ||
      activeInteractionId === instanceId
    ) {
      const targetPosition = activeConversationTarget ?? playerTarget;
      if (!targetPosition) return;
      const target = new THREE.Vector3(
        targetPosition.x,
        groupRef.current.position.y,
        targetPosition.z
      );
      const dir = target.clone().sub(groupRef.current.position).normalize();
      if (dir.lengthSq() > 0.001) {
        const angle = Math.atan2(dir.x, dir.z);
        const deltaAngle = normalizeAngleDelta(angle, groupRef.current.rotation.y);
        const turnSpeed = activeInteractionId === instanceId ? 18 : 6.5;
        const minStep = activeInteractionId === instanceId ? 0.26 : 0.05;
        const maxStep = Math.max(minStep, turnSpeed * delta);
        const clampedStep = THREE.MathUtils.clamp(deltaAngle, -maxStep, maxStep);
        groupRef.current.rotation.y += clampedStep;
      }
    }
  });

  if (!character) return null;

  const archetype = getArchetype(character.archetypeId);
  const accentColor = archetype.accentColor ?? '#4a90d9';
  const isActiveConversation = activeInteractionId === instanceId;

  // Last NPC dialogue line for speaking subtitle
  const history = dialogueHistory[instanceId] ?? [];
  const lastNpcLine = [...history].reverse().find((t) => t.role === 'npc');
  const subtitleText = lastNpcLine
    ? lastNpcLine.text.slice(0, 80) + (lastNpcLine.text.length > 80 ? '…' : '')
    : null;

  const avatarUrlOverride = character.generatedAvatarUrl ?? character.generatedRiggedAvatarUrl ?? null;
  const avatarFallbackUrlOverride =
    character.generatedAvatarUrl && character.generatedRiggedAvatarUrl
      ? character.generatedRiggedAvatarUrl
      : null;

  // Role label: derive a human-readable role from the archetype's conversationProfileId
  const roleLabel =
    character.roleLabel ??
    archetype.roleLabel ??
    archetype.conversationProfileId;

  return (
    <group
      ref={groupRef}
      position={character.position}
      onClick={(event) => {
        event.stopPropagation();
        onInteract?.(instanceId);
      }}
    >
      {/* ── Avatar geometry + animation (GLTF or placeholder) ── */}
      <CharacterAvatar
        instanceId={instanceId}
        archetypeId={character.archetypeId}
        blendshapeWeights={character.blendshapeWeights}
        currentAction={character.currentAction}
        isSpeaking={character.isSpeaking}
        accentColor={accentColor}
        avatarUrlOverride={avatarUrlOverride}
        avatarFallbackUrlOverride={avatarFallbackUrlOverride}
        onRenderStatusChange={onRenderStatusChange}
      />

      {/* ── Invisible large click zone covering the whole character ── */}
      <mesh
        position={[0, 0.9, 0]}
        onClick={(event) => {
          event.stopPropagation();
          onInteract?.(instanceId);
        }}
      >
        <cylinderGeometry args={[0.85, 0.85, 2.2, 16]} />
        <meshStandardMaterial transparent opacity={0} />
      </mesh>

      {/* ── Speaking indicator ring ── */}
      {overlaysVisible && character.isSpeaking && (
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
      {overlaysVisible && character.isListening && (
        <mesh position={[0, 2.0, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.3, 0.02, 8, 32]} />
          <meshStandardMaterial
            color="#9b59b6"
            emissive="#9b59b6"
            emissiveIntensity={1.5}
          />
        </mesh>
      )}

      {/* ── Speaking subtitle — last NPC line ── */}
      {overlaysVisible && character.isSpeaking && subtitleText && (
        <Html position={[0, 2.8, 0]} center distanceFactor={5}>
          <div
            style={{ backgroundColor: 'rgba(0,0,0,0.75)', maxWidth: '200px' }}
            className="text-white text-xs px-2 py-1 rounded-lg pointer-events-none select-none text-center leading-snug"
          >
            {subtitleText}
          </div>
        </Html>
      )}

      {/* ── Name plate — always visible ── */}
      {overlaysVisible && (
        <Html position={[0, 2.6, 0]} center distanceFactor={5}>
          <div className="pointer-events-none select-none flex flex-col items-center gap-0.5">
            {/* Name pill */}
            <div
              style={{ backgroundColor: accentColor }}
              className="px-3 py-1 rounded-full shadow-lg"
            >
              <span className="text-white text-sm font-extrabold tracking-wide uppercase drop-shadow">
                {character.displayName ?? archetype.displayName}
              </span>
            </div>
            {/* Role label */}
            <div className="text-white/80 text-xs font-medium bg-black/50 px-2 py-0.5 rounded">
              {roleLabel}
            </div>
          </div>
        </Html>
      )}

      {/* ── Interaction beacon / status ── */}
      {overlaysVisible && !character.isSpeaking && !character.isListening && (
        <Html position={[0, 2.1, 0]} center distanceFactor={5}>
          {isActiveConversation ? (
            <div className="pointer-events-none select-none text-green-400 text-xs font-semibold bg-black/60 px-2 py-0.5 rounded-full whitespace-nowrap">
              ● In conversation
            </div>
          ) : (
            <div
              onClick={() => onInteract?.(instanceId)}
              className="animate-pulse cursor-pointer select-none text-white text-xs font-bold bg-black/60 hover:bg-black/80 px-3 py-1 rounded-full whitespace-nowrap border border-white/30 transition-colors"
            >
              ▶ Talk
            </div>
          )}
        </Html>
      )}
    </group>
  );
}
