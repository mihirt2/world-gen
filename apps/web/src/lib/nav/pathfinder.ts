// ─── Pathfinder ───────────────────────────────────────────────────────────────
// Pure logic module — no React, no 'use client'.
// Wraps NavMeshQuery to expose a clean path-finding API over THREE.Vector3.

import * as THREE from 'three';
import { NavMeshQuery } from '@recast-navigation/core';
import type { NavMesh } from '@recast-navigation/core';

// ─── Pathfinder class ─────────────────────────────────────────────────────────

export class Pathfinder {
  private readonly query: NavMeshQuery;

  constructor(navmesh: NavMesh) {
    this.query = new NavMeshQuery(navmesh);
  }

  /**
   * Compute a straight path of waypoints from `from` to `to` on the navmesh.
   *
   * Uses NavMeshQuery.computePath which internally finds the polygon corridor
   * then performs string-pulling to produce straight-line waypoints.
   *
   * @returns Array of world-space Vector3 waypoints (including the destination),
   *          or null if no path exists or if the navmesh query fails.
   */
  findPath(from: THREE.Vector3, to: THREE.Vector3): THREE.Vector3[] | null {
    const result = this.query.computePath(
      { x: from.x, y: from.y, z: from.z },
      { x: to.x, y: to.y, z: to.z }
    );

    if (!result.success || result.path.length === 0) return null;

    return result.path.map((p) => new THREE.Vector3(p.x, p.y, p.z));
  }

  /**
   * Snap an arbitrary world-space point to the nearest position on the navmesh.
   * Returns the original point unchanged if the navmesh has no nearby polygon.
   */
  getClosestPoint(point: THREE.Vector3): THREE.Vector3 {
    const result = this.query.findClosestPoint({ x: point.x, y: point.y, z: point.z });

    if (!result.success) return point.clone();

    return new THREE.Vector3(result.point.x, result.point.y, result.point.z);
  }

  /**
   * Release underlying NavMeshQuery resources.
   */
  dispose(): void {
    this.query.destroy();
  }
}

// ─── Factory ──────────────────────────────────────────────────────────────────

export function createPathfinder(navmesh: NavMesh): Pathfinder {
  return new Pathfinder(navmesh);
}
