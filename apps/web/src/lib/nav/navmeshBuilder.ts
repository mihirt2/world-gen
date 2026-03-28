// ─── Navmesh Builder ──────────────────────────────────────────────────────────
// Pure logic module — no React, no 'use client'.
// Builds a NavMesh from BufferGeometry arrays using recast-navigation-js.

import * as THREE from 'three';
import { init } from '@recast-navigation/core';
import type { NavMesh } from '@recast-navigation/core';
import { threeToSoloNavMesh } from '@recast-navigation/three';

// ─── NavmeshConfig ────────────────────────────────────────────────────────────

export interface NavmeshConfig {
  /** Voxel cell size in world units (XZ plane). */
  cellSize: number;
  /** Voxel cell height in world units (Y axis). */
  cellHeight: number;
  /** Minimum agent height clearance (world units). */
  agentHeight: number;
  /** Agent collision radius (world units). */
  agentRadius: number;
  /** Maximum step height an agent can climb. */
  agentMaxClimb: number;
  /** Maximum slope angle (degrees) that is considered walkable. */
  agentMaxSlope: number;
}

export const DEFAULT_NAV_CONFIG: NavmeshConfig = {
  cellSize: 0.3,
  cellHeight: 0.2,
  agentHeight: 1.8,
  agentRadius: 0.4,
  agentMaxClimb: 0.4,
  agentMaxSlope: 45,
};

// ─── WASM init guard ──────────────────────────────────────────────────────────

let _initPromise: Promise<void> | null = null;

async function ensureInit(): Promise<void> {
  if (!_initPromise) {
    _initPromise = init();
  }
  return _initPromise;
}

// ─── buildNavmeshFromGeometry ─────────────────────────────────────────────────

/**
 * Merges all input BufferGeometries into a single THREE.Mesh, then runs the
 * recast-navigation solo navmesh generator over it.
 *
 * @param geometries  One or more BufferGeometries representing walkable surfaces.
 * @param config      Optional navmesh config; defaults to DEFAULT_NAV_CONFIG.
 * @returns           A NavMesh instance, or null if generation fails.
 */
export async function buildNavmeshFromGeometry(
  geometries: THREE.BufferGeometry[],
  config: NavmeshConfig = DEFAULT_NAV_CONFIG
): Promise<NavMesh | null> {
  if (geometries.length === 0) return null;

  try {
    await ensureInit();

    // Merge all geometries into one mesh so threeToSoloNavMesh gets a single object.
    const mergedGeo = mergeGeometries(geometries);
    const mesh = new THREE.Mesh(mergedGeo, new THREE.MeshBasicMaterial());

    // Map our config to the recast generator config fields.
    const genConfig = {
      cs: config.cellSize,
      ch: config.cellHeight,
      walkableHeight: Math.ceil(config.agentHeight / config.cellHeight),
      walkableRadius: Math.ceil(config.agentRadius / config.cellSize),
      walkableClimb: Math.floor(config.agentMaxClimb / config.cellHeight),
      walkableSlopeAngle: config.agentMaxSlope,
    };

    const result = threeToSoloNavMesh([mesh], genConfig);

    // Dispose the temporary geometry.
    mergedGeo.dispose();

    if (!result.success || !result.navMesh) {
      console.warn('[NavmeshBuilder] Solo navmesh generation failed:', result);
      return null;
    }

    return result.navMesh;
  } catch (err) {
    console.error('[NavmeshBuilder] Error building navmesh:', err);
    return null;
  }
}

// ─── buildGroundNavmesh ───────────────────────────────────────────────────────

/**
 * Convenience function: builds a flat ground-plane navmesh.
 * Used as a fallback when no world module geometry is loaded yet.
 *
 * @param worldSize  Side length of the square ground plane (default 28).
 * @returns          A NavMesh covering the flat plane, or null on failure.
 */
export async function buildGroundNavmesh(worldSize = 28): Promise<NavMesh | null> {
  // PlaneGeometry lies on XZ by default in Three.js (rotation already applied).
  // We need it horizontal — rotate to lie flat.
  const plane = new THREE.PlaneGeometry(worldSize, worldSize, 1, 1);
  // PlaneGeometry faces +Y by default in R3F convention when rotated -PI/2 on X,
  // but the raw geometry faces +Z. Rotate so it lies flat on Y=0.
  plane.rotateX(-Math.PI / 2);
  plane.translate(0, 0, 0);

  return buildNavmeshFromGeometry([plane]);
}

// ─── Internal helper ──────────────────────────────────────────────────────────

/**
 * Manually merges multiple BufferGeometries into one by concatenating their
 * position and index buffers. Handles both indexed and non-indexed geometries.
 */
function mergeGeometries(geometries: THREE.BufferGeometry[]): THREE.BufferGeometry {
  // Collect all positions and indices.
  const allPositions: number[] = [];
  const allIndices: number[] = [];

  for (const geo of geometries) {
    // Ensure position attribute exists.
    const posAttr = geo.getAttribute('position');
    if (!posAttr) continue;

    const baseVertex = allPositions.length / 3;
    const positions = posAttr.array as Float32Array;

    for (let i = 0; i < positions.length; i++) {
      allPositions.push(positions[i]);
    }

    if (geo.index) {
      const idx = geo.index.array;
      for (let i = 0; i < idx.length; i++) {
        allIndices.push(idx[i] + baseVertex);
      }
    } else {
      // Non-indexed: generate sequential indices.
      const vertexCount = positions.length / 3;
      for (let i = 0; i < vertexCount; i++) {
        allIndices.push(i + baseVertex);
      }
    }
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(new Float32Array(allPositions), 3)
  );
  merged.setIndex(allIndices);
  return merged;
}
