'use client';

// ─── NavmeshDebug ─────────────────────────────────────────────────────────────
// Dev-only R3F component that renders the navmesh as a semi-transparent overlay.
// Wrap usage in process.env.NODE_ENV === 'development' at the call site if
// you want to strip it from production bundles entirely.

import { useMemo } from 'react';
import * as THREE from 'three';
import { NavMeshHelper } from '@recast-navigation/three';
import type { Pathfinder } from '@/lib/nav/pathfinder';

interface NavmeshDebugProps {
  pathfinder: Pathfinder | null;
  visible: boolean;
}

// Expose the NavMesh from the Pathfinder via the internal query reference.
// NavMeshHelper needs a NavMesh, which we obtain from the NavMeshQuery's raw
// dtNavMesh via the public query accessor the library provides.
function getNavMeshFromPathfinder(pathfinder: Pathfinder | null) {
  if (!pathfinder) return null;

  // The Pathfinder class stores its NavMeshQuery in a private field.
  // We access the raw navmesh through a known-safe cast.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const query = (pathfinder as any).query;
  if (!query) return null;

  // NavMeshQuery exposes its underlying NavMesh through the raw module.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const raw: any = query.raw;
  if (!raw) return null;

  // getAttachedNavMesh() is the Detour API for retrieving the bound NavMesh.
  if (typeof raw.getAttachedNavMesh === 'function') {
    const { NavMesh } = require('@recast-navigation/core') as typeof import('@recast-navigation/core');
    const rawNavMesh = raw.getAttachedNavMesh();
    if (rawNavMesh) return new NavMesh(rawNavMesh);
  }

  return null;
}

export function NavmeshDebug({ pathfinder, visible }: NavmeshDebugProps) {
  // Only render anything in development; strip in production.
  if (process.env.NODE_ENV !== 'development') return null;
  if (!visible || !pathfinder) return null;

  return <NavmeshDebugInner pathfinder={pathfinder} />;
}

// Inner component so hooks only run when visible is true and pathfinder exists.
function NavmeshDebugInner({ pathfinder }: { pathfinder: Pathfinder }) {
  const helper = useMemo(() => {
    const navMesh = getNavMeshFromPathfinder(pathfinder);
    if (!navMesh) return null;

    const material = new THREE.MeshBasicMaterial({
      color: 0x00cc55,
      transparent: true,
      opacity: 0.35,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    const h = new NavMeshHelper(navMesh, { navMeshMaterial: material });
    h.update();
    return h;
  }, [pathfinder]);

  if (!helper) return null;

  return <primitive object={helper} />;
}
