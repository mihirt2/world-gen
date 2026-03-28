'use client';

import { Physics, RigidBody, CuboidCollider } from '@react-three/rapier';

// ─── PhysicsWorld ─────────────────────────────────────────────────────────────
// Wraps children in a Rapier physics context with standard gravity.
// Set debug={true} to overlay Rapier collider wireframes during development.

interface PhysicsWorldProps {
  children: React.ReactNode;
  debug?: boolean;
}

export function PhysicsWorld({ children, debug = false }: PhysicsWorldProps) {
  return (
    <Physics gravity={[0, -9.81, 0]} debug={debug}>
      {children}
    </Physics>
  );
}

// ─── StaticColliders ──────────────────────────────────────────────────────────
// Invisible fixed-body colliders that define the play area geometry:
//   • Ground slab — matches the visual ground plane in page.tsx
//   • Four perimeter walls — keep player and NPCs inside the scene bounds
//
// These are intentionally separate from the visual meshes so the ground and
// wall appearance can be adjusted independently of the physics geometry.

export function StaticColliders() {
  return (
    <>
      {/* Ground slab — 100 × 0.2 × 100, sits just below Y=0 */}
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[50, 0.1, 50]} position={[0, -0.1, 0]} />
      </RigidBody>

      {/* North wall  (+Z side) */}
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[15, 3, 0.2]} position={[0, 3, 15]} />
      </RigidBody>

      {/* South wall  (-Z side) */}
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[15, 3, 0.2]} position={[0, 3, -15]} />
      </RigidBody>

      {/* East wall   (+X side) */}
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[0.2, 3, 15]} position={[15, 3, 0]} />
      </RigidBody>

      {/* West wall   (-X side) */}
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[0.2, 3, 15]} position={[-15, 3, 0]} />
      </RigidBody>
    </>
  );
}
