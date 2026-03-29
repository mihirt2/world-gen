// ─── GLTF Character Loader ────────────────────────────────────────────────────
// Maps avatarAssetId strings to GLTF URLs and provides a hook for loading them.
// Returns null for unregistered IDs so NPCCharacter can fall back to placeholder
// geometry without throwing.

import { useGLTF } from '@react-three/drei';
import { useEffect, useState } from 'react';
import * as THREE from 'three';

// ─── Avatar Asset Registry ────────────────────────────────────────────────────
// Keys are avatarAssetId values from CharacterArchetype.
// Values are public-folder paths. Drop the GLB files into apps/web/public/avatars/.
export const AVATAR_ASSET_REGISTRY: Record<string, string> = {
  // Local dev default: keep empty until GLBs are added under apps/web/public/avatars/.
  // avatar_wizard_young_f: '/avatars/wizard_young_f.glb',
  // avatar_scholar_old_m: '/avatars/scholar_old_m.glb',
};

// When null, NPCCharacter / CharacterAvatar falls back to placeholder geometry.
export const FALLBACK_AVATAR_URL = null;

const avatarAvailabilityCache = new Map<string, boolean>();
const avatarAvailabilityRequests = new Map<string, Promise<boolean>>();

function isRemoteAvatarUrl(url: string): boolean {
  return /^https?:\/\//i.test(url);
}

async function checkAvatarUrl(url: string): Promise<boolean> {
  if (isRemoteAvatarUrl(url)) {
    console.info('[avatar-check] skipping HEAD for remote url; deferring to GLTF loader', {
      url,
    });
    avatarAvailabilityCache.set(url, true);
    return true;
  }

  const cached = avatarAvailabilityCache.get(url);
  if (cached !== undefined) {
    console.info('[avatar-check] cache hit', { url, available: cached });
    return cached;
  }

  const pending = avatarAvailabilityRequests.get(url);
  if (pending) {
    return pending;
  }

  console.info('[avatar-check] checking', { url });

  const request = fetch(url, { method: 'HEAD' })
    .then((response) => {
      console.info('[avatar-check] response', {
        url,
        status: response.status,
        ok: response.ok,
      });
      return response.ok;
    })
    .catch((error) => {
      console.error('[avatar-check] request failed', {
        url,
        error: error instanceof Error ? error.message : String(error),
      });
      return false;
    })
    .then((isAvailable) => {
      avatarAvailabilityCache.set(url, isAvailable);
      avatarAvailabilityRequests.delete(url);
      console.info('[avatar-check] resolved', { url, available: isAvailable });
      return isAvailable;
    });

  avatarAvailabilityRequests.set(url, request);
  return request;
}

// ─── Preload all registered assets ───────────────────────────────────────────
// Called at module evaluation time so R3F/Drei can start fetching in the
// background before the component mounts.
// Avatar assets are optional in this repo snapshot. Avoid eager preloading so
// missing local files can degrade to the placeholder avatar at runtime.

// ─── Return type ─────────────────────────────────────────────────────────────
export interface CharacterGLTFResult {
  scene: THREE.Group;
  animations: THREE.AnimationClip[];
  morphTargetDictionary: Record<string, number> | undefined;
  skinnedMesh: THREE.SkinnedMesh | null;
}

export function resolveAvatarSource(
  avatarAssetId: string,
  overrideUrl?: string | null
): string | null {
  const normalizedOverride = overrideUrl?.trim();
  if (normalizedOverride) {
    return normalizedOverride;
  }

  return AVATAR_ASSET_REGISTRY[avatarAssetId] ?? null;
}

export function useAvatarAssetAvailability(
  avatarAssetId: string,
  overrideUrl?: string | null
): { url: string | null; isAvailable: boolean; isChecking: boolean } {
  const url = resolveAvatarSource(avatarAssetId, overrideUrl);
  const [isAvailable, setIsAvailable] = useState(() =>
    url
      ? isRemoteAvatarUrl(url)
        ? true
        : (avatarAvailabilityCache.get(url) ?? false)
      : false
  );
  const [isChecking, setIsChecking] = useState(() =>
    url ? (isRemoteAvatarUrl(url) ? false : avatarAvailabilityCache.get(url) === undefined) : false
  );

  useEffect(() => {
    let cancelled = false;

    if (!url) {
      setIsAvailable(false);
      setIsChecking(false);
      return;
    }

    const cached = avatarAvailabilityCache.get(url);
    if (cached !== undefined) {
      setIsAvailable(cached);
      setIsChecking(false);
      return;
    }

    if (isRemoteAvatarUrl(url)) {
      setIsAvailable(true);
      setIsChecking(false);
      avatarAvailabilityCache.set(url, true);
      console.info('[avatar-check] remote url assumed loadable until GLTF loader says otherwise', {
        url,
      });
      return;
    }

    setIsAvailable(false);
    setIsChecking(true);

    checkAvatarUrl(url).then((available) => {
      if (cancelled) return;
      setIsAvailable(available);
      setIsChecking(false);
    });

    return () => {
      cancelled = true;
    };
  }, [url]);

  return { url, isAvailable, isChecking };
}

// ─── Recursive SkinnedMesh finder ─────────────────────────────────────────────
function findFirstSkinnedMesh(object: THREE.Object3D): THREE.SkinnedMesh | null {
  if (!object || !('children' in object) || !Array.isArray(object.children)) {
    return null;
  }
  if (object instanceof THREE.SkinnedMesh) return object;
  for (const child of object.children) {
    const found = findFirstSkinnedMesh(child);
    if (found) return found;
  }
  return null;
}

// ─── Hook ─────────────────────────────────────────────────────────────────────
// IMPORTANT: This hook calls useGLTF which suspends. It must be called inside a
// component wrapped in <Suspense>. CharacterAvatar only mounts the GLTFAvatar
// inner component (which calls this hook) when it has already confirmed that the
// avatarAssetId is in AVATAR_ASSET_REGISTRY — so the url is always defined here.
export function useCharacterGLTF(url: string): CharacterGLTFResult {
  if (!url) {
    throw new Error('[useCharacterGLTF] Missing avatar URL.');
  }

  // useGLTF suspends until loaded — the Suspense boundary in CharacterAvatar
  // catches this and shows the placeholder fallback in the meantime.
  const gltf = useGLTF(url);
  if (!gltf?.scene || !(gltf.scene instanceof THREE.Object3D)) {
    throw new Error(`[useCharacterGLTF] Loaded GLTF did not contain a valid scene for ${url}`);
  }

  const skinnedMesh = findFirstSkinnedMesh(gltf.scene);

  return {
    scene: gltf.scene,
    animations: gltf.animations,
    morphTargetDictionary: skinnedMesh?.morphTargetDictionary as
      | Record<string, number>
      | undefined,
    skinnedMesh,
  };
}
