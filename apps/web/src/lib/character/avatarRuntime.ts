import * as THREE from 'three';

function normalizeMorphTargetName(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '');
}

function resolveMorphTargetIndex(
  morphTargetDictionary: Record<string, number> | undefined,
  name: string
): number | null {
  if (!morphTargetDictionary) return null;
  if (name in morphTargetDictionary) {
    return morphTargetDictionary[name];
  }

  const normalizedName = normalizeMorphTargetName(name);
  for (const [candidate, index] of Object.entries(morphTargetDictionary)) {
    if (normalizeMorphTargetName(candidate) === normalizedName) {
      return index;
    }
  }

  return null;
}

function resolveBlendshapeIndices(
  morphTargetDictionary: Record<string, number> | undefined,
  blendshapeWeights: Record<string, number>
): number[] {
  const indices = new Set<number>();

  for (const name of Object.keys(blendshapeWeights)) {
    const directIndex = /^morphTarget(\d+)$/.exec(name);
    if (directIndex) {
      const idx = Number(directIndex[1]);
      if (Number.isInteger(idx) && idx >= 0) {
        indices.add(idx);
      }
      continue;
    }

    const namedIndex = resolveMorphTargetIndex(morphTargetDictionary, name);
    if (namedIndex !== null) {
      indices.add(namedIndex);
    }
  }

  return [...indices];
}

export function applyBlendshapeWeightsToMesh(
  influences: number[],
  morphTargetDictionary: Record<string, number> | undefined,
  blendshapeWeights: Record<string, number>,
  previousIndices: number[] = []
): number[] {
  for (const idx of previousIndices) {
    if (idx >= 0 && idx < influences.length) {
      influences[idx] = 0;
    }
  }

  const nextIndices = resolveBlendshapeIndices(morphTargetDictionary, blendshapeWeights);

  for (const [name, weight] of Object.entries(blendshapeWeights)) {
    const directIndex = /^morphTarget(\d+)$/.exec(name);
    if (directIndex) {
      const idx = Number(directIndex[1]);
      if (Number.isInteger(idx) && idx >= 0 && idx < influences.length) {
        influences[idx] = weight;
      }
      continue;
    }

    const idx = resolveMorphTargetIndex(morphTargetDictionary, name);
    if (idx !== null) {
      if (idx >= 0 && idx < influences.length) {
        influences[idx] = weight;
      }
    }
  }

  return nextIndices;
}

const SPEECH_MORPH_HINTS = [
  'jawopen',
  'mouthopen',
  'viseme',
  'mouthfunnel',
  'mouthpucker',
  'mouthclose',
  'mouthshrug',
  'mouthroll',
];

const JAW_BONE_NAMES = ['Jaw', 'jaw', 'mixamorigJaw', 'jaw_master', 'c_jaw'];

function findBoneByNames(root: THREE.Object3D, names: string[]): THREE.Bone | null {
  const normalized = new Set(names.map((name) => name.toLowerCase()));

  let found: THREE.Bone | null = null;
  root.traverse((child) => {
    if (found || !(child instanceof THREE.Bone)) {
      return;
    }
    if (normalized.has(child.name.toLowerCase())) {
      found = child;
    }
  });

  return found;
}

export function hasSpeechMorphTargets(
  morphTargetDictionary: Record<string, number> | undefined
): boolean {
  if (!morphTargetDictionary) return false;

  return Object.keys(morphTargetDictionary).some((name) => {
    const normalized = name.toLowerCase();
    return SPEECH_MORPH_HINTS.some((hint) => normalized.includes(hint));
  });
}

export function hasAnyMorphTargets(
  morphTargetDictionary: Record<string, number> | undefined
): boolean {
  return Boolean(morphTargetDictionary && Object.keys(morphTargetDictionary).length > 0);
}

export function resolveSpeechAmplitude(
  blendshapeWeights: Record<string, number>,
  isSpeaking: boolean
): number {
  if (!isSpeaking) return 0;

  const values = Object.entries(blendshapeWeights)
    .filter(([name]) => {
      const normalized = name.toLowerCase();
      return SPEECH_MORPH_HINTS.some((hint) => normalized.includes(hint));
    })
    .map(([, weight]) => weight);

  if (values.length > 0) {
    return Math.max(0, Math.min(1, Math.max(...values)));
  }

  return 0.35;
}

export function applyJawBoneFallback(
  jawBone: THREE.Bone | null,
  baseRotationX: number | null,
  amplitude: number,
  delta: number
): void {
  if (!jawBone || baseRotationX === null) return;

  const target = baseRotationX + amplitude * 0.45;
  jawBone.rotation.x = THREE.MathUtils.lerp(jawBone.rotation.x, target, Math.min(1, delta * 18));
}

export function resetJawBoneFallback(
  jawBone: THREE.Bone | null,
  baseRotationX: number | null,
  delta: number
): void {
  if (!jawBone || baseRotationX === null) return;

  jawBone.rotation.x = THREE.MathUtils.lerp(
    jawBone.rotation.x,
    baseRotationX,
    Math.min(1, delta * 18)
  );
}

export function findJawBone(root: THREE.Object3D): THREE.Bone | null {
  return findBoneByNames(root, JAW_BONE_NAMES);
}

export function normalizeAvatarHeight(
  root: THREE.Object3D,
  targetHeight = 1.78
): { scale: number; measuredHeight: number } | null {
  root.updateMatrixWorld(true);
  const initialBox = new THREE.Box3().setFromObject(root);
  const size = initialBox.getSize(new THREE.Vector3());

  if (!Number.isFinite(size.y) || size.y <= 0.001) {
    return null;
  }

  const scale = THREE.MathUtils.clamp(targetHeight / size.y, 0.35, 6);
  root.scale.multiplyScalar(scale);
  root.updateMatrixWorld(true);

  const normalizedBox = new THREE.Box3().setFromObject(root);
  root.position.y -= normalizedBox.min.y;
  root.updateMatrixWorld(true);

  return {
    scale,
    measuredHeight: size.y,
  };
}

export function groundAvatarToFloor(
  root: THREE.Object3D,
  floorY = 0.01
): number {
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);

  if (!Number.isFinite(box.min.y)) {
    return 0;
  }

  const correction = floorY - box.min.y;
  root.position.y += correction;
  root.updateMatrixWorld(true);
  return correction;
}
