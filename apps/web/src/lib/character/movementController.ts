import * as THREE from 'three';
import type { ActionTag } from '@/lib/character/types';

// ─── Movement Target ──────────────────────────────────────────────────────────

export interface MovementTarget {
  /** 'anchor'  — walk to a fixed world position  */
  type: 'anchor' | 'follow' | 'hold';
  /** World-space destination for 'anchor' and 'follow' targets. */
  position?: [number, number, number];
  /** Instance-id of the entity to follow (resolved externally to a position). */
  targetId?: string;
}

// ─── Step result ──────────────────────────────────────────────────────────────

export interface MovementStepResult {
  /** Desired NPC position after this frame's movement. */
  position: THREE.Vector3;
  /**
   * Y-axis rotation the NPC should face, in radians.
   * null means "no change" — leave facing angle as-is.
   */
  facingAngle: number | null;
}

// ─── Action classification helpers ───────────────────────────────────────────

/** Actions that leave the NPC rooted on the spot. */
const HOLD_ACTIONS = new Set<ActionTag>([
  'idle',
  'hold_position',
  'listen_neutral',
  'look_around',
  'talk_calm',
  'talk_excited',
  'gesture_reassure',
  'gesture_point',
  'gesture_shrug',
  'look_at_object',
]);

/** Actions that rotate toward the target but don't translate. */
const FACE_ONLY_ACTIONS = new Set<ActionTag>([
  'face_player',
  'turn_to_target',
]);

/** Actions that move the NPC toward the target. */
const APPROACH_ACTIONS = new Set<ActionTag>([
  'walk_to_anchor',
  'take_small_step_closer',
]);

// ─── Reusable vectors ─────────────────────────────────────────────────────────
const _targetVec  = new THREE.Vector3();
const _dirVec     = new THREE.Vector3();
const _wanderVec  = new THREE.Vector3();

// ─── PathStepResult ───────────────────────────────────────────────────────────

export interface PathStepResult {
  /** New world-space position after this frame's movement along the path. */
  position: THREE.Vector3;
  /** Index of the waypoint the NPC is currently moving toward. */
  pathIndex: number;
  /** True when the NPC has reached the final waypoint. */
  arrived: boolean;
}

export interface WanderProfile {
  speed: number;
  radius: number;
  moveProbability: number;
  pauseDurationRange: readonly [number, number];
  minimumTravelDistance: number;
}

export interface WanderState {
  anchorPosition: THREE.Vector3;
  targetPosition: THREE.Vector3 | null;
  pauseRemainingSeconds: number;
}

export interface WanderStepResult {
  state: WanderState;
  targetPosition: THREE.Vector3 | null;
  isPaused: boolean;
}

const DEFAULT_WANDER_PROFILE: WanderProfile = {
  speed: 0.28,
  radius: 0.95,
  moveProbability: 0.5,
  pauseDurationRange: [1.9, 4.6],
  minimumTravelDistance: 0.25,
};

const MOVEMENT_PROFILE_WANDER_SETTINGS: Record<string, WanderProfile> = {
  movement_cautious: {
    speed: 0.22,
    radius: 0.7,
    moveProbability: 0.45,
    pauseDurationRange: [2.4, 5.2],
    minimumTravelDistance: 0.2,
  },
  movement_slow_deliberate: {
    speed: 0.18,
    radius: 0.6,
    moveProbability: 0.42,
    pauseDurationRange: [3.0, 6.0],
    minimumTravelDistance: 0.18,
  },
  movement_runtime: DEFAULT_WANDER_PROFILE,
};

function randomInRange(
  [min, max]: readonly [number, number],
  random: () => number
): number {
  return min + (max - min) * random();
}

export function getWanderProfile(movementProfileId: string): WanderProfile {
  return MOVEMENT_PROFILE_WANDER_SETTINGS[movementProfileId] ?? DEFAULT_WANDER_PROFILE;
}

export function createWanderState(anchorPosition: THREE.Vector3): WanderState {
  return {
    anchorPosition: anchorPosition.clone(),
    targetPosition: null,
    pauseRemainingSeconds: 0,
  };
}

export function planWanderStep(
  currentState: WanderState,
  currentPosition: THREE.Vector3,
  deltaTime: number,
  profile: WanderProfile,
  random: () => number = Math.random
): WanderStepResult {
  const state: WanderState = {
    anchorPosition: currentState.anchorPosition.clone(),
    targetPosition: currentState.targetPosition?.clone() ?? null,
    pauseRemainingSeconds: Math.max(0, currentState.pauseRemainingSeconds - deltaTime),
  };

  if (state.targetPosition) {
    const distanceToTarget = currentPosition.distanceTo(state.targetPosition);
    if (distanceToTarget <= Math.max(0.2, profile.minimumTravelDistance * 0.5)) {
      state.targetPosition = null;
      state.pauseRemainingSeconds = randomInRange(profile.pauseDurationRange, random);
      return { state, targetPosition: null, isPaused: true };
    }

    return { state, targetPosition: state.targetPosition.clone(), isPaused: false };
  }

  if (state.pauseRemainingSeconds > 0) {
    return { state, targetPosition: null, isPaused: true };
  }

  if (random() >= profile.moveProbability) {
    state.pauseRemainingSeconds = randomInRange(profile.pauseDurationRange, random);
    return { state, targetPosition: null, isPaused: true };
  }

  for (let attempt = 0; attempt < 6; attempt += 1) {
    const angle = random() * Math.PI * 2;
    const radius =
      profile.minimumTravelDistance +
      random() * (profile.radius - profile.minimumTravelDistance);
    _wanderVec.set(
      state.anchorPosition.x + Math.cos(angle) * radius,
      currentPosition.y,
      state.anchorPosition.z + Math.sin(angle) * radius
    );

    if (_wanderVec.distanceTo(currentPosition) >= profile.minimumTravelDistance) {
      state.targetPosition = _wanderVec.clone();
      return { state, targetPosition: state.targetPosition.clone(), isPaused: false };
    }
  }

  state.pauseRemainingSeconds = randomInRange(profile.pauseDurationRange, random);
  return { state, targetPosition: null, isPaused: true };
}

// ─── NPCMovementController ────────────────────────────────────────────────────
/**
 * Pure, framework-agnostic movement logic for a single NPC.
 *
 * NPCs use direct kinematic position updates (no Rapier rigid body).
 * The caller is responsible for:
 *   1. Resolving `MovementTarget.position` from the current world state.
 *   2. Applying the returned `position` to the NPC's scene object.
 *   3. Applying the returned `facingAngle` (if non-null) as a Y rotation.
 *
 * The controller is stateless between calls — all context is passed in.
 */
export class NPCMovementController {
  constructor(
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    private readonly instanceId: string,
    private readonly speed: number = 1.8
  ) {}

  /**
   * Compute one simulation step for this NPC.
   *
   * @param currentPosition  Current world-space position of the NPC.
   * @param intent           Action tag emitted by the Actor LLM.
   * @param target           Optional destination / entity to orient toward.
   * @param deltaTime        Frame delta in seconds.
   * @returns                Desired position and facing angle for this frame.
   */
  step(
    currentPosition: THREE.Vector3,
    intent: ActionTag,
    target: MovementTarget | null,
    deltaTime: number
  ): MovementStepResult {
    // ── Stationary actions ───────────────────────────────────────────────────
    if (HOLD_ACTIONS.has(intent)) {
      return {
        position: currentPosition.clone(),
        facingAngle: null,
      };
    }

    // ── Face-only actions (rotate, no translation) ───────────────────────────
    if (FACE_ONLY_ACTIONS.has(intent)) {
      const facing = this._facingToward(currentPosition, target);
      return {
        position: currentPosition.clone(),
        facingAngle: facing,
      };
    }

    // ── Move away from target ────────────────────────────────────────────────
    if (intent === 'small_step_back') {
      if (!target?.position) {
        return { position: currentPosition.clone(), facingAngle: null };
      }

      _targetVec.set(...target.position);
      _dirVec.subVectors(currentPosition, _targetVec); // away from target
      if (_dirVec.lengthSq() < 0.0001) {
        // Degenerate: NPC is exactly at target — step back along -Z
        _dirVec.set(0, 0, -1);
      }
      _dirVec.y = 0;
      _dirVec.normalize();

      const stepDist = this.speed * deltaTime * 0.5;
      const newPos = currentPosition.clone().addScaledVector(_dirVec, stepDist);

      // Keep facing toward the target even while backing away
      const facing = this._facingToward(currentPosition, target);
      return { position: newPos, facingAngle: facing };
    }

    // ── Approach actions (walk_to_anchor, take_small_step_closer) ─────────────
    if (APPROACH_ACTIONS.has(intent)) {
      if (!target?.position) {
        return { position: currentPosition.clone(), facingAngle: null };
      }

      _targetVec.set(...target.position);
      _dirVec.subVectors(_targetVec, currentPosition);
      _dirVec.y = 0; // project onto XZ plane

      const dist = _dirVec.length();

      // Arrival threshold — stop when close enough
      const arrivalThreshold = intent === 'take_small_step_closer' ? 0.6 : 0.15;
      if (dist <= arrivalThreshold) {
        const facing = this._facingToward(currentPosition, target);
        return { position: currentPosition.clone(), facingAngle: facing };
      }

      _dirVec.normalize();
      const stepDist = Math.min(this.speed * deltaTime, dist - arrivalThreshold);
      const newPos = currentPosition.clone().addScaledVector(_dirVec, stepDist);

      const facing = Math.atan2(_dirVec.x, _dirVec.z);
      return { position: newPos, facingAngle: facing };
    }

    // ── Fallback: unknown / future action tags — hold in place ────────────────
    return { position: currentPosition.clone(), facingAngle: null };
  }

  /**
   * Move the NPC one step along a pre-computed navmesh path.
   *
   * The NPC moves toward `path[pathIndex]` at `this.speed`. When within the
   * waypoint-arrival threshold (0.3 m), the method advances to the next
   * waypoint. When the final waypoint is reached, `arrived` is set true.
   *
   * @param currentPosition  Current world-space NPC position.
   * @param path             Waypoints from Pathfinder.findPath().
   * @param deltaTime        Frame delta in seconds.
   * @param pathIndex        The waypoint index currently being targeted.
   * @returns                New position, updated pathIndex, and arrival flag.
   */
  stepAlongPath(
    currentPosition: THREE.Vector3,
    path: THREE.Vector3[],
    deltaTime: number,
    pathIndex = 0
  ): PathStepResult {
    const WAYPOINT_ARRIVAL_THRESHOLD = 0.3;

    if (path.length === 0) {
      return { position: currentPosition.clone(), pathIndex: 0, arrived: true };
    }

    let currentIndex = Math.max(0, Math.min(pathIndex, path.length - 1));

    // Advance past waypoints that are already close enough.
    while (
      currentIndex < path.length - 1 &&
      currentPosition.distanceTo(path[currentIndex]) <= WAYPOINT_ARRIVAL_THRESHOLD
    ) {
      currentIndex++;
    }

    const target = path[currentIndex];
    _dirVec.subVectors(target, currentPosition);
    _dirVec.y = 0;
    const dist = _dirVec.length();

    if (dist <= WAYPOINT_ARRIVAL_THRESHOLD) {
      const isLast = currentIndex >= path.length - 1;
      return {
        position: isLast ? target.clone() : currentPosition.clone(),
        pathIndex: currentIndex,
        arrived: isLast,
      };
    }

    _dirVec.normalize();
    const stepDist = Math.min(this.speed * deltaTime, dist - WAYPOINT_ARRIVAL_THRESHOLD);
    const newPos = currentPosition.clone().addScaledVector(_dirVec, stepDist);

    return { position: newPos, pathIndex: currentIndex, arrived: false };
  }

  // ── Private helpers ─────────────────────────────────────────────────────────

  private _facingToward(
    from: THREE.Vector3,
    target: MovementTarget | null
  ): number | null {
    if (!target?.position) return null;

    _targetVec.set(...target.position);
    _dirVec.subVectors(_targetVec, from);
    _dirVec.y = 0;

    if (_dirVec.lengthSq() < 0.0001) return null;
    return Math.atan2(_dirVec.x, _dirVec.z);
  }
}
