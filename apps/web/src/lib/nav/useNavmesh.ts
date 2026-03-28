// ─── useNavmesh ───────────────────────────────────────────────────────────────
// React hook — no 'use client' required (works in both server/client contexts,
// but useEffect and useRef are client-only and will naturally be ignored SSR).

import { useEffect, useRef, useState } from 'react';
import { buildGroundNavmesh } from './navmeshBuilder';
import { createPathfinder, Pathfinder } from './pathfinder';

// ─── Hook result ──────────────────────────────────────────────────────────────

export interface UseNavmeshResult {
  /** The Pathfinder instance once the navmesh is built, or null if not ready. */
  pathfinder: Pathfinder | null;
  /** True once the navmesh has been successfully built and Pathfinder is ready. */
  ready: boolean;
}

// ─── useNavmesh ───────────────────────────────────────────────────────────────

/**
 * Builds a ground-plane navmesh once on mount (when `enabled` is true) and
 * exposes a stable `Pathfinder` reference for the component tree.
 *
 * @param enabled  When false the hook returns null/false immediately.
 */
export function useNavmesh(enabled: boolean): UseNavmeshResult {
  // Store the Pathfinder in a ref so it survives re-renders without triggering
  // additional effects — callers need only the `ready` boolean to know when it
  // is safe to read `pathfinder`.
  const pathfinderRef = useRef<Pathfinder | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!enabled) return;

    let cancelled = false;

    buildGroundNavmesh()
      .then((navmesh) => {
        if (cancelled || !navmesh) return;
        pathfinderRef.current = createPathfinder(navmesh);
        setReady(true);
      })
      .catch((err) => {
        if (!cancelled) {
          console.error('[useNavmesh] Failed to build navmesh:', err);
        }
      });

    return () => {
      cancelled = true;
      if (pathfinderRef.current) {
        pathfinderRef.current.dispose();
        pathfinderRef.current = null;
      }
      setReady(false);
    };
  }, [enabled]);

  return { pathfinder: ready ? pathfinderRef.current : null, ready };
}
