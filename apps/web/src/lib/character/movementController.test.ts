import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
  createWanderState,
  getWanderProfile,
  NPCMovementController,
  planWanderStep,
} from './movementController';

describe('NPCMovementController', () => {
  it('faces the requested target without translating on face-only actions', () => {
    const controller = new NPCMovementController('npc_1');
    const result = controller.step(
      new THREE.Vector3(0, 0, 0),
      'face_player',
      { type: 'anchor', position: [1, 0, 0] },
      0.16
    );

    expect(result.position.toArray()).toEqual([0, 0, 0]);
    expect(result.facingAngle).toBeCloseTo(Math.PI / 2, 5);
  });

  it('advances toward the target for approach actions', () => {
    const controller = new NPCMovementController('npc_1', 2);
    const result = controller.step(
      new THREE.Vector3(0, 0, 0),
      'take_small_step_closer',
      { type: 'anchor', position: [2, 0, 0] },
      0.5
    );

    expect(result.position.x).toBeGreaterThan(0);
    expect(result.position.x).toBeLessThan(2);
    expect(result.facingAngle).toBeCloseTo(Math.PI / 2, 5);
  });

  it('plans a wander pause when the random choice says stop', () => {
    const state = createWanderState(new THREE.Vector3(0, 0, 0));
    const profile = getWanderProfile('movement_cautious');
    const result = planWanderStep(
      state,
      new THREE.Vector3(0, 0, 0),
      0.16,
      profile,
      () => 0.95
    );

    expect(result.targetPosition).toBeNull();
    expect(result.isPaused).toBe(true);
    expect(result.state.pauseRemainingSeconds).toBeGreaterThan(0);
  });

  it('plans a random wander target within the configured radius', () => {
    const randomValues = [0.1, 0.25, 0.6];
    let index = 0;
    const nextRandom = () => randomValues[index++] ?? 0.5;

    const state = createWanderState(new THREE.Vector3(0, 0, 0));
    const profile = getWanderProfile('movement_runtime');
    const result = planWanderStep(
      state,
      new THREE.Vector3(0, 0, 0),
      0.16,
      profile,
      nextRandom
    );

    expect(result.isPaused).toBe(false);
    expect(result.targetPosition).not.toBeNull();
    expect(result.targetPosition!.distanceTo(new THREE.Vector3(0, 0, 0))).toBeGreaterThanOrEqual(
      profile.minimumTravelDistance
    );
    expect(result.targetPosition!.distanceTo(new THREE.Vector3(0, 0, 0))).toBeLessThanOrEqual(
      profile.radius + 0.0001
    );
  });
});
