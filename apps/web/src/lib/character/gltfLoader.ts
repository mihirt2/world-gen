// ─── GLTF Character Loader ────────────────────────────────────────────────────
// Maps avatarAssetId strings to GLTF URLs and provides a hook for loading them.
// Returns null for unregistered IDs so NPCCharacter can fall back to placeholder
// geometry without throwing.

import { useGLTF } from '@react-three/drei';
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

// ─── Preload all registered assets ───────────────────────────────────────────
// Called at module evaluation time so R3F/Drei can start fetching in the
// background before the component mounts.
Object.values(AVATAR_ASSET_REGISTRY).forEach((url) => {
  useGLTF.preload(url);
});

// ─── Return type ─────────────────────────────────────────────────────────────
export interface CharacterGLTFResult {
  scene: THREE.Group;
  animations: THREE.AnimationClip[];
  morphTargetDictionary: Record<string, number> | undefined;
  skinnedMesh: THREE.SkinnedMesh | null;
}

// ─── Recursive SkinnedMesh finder ─────────────────────────────────────────────
function findFirstSkinnedMesh(object: THREE.Object3D): THREE.SkinnedMesh | null {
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
export function useCharacterGLTF(avatarAssetId: string): CharacterGLTFResult {
  const url = AVATAR_ASSET_REGISTRY[avatarAssetId];
  if (!url) {
    // This should never happen if CharacterAvatar guards correctly.
    throw new Error(
      `[useCharacterGLTF] Unknown avatarAssetId: "${avatarAssetId}". ` +
        'Add it to AVATAR_ASSET_REGISTRY or drop the GLB into public/avatars/.',
    );
  }

  // useGLTF suspends until loaded — the Suspense boundary in CharacterAvatar
  // catches this and shows the placeholder fallback in the meantime.
  const gltf = useGLTF(url);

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
