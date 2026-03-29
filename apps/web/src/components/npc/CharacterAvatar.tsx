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

import { Component, Suspense, useRef, useEffect, useMemo, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { clone as cloneSkeleton } from 'three/examples/jsm/utils/SkeletonUtils.js';
import {
  useAvatarAssetAvailability,
  useCharacterGLTF,
} from '@/lib/character/gltfLoader';
import { AnimationController } from '@/lib/character/animationController';
import { getArchetype } from '@/lib/character/archetypes';
import type { ActionTag } from '@/lib/character/types';
import {
  applyBlendshapeWeightsToMesh,
  applyJawBoneFallback,
  findJawBone,
  groundAvatarToFloor,
  hasSpeechMorphTargets,
  normalizeAvatarHeight,
  resetJawBoneFallback,
  resolveSpeechAmplitude,
} from '@/lib/character/avatarRuntime';

const LIP_SYNC_ENABLED = false;

export interface CharacterRenderStatus {
  instanceId: string;
  stage: 'checking' | 'placeholder' | 'ready' | 'error';
  source: 'generated' | 'archetype' | 'fallback';
  avatarUrl?: string | null;
  detail?: string;
}

// ─── Prop types ───────────────────────────────────────────────────────────────
interface CharacterAvatarProps {
  instanceId: string;
  archetypeId: string;
  blendshapeWeights: Record<string, number>;
  currentAction: ActionTag;
  isSpeaking: boolean;
  accentColor?: string;
  avatarUrlOverride?: string | null;
  avatarFallbackUrlOverride?: string | null;
  onRenderStatusChange?: (status: CharacterRenderStatus) => void;
}

class AvatarErrorBoundary extends Component<
  {
    fallback: React.ReactNode;
    resetKey: string;
    children: React.ReactNode;
    onError?: (error: Error) => void;
  },
  { hasError: boolean }
> {
  state = { hasError: false };

  static getDerivedStateFromError(): { hasError: boolean } {
    return { hasError: true };
  }

  componentDidUpdate(
    prevProps: Readonly<{
      fallback: React.ReactNode;
      resetKey: string;
      children: React.ReactNode;
      onError?: (error: Error) => void;
    }>
  ) {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false });
    }
  }

  componentDidCatch(error: Error) {
    this.props.onError?.(error);
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback;
    }

    return this.props.children;
  }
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

function findFirstBone(root: THREE.Object3D, names: string[]): THREE.Bone | null {
  for (const name of names) {
    const bone = findBone(root, name);
    if (bone) return bone;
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
        <sphereGeometry args={[0.29, 16, 16]} />
        <meshStandardMaterial color="#f0d090" roughness={0.8} />
      </mesh>
    </>
  );
}

// ─── Inner GLTF avatar (suspends) ────────────────────────────────────────────
// This component calls useCharacterGLTF which will suspend until the model is
// ready. It must be rendered inside a <Suspense> boundary.
interface GLTFAvatarProps extends CharacterAvatarProps {
  avatarUrl: string;
  renderSource: 'generated' | 'archetype';
}

type MorphCapableMesh = THREE.Mesh & {
  morphTargetInfluences?: number[];
  morphTargetDictionary?: Record<string, number>;
};

function GLTFAvatar({
  instanceId,
  avatarUrl,
  blendshapeWeights,
  currentAction,
  isSpeaking,
  onRenderStatusChange,
  renderSource,
}: GLTFAvatarProps) {
  // useCharacterGLTF calls useGLTF which suspends — the Suspense boundary in
  // CharacterAvatar catches the promise. Once resolved, gltfResult is non-null
  // because GLTFAvatar is only rendered when avatarAssetId is in the registry.
  const gltfResult = useCharacterGLTF(avatarUrl);

  const animControllerRef = useRef<AnimationController | null>(null);
  const modelRootRef = useRef<THREE.Group | null>(null);
  const headBoneRef = useRef<THREE.Bone | null>(null);
  const headBaseYRef = useRef<number | null>(null);
  const headBaseScaleRef = useRef<THREE.Vector3 | null>(null);
  const jawBoneRef = useRef<THREE.Bone | null>(null);
  const jawBaseRotationXRef = useRef<number | null>(null);
  const speechProxyRef = useRef<THREE.Mesh | null>(null);
  const speechProxyAnchorRef = useRef<THREE.Vector3 | null>(null);
  const appliedBlendshapeIndicesRef = useRef<number[]>([]);
  const floorCorrectionRef = useRef(0);
  const bobPhase = useRef(0);
  const speakingElapsedRef = useRef(0);

  // Capture scene/animations/skinnedMesh/morphTargetDictionary into refs so
  // the hooks below can read them without violating Rules of Hooks ordering.
  const sceneRef = useRef<THREE.Group | null>(null);
  const animationsRef = useRef<THREE.AnimationClip[]>([]);
  const morphMeshRef = useRef<MorphCapableMesh | null>(null);
  const morphDictRef = useRef<Record<string, number> | undefined>(undefined);
  const hasSpeechMorphTargetsRef = useRef(false);
  if (gltfResult && !sceneRef.current) {
    sceneRef.current = cloneSkeleton(gltfResult.scene) as THREE.Group;
    if (renderSource === 'generated') {
      normalizeAvatarHeight(sceneRef.current);
    }
    floorCorrectionRef.current = groundAvatarToFloor(sceneRef.current);
    animationsRef.current = gltfResult.animations;
    let firstMorphMesh: MorphCapableMesh | null = null;
    sceneRef.current.traverse((child) => {
      if (firstMorphMesh || !(child instanceof THREE.Mesh)) {
        return;
      }
      const candidate = child as MorphCapableMesh;
      if (!candidate.morphTargetInfluences || !candidate.morphTargetDictionary) {
        return;
      }
      firstMorphMesh = candidate;
    });

    morphMeshRef.current = firstMorphMesh;
    const firstMorphDictionary = (
      firstMorphMesh as { morphTargetDictionary?: Record<string, number> } | null
    )?.morphTargetDictionary;
    morphDictRef.current = firstMorphDictionary;
    hasSpeechMorphTargetsRef.current = hasSpeechMorphTargets(morphDictRef.current);
  }

  useEffect(() => {
    const scene = sceneRef.current;
    const animations = animationsRef.current;
    if (!scene) return;

    modelRootRef.current = scene;
    const mixer = new THREE.AnimationMixer(scene);
    animControllerRef.current = new AnimationController(mixer, animations, scene);
    // Start in idle immediately with no fade-in.
    animControllerRef.current.play('idle', 0);

    // Cache head bone reference.
    headBoneRef.current = findBone(scene, 'Head') ?? findBone(scene, 'head');
    headBaseYRef.current = headBoneRef.current?.position.y ?? null;
    headBaseScaleRef.current = headBoneRef.current?.scale.clone() ?? null;
    if (headBoneRef.current) {
      headBoneRef.current.scale.multiplyScalar(1.08);
    }
    jawBoneRef.current = findJawBone(scene);
    jawBaseRotationXRef.current = jawBoneRef.current?.rotation.x ?? null;
    const speechBox = new THREE.Box3().setFromObject(scene);
    const speechSize = speechBox.getSize(new THREE.Vector3());
    const speechCenter = speechBox.getCenter(new THREE.Vector3());
    speechProxyAnchorRef.current = new THREE.Vector3(
      speechCenter.x,
      speechBox.max.y - speechSize.y * 0.16,
      speechBox.max.z + Math.max(0.07, speechSize.z * 0.32)
    );
    onRenderStatusChange?.({
      instanceId,
      stage: 'ready',
      source: renderSource,
      avatarUrl,
    });

    return () => {
      const morphMesh = morphMeshRef.current;
      if (morphMesh?.morphTargetInfluences) {
        applyBlendshapeWeightsToMesh(
          morphMesh.morphTargetInfluences,
          morphDictRef.current,
          {},
          appliedBlendshapeIndicesRef.current
        );
      }
      appliedBlendshapeIndicesRef.current = [];
      if (headBoneRef.current && headBaseScaleRef.current) {
        headBoneRef.current.scale.copy(headBaseScaleRef.current);
      }
      animControllerRef.current?.dispose();
      animControllerRef.current = null;
      modelRootRef.current = null;
      headBoneRef.current = null;
      headBaseYRef.current = null;
      headBaseScaleRef.current = null;
      jawBoneRef.current = null;
      jawBaseRotationXRef.current = null;
      speechProxyRef.current = null;
      speechProxyAnchorRef.current = null;
      speakingElapsedRef.current = 0;
    };
    // scene and animations are stable after the GLTF resolves; the empty dep
    // array is intentional — re-creating the mixer on every render breaks playback.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [avatarUrl, instanceId, onRenderStatusChange, renderSource]);

  useFrame((_, delta) => {
    const ctrl = animControllerRef.current;
    if (!ctrl) return;

    // Drive animation from the current action tag.
    ctrl.play(currentAction);
    ctrl.update(delta);

    // Apply blendshape weights to the skinned mesh's morph targets.
    const morphMesh = morphMeshRef.current;
    const morphTargetDictionary = morphDictRef.current;
    if (morphMesh?.morphTargetInfluences) {
      appliedBlendshapeIndicesRef.current = applyBlendshapeWeightsToMesh(
        morphMesh.morphTargetInfluences,
        morphTargetDictionary,
        blendshapeWeights,
        appliedBlendshapeIndicesRef.current
      );
    }

    if (modelRootRef.current) {
      if (isSpeaking) {
        modelRootRef.current.rotation.z = Math.sin(speakingElapsedRef.current * 1.2) * 0.045;
        modelRootRef.current.rotation.x = Math.cos(speakingElapsedRef.current * 0.9) * 0.02;
        modelRootRef.current.position.x = Math.sin(speakingElapsedRef.current * 1.4) * 0.025;
      } else {
        modelRootRef.current.rotation.z = THREE.MathUtils.lerp(
          modelRootRef.current.rotation.z,
          0,
          Math.min(1, delta * 8)
        );
        modelRootRef.current.rotation.x = THREE.MathUtils.lerp(
          modelRootRef.current.rotation.x,
          0,
          Math.min(1, delta * 8)
        );
        modelRootRef.current.position.x = THREE.MathUtils.lerp(
          modelRootRef.current.position.x,
          0,
          Math.min(1, delta * 8)
        );
      }

      // Keep the lowest vertex slightly above the floor so imported rigs do not sink.
      const floorCorrection = groundAvatarToFloor(modelRootRef.current);
      if (Math.abs(floorCorrection) > 0.0001) {
        floorCorrectionRef.current += floorCorrection;
      }
    }

    speakingElapsedRef.current = isSpeaking ? speakingElapsedRef.current + delta : 0;

    if (LIP_SYNC_ENABLED) {
      const speechAmplitude = resolveSpeechAmplitude(blendshapeWeights, isSpeaking);
      if (!hasSpeechMorphTargetsRef.current) {
        if (speechAmplitude > 0) {
          applyJawBoneFallback(
            jawBoneRef.current,
            jawBaseRotationXRef.current,
            speechAmplitude,
            delta
          );
        } else {
          resetJawBoneFallback(jawBoneRef.current, jawBaseRotationXRef.current, delta);
        }
      }
      if (!hasSpeechMorphTargetsRef.current && !jawBoneRef.current && speechProxyRef.current) {
        const proxy = speechProxyRef.current;
        proxy.visible = isSpeaking || speechAmplitude > 0.02;
        const targetScaleY = 0.75 + speechAmplitude * 2.2;
        const targetScaleX = 1.05 + speechAmplitude * 0.5;
        proxy.scale.y = THREE.MathUtils.lerp(proxy.scale.y, targetScaleY, Math.min(1, delta * 18));
        proxy.scale.x = THREE.MathUtils.lerp(proxy.scale.x, targetScaleX, Math.min(1, delta * 18));
        if (speechProxyAnchorRef.current) {
          proxy.position.y = THREE.MathUtils.lerp(
            proxy.position.y,
            speechProxyAnchorRef.current.y - speechAmplitude * 0.015,
            Math.min(1, delta * 12)
          );
        }
      }

      if (isSpeaking && headBoneRef.current && headBaseYRef.current !== null) {
        bobPhase.current += delta * 6;
        headBoneRef.current.position.y =
          headBaseYRef.current + Math.sin(bobPhase.current) * 0.03;
      } else if (!isSpeaking && headBoneRef.current && headBaseYRef.current !== null) {
        bobPhase.current = 0;
        headBoneRef.current.position.y = headBaseYRef.current;
      }
    } else {
      if (speechProxyRef.current) {
        speechProxyRef.current.visible = false;
      }
      if (headBoneRef.current && headBaseYRef.current !== null) {
        bobPhase.current = 0;
        headBoneRef.current.position.y = headBaseYRef.current;
      }
      resetJawBoneFallback(jawBoneRef.current, jawBaseRotationXRef.current, delta);
    }
  });

  // Render nothing until the GLTF result is available (Suspense handles the
  // loading state with the placeholder fallback).
  const scene = sceneRef.current;
  if (!gltfResult || !scene) return null;

  return (
    <group>
      <primitive
        object={scene}
        castShadow
        receiveShadow
      />
      {LIP_SYNC_ENABLED &&
        !hasSpeechMorphTargetsRef.current &&
        !jawBoneRef.current &&
        speechProxyAnchorRef.current && (
        <mesh
          ref={speechProxyRef}
          position={speechProxyAnchorRef.current}
          visible={false}
          renderOrder={10}
        >
          <sphereGeometry args={[0.1, 18, 12]} />
          <meshBasicMaterial color="#5c1212" depthWrite={false} depthTest={false} />
        </mesh>
      )}
    </group>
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
  avatarUrlOverride,
  avatarFallbackUrlOverride,
  onRenderStatusChange,
}: CharacterAvatarProps) {
  const [rejectedUrls, setRejectedUrls] = useState<string[]>([]);
  const activeOverrideUrl = useMemo(() => {
    const primary = avatarUrlOverride?.trim() || null;
    const secondary = avatarFallbackUrlOverride?.trim() || null;

    if (primary && !rejectedUrls.includes(primary)) {
      return primary;
    }

    if (secondary && !rejectedUrls.includes(secondary)) {
      return secondary;
    }

    return null;
  }, [avatarFallbackUrlOverride, avatarUrlOverride, rejectedUrls]);

  useEffect(() => {
    setRejectedUrls([]);
  }, [avatarUrlOverride, avatarFallbackUrlOverride]);

  const archetype = getArchetype(archetypeId);
  const { avatarAssetId } = archetype;
  const {
    url: avatarUrl,
    isAvailable: hasAvailableAvatar,
    isChecking,
  } = useAvatarAssetAvailability(avatarAssetId, activeOverrideUrl);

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
    look_at_object: '#3498db',
    look_around: '#3498db',
    turn_to_target: '#7bc67e',
    small_step_back: '#e74c3c',
  };
  const resolvedAccentColor = accentColor ?? ACTION_COLORS[currentAction] ?? '#4a90d9';
  const source = activeOverrideUrl ? 'generated' : 'archetype';

  useEffect(() => {
    if (isChecking) {
      onRenderStatusChange?.({
        instanceId,
        stage: 'checking',
        source,
        avatarUrl,
      });
      return;
    }

    if (!hasAvailableAvatar) {
      const detail =
        source === 'generated'
          ? avatarUrl
            ? 'Generated avatar URL unavailable; using placeholder.'
            : 'Generated avatar missing; using placeholder.'
          : avatarUrl
            ? 'Archetype avatar URL unavailable; pipeline has settled without a working generated avatar, so placeholder remains.'
            : 'No avatar source; using placeholder.';
      onRenderStatusChange?.({
        instanceId,
        stage: 'placeholder',
        source: 'fallback',
        avatarUrl,
        detail,
      });
    }
  }, [
    archetypeId,
    avatarAssetId,
    avatarUrl,
    avatarUrlOverride,
    hasAvailableAvatar,
    instanceId,
    isChecking,
    onRenderStatusChange,
    source,
  ]);

  if (!hasAvailableAvatar || isChecking) {
    return <PlaceholderAvatar accentColor={resolvedAccentColor} />;
  }

  return (
    <AvatarErrorBoundary
      fallback={<PlaceholderAvatar accentColor={resolvedAccentColor} />}
      resetKey={`${instanceId}:${avatarUrl ?? avatarAssetId}`}
      onError={(error) => {
        const currentOverride = activeOverrideUrl?.trim();
        const fallbackOverride = avatarFallbackUrlOverride?.trim();
        if (
          currentOverride &&
          currentOverride !== fallbackOverride &&
          !rejectedUrls.includes(currentOverride)
        ) {
          setRejectedUrls((current) => [...current, currentOverride]);
          onRenderStatusChange?.({
            instanceId,
            stage: 'checking',
            source: 'generated',
            avatarUrl: fallbackOverride ?? null,
            detail: `Preferred generated avatar failed; retrying with fallback generated mesh. ${error.message}`,
          });
          return;
        }

        onRenderStatusChange?.({
          instanceId,
          stage: 'placeholder',
          source: 'fallback',
          avatarUrl,
          detail: `GLTF failed; using placeholder. ${error.message}`,
        });
      }}
    >
      <Suspense fallback={<PlaceholderAvatar accentColor={resolvedAccentColor} />}>
        <GLTFAvatar
          instanceId={instanceId}
          archetypeId={archetypeId}
          avatarUrl={avatarUrl!}
          renderSource={source}
          blendshapeWeights={blendshapeWeights}
          currentAction={currentAction}
          isSpeaking={isSpeaking}
          accentColor={resolvedAccentColor}
          onRenderStatusChange={onRenderStatusChange}
        />
      </Suspense>
    </AvatarErrorBoundary>
  );
}
