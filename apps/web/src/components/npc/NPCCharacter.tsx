'use client';

// ─── NPCCharacter ─────────────────────────────────────────────────────────────
// Handles positioning, orientation, HUD overlays, and interaction triggers for
// a single NPC instance.  Geometry / animation are fully delegated to
// <CharacterAvatar> which decides whether to use real GLTF or placeholder mesh.

import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import { useCharacterStore } from '@/lib/character/store';
import { getArchetype } from '@/lib/character/archetypes';
import { CharacterAvatar } from './CharacterAvatar';

interface NPCCharacterProps {
  instanceId: string;
  onInteract?: (instanceId: string) => void;
}

export function NPCCharacter({ instanceId, onInteract }: NPCCharacterProps) {
  const character = useCharacterStore((s) => s.characters[instanceId]);
  const groupRef = useRef<THREE.Group>(null!);
  const bobPhase = useRef(0);

  // Hooks must be called unconditionally, before any early return.
  useFrame((_, delta) => {
    if (!groupRef.current || !character) return;

    // Idle bob: gentle vertical oscillation when the character is not speaking.
    if (!character.isSpeaking) {
      bobPhase.current += delta * 1.2;
      groupRef.current.position.y =
        character.position[1] + Math.sin(bobPhase.current) * 0.03;
    } else {
      // Keep group Y stable while CharacterAvatar drives head bob internally.
      groupRef.current.position.y = character.position[1];
    }

    // Face player: rotate the whole group toward world origin (simplified).
    if (character.currentAction === 'face_player' || character.isSpeaking) {
      const target = new THREE.Vector3(0, groupRef.current.position.y, 0);
      const dir = target.clone().sub(groupRef.current.position).normalize();
      if (dir.lengthSq() > 0.001) {
        const angle = Math.atan2(dir.x, dir.z);
        groupRef.current.rotation.y = THREE.MathUtils.lerp(
          groupRef.current.rotation.y,
          angle,
          delta * 4,
        );
      }
    }
  });

  if (!character) return null;

  const archetype = getArchetype(character.archetypeId);

  return (
    <group
      ref={groupRef}
      position={character.position}
      onClick={() => onInteract?.(instanceId)}
    >
      {/* ── Avatar geometry + animation (GLTF or placeholder) ── */}
      <CharacterAvatar
        instanceId={instanceId}
        archetypeId={character.archetypeId}
        blendshapeWeights={character.blendshapeWeights}
        currentAction={character.currentAction}
        isSpeaking={character.isSpeaking}
      />

      {/* ── Speaking indicator ring ── */}
      {character.isSpeaking && (
        <mesh position={[0, 2.0, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.3, 0.02, 8, 32]} />
          <meshStandardMaterial
            color="#2ecc71"
            emissive="#2ecc71"
            emissiveIntensity={1.5}
          />
        </mesh>
      )}

      {/* ── Listening indicator ring ── */}
      {character.isListening && (
        <mesh position={[0, 2.0, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.3, 0.02, 8, 32]} />
          <meshStandardMaterial
            color="#9b59b6"
            emissive="#9b59b6"
            emissiveIntensity={1.5}
          />
        </mesh>
      )}

      {/* ── Name label — always faces camera via Html ── */}
      <Html position={[0, 2.3, 0]} center distanceFactor={6}>
        <div className="text-white text-xs font-bold bg-black/60 px-2 py-0.5 rounded pointer-events-none select-none whitespace-nowrap">
          {archetype.displayName}
        </div>
      </Html>

      {/* ── Interact prompt ── */}
      {!character.isSpeaking && !character.isListening && (
        <Html position={[0, -0.1, 0]} center distanceFactor={8}>
          <div className="text-white/70 text-xs bg-black/40 px-2 py-0.5 rounded pointer-events-none select-none">
            [click to talk]
          </div>
        </Html>
      )}
    </group>
  );
}
