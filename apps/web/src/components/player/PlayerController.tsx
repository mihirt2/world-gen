'use client';

import { useRef, useEffect, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import { RigidBody, CapsuleCollider } from '@react-three/rapier';
import type { RapierRigidBody } from '@react-three/rapier';
import * as THREE from 'three';
import { useCharacterStore } from '@/lib/character/store';

// ─── Constants ────────────────────────────────────────────────────────────────
const EYE_HEIGHT = 1.35; // metres above rigid-body origin

// ─── Key tracking (module-level so listeners don't close over stale refs) ─────
const heldKeys = new Set<string>();

function onKeyDown(e: KeyboardEvent) { heldKeys.add(e.code); }
function onKeyUp(e: KeyboardEvent)   { heldKeys.delete(e.code); }

// ─── Pointer-lock look state ──────────────────────────────────────────────────
const lookState = { yaw: 0, pitch: 0 };

function onMouseMove(e: MouseEvent) {
  if (!document.pointerLockElement) return;
  lookState.yaw   -= e.movementX * 0.002;
  lookState.pitch -= e.movementY * 0.002;
  // Clamp pitch so the player can't flip upside-down
  lookState.pitch = Math.max(-Math.PI / 2.2, Math.min(Math.PI / 2.2, lookState.pitch));
}

// ─── Props ────────────────────────────────────────────────────────────────────
interface PlayerControllerProps {
  /** Spawn position for the rigid body. Defaults to [0, 1, 4]. */
  spawnPosition?: [number, number, number];
  /** Walk speed in metres per second. Defaults to 4. */
  speed?: number;
  /**
   * When false (default) the controller is completely inert — no listeners are
   * registered and nothing is rendered.  Set to true to activate first-person
   * mode and disable OrbitControls.
   */
  enabled?: boolean;
}

// ─── Reusable vectors (avoid per-frame allocations) ──────────────────────────
const _move  = new THREE.Vector3();
const _front = new THREE.Vector3();
const _right = new THREE.Vector3();
const _up    = new THREE.Vector3(0, 1, 0);

// ─── PlayerController ─────────────────────────────────────────────────────────
export function PlayerController({
  spawnPosition = [0, 0.5, 4],
  speed = 4,
  enabled = false,
}: PlayerControllerProps) {
  const rigidBodyRef = useRef<RapierRigidBody>(null);
  const { camera, gl } = useThree();
  const [isLocked, setIsLocked] = useState<boolean>(false);
  const setPlayerPosition = useCharacterStore((s) => s.setPlayerPosition);

  useEffect(() => {
    setPlayerPosition(spawnPosition);
    return undefined;
  }, [setPlayerPosition, spawnPosition]);

  // Track pointer lock state
  useEffect(() => {
    if (!enabled) return;

    const handleLockChange = () => {
      setIsLocked(document.pointerLockElement === gl.domElement);
    };

    document.addEventListener('pointerlockchange', handleLockChange);
    return () => document.removeEventListener('pointerlockchange', handleLockChange);
  }, [enabled, gl.domElement]);

  // Register/deregister global input listeners only when enabled
  useEffect(() => {
    if (!enabled) return;

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup',   onKeyUp);
    window.addEventListener('mousemove', onMouseMove);

    const canvas = gl.domElement;
  const requestImmersiveMode = () => {
    if (document.pointerLockElement !== canvas) {
      canvas.requestPointerLock();
    }
  };

    const onFullscreenHotkey = (event: KeyboardEvent) => {
      if (event.code !== 'KeyF') return;
      event.preventDefault();
      requestImmersiveMode();
    };

    window.addEventListener('keydown', onFullscreenHotkey);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup',   onKeyUp);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('keydown', onFullscreenHotkey);
      heldKeys.clear();
      if (document.pointerLockElement === canvas) {
        document.exitPointerLock();
      }
    };
  }, [enabled, gl.domElement]);

  useFrame(() => {
    if (!enabled || !rigidBodyRef.current) return;

    // ── Apply look rotation to camera ────────────────────────────────────────
    camera.rotation.order = 'YXZ';
    camera.rotation.y = lookState.yaw;
    camera.rotation.x = lookState.pitch;

    // ── Compute movement direction in camera-relative space ──────────────────
    // Forward/back from W/S / ArrowUp/Down
    const fwd =
      (heldKeys.has('KeyW') || heldKeys.has('ArrowUp')    ? 1 : 0) -
      (heldKeys.has('KeyS') || heldKeys.has('ArrowDown')  ? 1 : 0);

    // Strafe from A/D / ArrowLeft/Right
    const strafe =
      (heldKeys.has('KeyD') || heldKeys.has('ArrowRight') ? 1 : 0) -
      (heldKeys.has('KeyA') || heldKeys.has('ArrowLeft')  ? 1 : 0);

    if (fwd !== 0 || strafe !== 0) {
      // Horizontal forward direction (ignore camera pitch for movement)
      _front.set(
        -Math.sin(lookState.yaw),
        0,
        -Math.cos(lookState.yaw)
      ).normalize();

      _right.crossVectors(_front, _up).normalize();

      _move
        .set(0, 0, 0)
        .addScaledVector(_front, fwd)
        .addScaledVector(_right, strafe)
        .normalize()
        .multiplyScalar(speed);
    } else {
      _move.set(0, 0, 0);
    }

    // Preserve existing Y velocity so gravity from Rapier is not overridden
    const currentVel = rigidBodyRef.current.linvel();
    rigidBodyRef.current.setLinvel(
      { x: _move.x, y: currentVel.y, z: _move.z },
      true
    );

    // ── Sync camera position to rigid body (eye height offset) ───────────────
    const pos = rigidBodyRef.current.translation();
    camera.position.set(pos.x, pos.y + EYE_HEIGHT, pos.z);
    setPlayerPosition([pos.x, pos.y, pos.z]);
  });

  // When disabled render nothing at all
  if (!enabled) return null;

  return (
    <>
      {!isLocked && (
        <Html center>
          <div
            style={{
              color: 'white',
              background: 'rgba(0,0,0,0.7)',
              padding: '8px 16px',
              borderRadius: 8,
              pointerEvents: 'none',
              whiteSpace: 'nowrap',
              fontSize: 14,
            }}
          >
            Press F for first-person mode
          </div>
        </Html>
      )}
      <RigidBody
        ref={rigidBodyRef}
        type="dynamic"
        position={spawnPosition}
        lockRotations
        mass={1}
        colliders={false}
        linearDamping={8}
      >
        <CapsuleCollider args={[0.8, 0.4]} />
      </RigidBody>
    </>
  );
}

// ─── usePlayerPosition ────────────────────────────────────────────────────────
// Returns the live translation of the player rigid body.
// Returns null when PlayerController is disabled or the body is not yet mounted.
export function usePlayerPosition(
  rigidBodyRef: React.RefObject<RapierRigidBody | null>
): THREE.Vector3 | null {
  if (!rigidBodyRef.current) return null;
  const t = rigidBodyRef.current.translation();
  return new THREE.Vector3(t.x, t.y, t.z);
}
