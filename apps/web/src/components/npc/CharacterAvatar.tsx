'use client';

// ─── CharacterAvatar ──────────────────────────────────────────────────────────
// Renders a character's 3D representation.
//
// Two rendering paths:
//   1. GLTF loaded   → <primitive> with AnimationController + blendshape/bone drive
//   2. GLTF missing  → placeholder capsule + sphere geometry (same as old NPCCharacter)
//
// The GLTF path is isolated inside <GLTFAvatar> which is wrapped in <Suspense>
// so that useGLTF's suspend behavior never bubbles past this component.

import { Suspense, useRef, useEffect } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useCharacterGLTF, AVATAR_ASSET_REGISTRY } from '@/lib/character/gltfLoader';
import { AnimationController } from '@/lib/character/animationController';
import { getArchetype } from '@/lib/character/archetypes';
import type { ActionTag } from '@/lib/character/types';

// ─── Prop types ───────────────────────────────────────────────────────────────
interface CharacterAvatarProps {
  instanceId: string;
  archetypeId: string;
  blendshapeWeights: Record<string, number>;
  currentAction: ActionTag;
  isSpeaking: boolean;
  accentColor?: string;
}

// ─── Recursive bone finder ────────────────────────────────────────────────────
function findBone(root: THREE.Object3D, name: string): THREE.Bone | null {
  if (root instanceof THREE.Bone && (root.name === name || root.name.toLowerCase() === name.toLowerCase())) {
    return root;
  }
  for (const child of root.children) {
    const found = findBone(child, name);
    if (found) return found;
  }
  return null;
}

// ─── Placeholder geometry (fallback) ─────────────────────────────────────────
// Shown while GLTF is loading or when the asset is not in the registry.
function PlaceholderAvatar({ accentColor }: { accentColor: string }) {
  return (
    <>
      {/* Inner glow light — makes the character visibly pop in the scene */}
      <pointLight position={[0, 1, 0]} intensity={2} distance={3} color={accentColor} />
      {/* Body */}
      <mesh position={[0, 0.8, 0]}>
        <capsuleGeometry args={[0.35, 1.1, 4, 8]} />
        <meshStandardMaterial color={accentColor} roughness={0.6} metalness={0.1} />
      </mesh>
      {/* Head */}
      <mesh position={[0, 1.6, 0]}>
        <sphereGeometry args={[0.26, 16, 16]} />
        <meshStandardMaterial color="#f0d090" roughness={0.8} />
      </mesh>
    </>
  );
}

// ─── Inner GLTF avatar (suspends) ────────────────────────────────────────────
// This component calls useCharacterGLTF which will suspend until the model is
// ready. It must be rendered inside a <Suspense> boundary.
interface GLTFAvatarProps extends CharacterAvatarProps {
  avatarAssetId: string;
}

function GLTFAvatar({
  avatarAssetId,
  blendshapeWeights,
  currentAction,
  isSpeaking,
}: GLTFAvatarProps) {
  // useCharacterGLTF calls useGLTF which suspends — the Suspense boundary in
  // CharacterAvatar catches the promise. Once resolved, gltfResult is non-null
  // because GLTFAvatar is only rendered when avatarAssetId is in the registry.
  const gltfResult = useCharacterGLTF(avatarAssetId);

  const animControllerRef = useRef<AnimationController | null>(null);
  const headBoneRef = useRef<THREE.Bone | null>(null);
  const bobPhase = useRef(0);

  // Capture scene/animations/skinnedMesh/morphTargetDictionary into refs so
  // the hooks below can read them without violating Rules of Hooks ordering.
  const sceneRef = useRef<THREE.Group | null>(null);
  const animationsRef = useRef<THREE.AnimationClip[]>([]);
  const skinnedMeshRef = useRef<THREE.SkinnedMesh | null>(null);
  const morphDictRef = useRef<Record<string, number> | undefined>(undefined);

  if (gltfResult) {
    sceneRef.current = gltfResult.scene;
    animationsRef.current = gltfResult.animations;
    skinnedMeshRef.current = gltfResult.skinnedMesh;
    morphDictRef.current = gltfResult.morphTargetDictionary;
  }

  useEffect(() => {
    const scene = sceneRef.current;
    const animations = animationsRef.current;
    if (!scene) return;

    const mixer = new THREE.AnimationMixer(scene);
    animControllerRef.current = new AnimationController(mixer, animations);
    // Start in idle immediately with no fade-in.
    animControllerRef.current.play('idle', 0);

    // Cache head bone reference.
    headBoneRef.current = findBone(scene, 'Head') ?? findBone(scene, 'head');

    return () => {
      animControllerRef.current?.dispose();
      animControllerRef.current = null;
    };
    // scene and animations are stable after the GLTF resolves; the empty dep
    // array is intentional — re-creating the mixer on every render breaks playback.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useFrame((_, delta) => {
    const ctrl = animControllerRef.current;
    if (!ctrl) return;

    // Drive animation from the current action tag.
    ctrl.play(currentAction);
    ctrl.update(delta);

    // Apply blendshape weights to the skinned mesh's morph targets.
    const skinnedMesh = skinnedMeshRef.current;
    const morphTargetDictionary = morphDictRef.current;
    if (
      skinnedMesh &&
      morphTargetDictionary &&
      skinnedMesh.morphTargetInfluences &&
      Object.keys(blendshapeWeights).length > 0
    ) {
      for (const [name, weight] of Object.entries(blendshapeWeights)) {
        if (name in morphTargetDictionary) {
          const idx = morphTargetDictionary[name];
          skinnedMesh.morphTargetInfluences[idx] = weight;
        }
      }
    }

    // Speaking head bob: small sine offset applied to the Head bone's Y.
    if (isSpeaking && headBoneRef.current) {
      bobPhase.current += delta * 6;
      headBoneRef.current.position.y +=
        Math.sin(bobPhase.current) * 0.03 * delta * 60;
    } else if (!isSpeaking) {
      bobPhase.current = 0;
    }
  });

  // Render nothing until the GLTF result is available (Suspense handles the
  // loading state with the placeholder fallback).
  if (!gltfResult) return null;

  return (
    <primitive
      object={gltfResult.scene}
      castShadow
      receiveShadow
    />
  );
}

// ─── CharacterAvatar (public component) ──────────────────────────────────────
export function CharacterAvatar({
  instanceId,
  archetypeId,
  blendshapeWeights,
  currentAction,
  isSpeaking,
  accentColor,
}: CharacterAvatarProps) {
  const archetype = getArchetype(archetypeId);
  const { avatarAssetId } = archetype;

  // Determine whether there is a registered URL for this asset.
  const hasRegisteredUrl = avatarAssetId in AVATAR_ASSET_REGISTRY;

  // Derive an accent colour from the action for the placeholder body when no
  // explicit accentColor is passed in.
  const ACTION_COLORS: Record<string, string> = {
    idle: '#4a90d9',
    face_player: '#7bc67e',
    take_small_step_closer: '#f5a623',
    hold_position: '#4a90d9',
    walk_to_anchor: '#f5a623',
    listen_neutral: '#9b59b6',
    talk_calm: '#2ecc71',
    talk_excited: '#e74c3c',
    gesture_reassure: '#1abc9c',
    gesture_point: '#e67e22',
    gesture_shrug: '#95a5a6',
    look_around: '#3498db',
    small_step_back: '#e74c3c',
  };
  const resolvedAccentColor = accentColor ?? ACTION_COLORS[currentAction] ?? '#4a90d9';

  if (!hasRegisteredUrl) {
    return <PlaceholderAvatar accentColor={resolvedAccentColor} />;
  }

  return (
    <Suspense fallback={<PlaceholderAvatar accentColor={resolvedAccentColor} />}>
      <GLTFAvatar
        instanceId={instanceId}
        archetypeId={archetypeId}
        avatarAssetId={avatarAssetId}
        blendshapeWeights={blendshapeWeights}
        currentAction={currentAction}
        isSpeaking={isSpeaking}
        accentColor={resolvedAccentColor}
      />
    </Suspense>
  );
}
