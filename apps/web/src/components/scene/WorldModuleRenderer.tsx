'use client';

import { useRef, useMemo } from 'react';
import type { ComponentType, ReactNode } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type {
  CompiledSceneManifest,
  RenderLightNode,
  RenderModuleNode,
  RenderPropNode,
  RenderScatterLayer,
  ResolvedModule,
  ResolvedProp,
  SurfaceMaterialId,
  WorldThemeId,
} from '@world-gen/scene-schema';

// ─── Types ────────────────────────────────────────────────────────────────────

interface WorldModuleRendererProps {
  manifest: CompiledSceneManifest;
}

type ModuleProps = {
  position: [number, number, number];
  rotation: [number, number, number];
};

// ─── Shared helpers ───────────────────────────────────────────────────────────

function toXYZ(v: readonly [number, number, number]): [number, number, number] {
  return [v[0], v[1], v[2]];
}

// ─── Magical Forest Modules ───────────────────────────────────────────────────

function TreeGroup({
  count,
  spread,
  baseY,
  trunkColor,
  leafColor,
}: {
  count: number;
  spread: number;
  baseY: number;
  trunkColor: string;
  leafColor: string;
}) {
  const trees = useMemo(() => {
    const rng = (seed: number) => {
      let x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
      return x - Math.floor(x);
    };
    return Array.from({ length: count }, (_, i) => {
      const angle = (i / count) * Math.PI * 2 + rng(i * 3.7) * 0.8;
      const r = spread * (0.5 + rng(i * 5.1) * 0.5);
      const h = 2.5 + rng(i * 7.3) * 2.5;
      const leafR = 0.8 + rng(i * 2.9) * 0.6;
      return {
        x: Math.cos(angle) * r,
        z: Math.sin(angle) * r,
        h,
        leafR,
        rotY: rng(i * 11.3) * Math.PI * 2,
      };
    });
  }, [count, spread]);

  return (
    <>
      {trees.map((t, i) => (
        <group key={i} position={[t.x, baseY, t.z]} rotation={[0, t.rotY, 0]}>
          {/* trunk */}
          <mesh castShadow position={[0, t.h / 2, 0]}>
            <cylinderGeometry args={[0.12, 0.2, t.h, 6]} />
            <meshStandardMaterial color={trunkColor} roughness={0.95} />
          </mesh>
          {/* leaf cluster */}
          <mesh castShadow position={[0, t.h + t.leafR * 0.6, 0]}>
            <sphereGeometry args={[t.leafR, 7, 6]} />
            <meshStandardMaterial color={leafColor} roughness={0.85} />
          </mesh>
          {/* secondary leaf layer */}
          <mesh castShadow position={[0, t.h + t.leafR * 1.15, 0]}>
            <sphereGeometry args={[t.leafR * 0.6, 6, 5]} />
            <meshStandardMaterial color={leafColor} roughness={0.9} />
          </mesh>
        </group>
      ))}
    </>
  );
}

function RockScatter({ count, spread }: { count: number; spread: number }) {
  const rocks = useMemo(() => {
    const rng = (seed: number) => {
      const x = Math.sin(seed * 283.1 + 97.3) * 43758.5453;
      return x - Math.floor(x);
    };
    return Array.from({ length: count }, (_, i) => ({
      x: (rng(i * 3) - 0.5) * spread * 2,
      z: (rng(i * 5) - 0.5) * spread * 2,
      s: 0.08 + rng(i * 7) * 0.2,
      rotY: rng(i * 11) * Math.PI * 2,
      rotX: rng(i * 13) * 0.5,
    }));
  }, [count, spread]);

  return (
    <>
      {rocks.map((r, i) => (
        <mesh
          key={i}
          position={[r.x, r.s * 0.5, r.z]}
          rotation={[r.rotX, r.rotY, 0]}
          castShadow
          receiveShadow
        >
          <icosahedronGeometry args={[r.s, 0]} />
          <meshStandardMaterial color="#7a7a7a" roughness={0.9} />
        </mesh>
      ))}
    </>
  );
}

function ForestPathModule({ position, rotation }: ModuleProps) {
  return (
    <group position={position} rotation={rotation}>
      {/* Ground */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow position={[0, 0, 0]}>
        <planeGeometry args={[12, 16]} />
        <meshStandardMaterial color="#1e3220" roughness={1} />
      </mesh>
      {/* Dirt path strip */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow position={[0, 0.005, 0]}>
        <planeGeometry args={[2.5, 16]} />
        <meshStandardMaterial color="#2e1f0a" roughness={1} />
      </mesh>
      <TreeGroup count={10} spread={5} baseY={0} trunkColor="#3b2107" leafColor="#1b4a28" />
      <RockScatter count={7} spread={5} />
    </group>
  );
}

function ForestClearingModule({ position, rotation }: ModuleProps) {
  return (
    <group position={position} rotation={rotation}>
      {/* Ground */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[9, 24]} />
        <meshStandardMaterial color="#2a4532" roughness={1} />
      </mesh>
      {/* Outer ring ground bleed */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow position={[0, -0.005, 0]}>
        <ringGeometry args={[8, 13, 24]} />
        <meshStandardMaterial color="#1a2e1e" roughness={1} />
      </mesh>
      {/* Perimeter trees — dense ring */}
      <TreeGroup count={18} spread={9} baseY={0} trunkColor="#3b2107" leafColor="#1d5530" />
      <RockScatter count={5} spread={5} />
      {/* Subtle firepit stones in center */}
      {[0, 1, 2, 3, 4, 5].map((i) => {
        const a = (i / 6) * Math.PI * 2;
        return (
          <mesh key={i} position={[Math.cos(a) * 0.6, 0.08, Math.sin(a) * 0.6]} castShadow>
            <icosahedronGeometry args={[0.12, 0]} />
            <meshStandardMaterial color="#555" roughness={0.95} />
          </mesh>
        );
      })}
    </group>
  );
}

function ForestOverlookModule({ position, rotation }: ModuleProps) {
  return (
    <group position={position} rotation={rotation}>
      {/* Elevated stone platform */}
      <mesh position={[0, 0.4, 0]} receiveShadow castShadow>
        <boxGeometry args={[10, 0.8, 8]} />
        <meshStandardMaterial color="#5a5a5a" roughness={0.9} metalness={0.05} />
      </mesh>
      {/* Stone railing posts */}
      {[-4, -2, 0, 2, 4].map((x, i) => (
        <mesh key={i} position={[x, 1.3, -3.8]} castShadow>
          <boxGeometry args={[0.15, 1.1, 0.15]} />
          <meshStandardMaterial color="#6e6e6e" roughness={0.9} />
        </mesh>
      ))}
      {/* Railing rail */}
      <mesh position={[0, 1.85, -3.8]} castShadow>
        <boxGeometry args={[9, 0.12, 0.12]} />
        <meshStandardMaterial color="#6e6e6e" roughness={0.9} />
      </mesh>
      {/* Distant fog layer — large transparent plane hovering at mid height */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 1.5, -12]}>
        <planeGeometry args={[40, 10]} />
        <meshStandardMaterial color="#b0d0ff" transparent opacity={0.07} fog={false} />
      </mesh>
      {/* Background treeline hint */}
      <TreeGroup count={6} spread={4} baseY={0.8} trunkColor="#2a1705" leafColor="#162e1c" />
    </group>
  );
}

// ─── Enchanted Castle Modules ─────────────────────────────────────────────────

function BattlementRow({
  width,
  y,
  z,
}: {
  width: number;
  y: number;
  z: number;
}) {
  const merlons = Math.floor(width / 1.2);
  return (
    <>
      {Array.from({ length: merlons }, (_, i) => {
        const x = -width / 2 + 0.6 + i * (width / merlons);
        return i % 2 === 0 ? (
          <mesh key={i} position={[x, y, z]} castShadow>
            <boxGeometry args={[0.5, 0.6, 0.4]} />
            <meshStandardMaterial color="#7a7a7a" roughness={0.9} />
          </mesh>
        ) : null;
      })}
    </>
  );
}

function CastleCourtyardModule({ position, rotation }: ModuleProps) {
  return (
    <group position={position} rotation={rotation}>
      {/* Stone tile floor */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[14, 14]} />
        <meshStandardMaterial color="#6a6a6a" roughness={0.95} />
      </mesh>
      {/* Tile grid lines (thin boxes) */}
      {[-4, -2, 0, 2, 4].map((v, i) => (
        <group key={i}>
          <mesh position={[v, 0.005, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[0.04, 14]} />
            <meshStandardMaterial color="#555" />
          </mesh>
          <mesh position={[0, 0.005, v]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[14, 0.04]} />
            <meshStandardMaterial color="#555" />
          </mesh>
        </group>
      ))}
      {/* 4 corner towers */}
      {([ [-6, -6], [6, -6], [-6, 6], [6, 6] ] as [number, number][]).map(([x, z], i) => (
        <group key={i}>
          <mesh position={[x, 3, z]} castShadow>
            <cylinderGeometry args={[1.1, 1.3, 6, 10]} />
            <meshStandardMaterial color="#7a7a7a" roughness={0.9} />
          </mesh>
          <BattlementRow width={6.5} y={6.35} z={z} />
        </group>
      ))}
      {/* Wall torch point lights */}
      <pointLight position={[-5, 2.5, 0]} intensity={1.2} color="#ff6600" distance={8} />
      <pointLight position={[5, 2.5, 0]} intensity={1.2} color="#ff6600" distance={8} />
      <pointLight position={[0, 2.5, -5]} intensity={1.2} color="#ff6600" distance={8} />
    </group>
  );
}

function CastleHallwayModule({ position, rotation }: ModuleProps) {
  return (
    <group position={position} rotation={rotation}>
      {/* Floor */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[5, 14]} />
        <meshStandardMaterial color="#5a5a5a" roughness={0.95} />
      </mesh>
      {/* Left wall */}
      <mesh position={[-2.5, 2.5, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.3, 5, 14]} />
        <meshStandardMaterial color="#6a6a6a" roughness={0.9} />
      </mesh>
      {/* Right wall */}
      <mesh position={[2.5, 2.5, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.3, 5, 14]} />
        <meshStandardMaterial color="#6a6a6a" roughness={0.9} />
      </mesh>
      {/* Arched ceiling — half-cylinder */}
      <mesh position={[0, 4.5, 0]} rotation={[0, 0, 0]}>
        <cylinderGeometry args={[2.5, 2.5, 14, 16, 1, true, 0, Math.PI]} />
        <meshStandardMaterial color="#5e5e5e" roughness={0.95} side={THREE.BackSide} />
      </mesh>
      {/* Wall torches */}
      <pointLight position={[-2, 2, -4]} intensity={1.0} color="#ff7722" distance={7} />
      <pointLight position={[2, 2, 4]} intensity={1.0} color="#ff7722" distance={7} />
      {/* Torch bracket hints */}
      {([ [-2.3, 2, -4], [2.3, 2, 4] ] as [number, number, number][]).map((pos, i) => (
        <mesh key={i} position={pos} castShadow>
          <boxGeometry args={[0.08, 0.08, 0.3]} />
          <meshStandardMaterial color="#444" roughness={0.9} />
        </mesh>
      ))}
    </group>
  );
}

function CastleTowerModule({ position, rotation }: ModuleProps) {
  const steps = useMemo(
    () =>
      Array.from({ length: 16 }, (_, i) => {
        const angle = (i / 16) * Math.PI * 4;
        const r = 2.2;
        return {
          x: Math.cos(angle) * r,
          z: Math.sin(angle) * r,
          y: i * 0.55,
          rotY: angle,
        };
      }),
    []
  );

  return (
    <group position={position} rotation={rotation}>
      {/* Main tower cylinder */}
      <mesh position={[0, 5, 0]} castShadow>
        <cylinderGeometry args={[2.8, 3.2, 10, 12]} />
        <meshStandardMaterial color="#6a6a6a" roughness={0.9} />
      </mesh>
      {/* Parapet at top */}
      <mesh position={[0, 10.15, 0]}>
        <cylinderGeometry args={[3.0, 3.0, 0.3, 12]} />
        <meshStandardMaterial color="#5a5a5a" roughness={0.9} />
      </mesh>
      <BattlementRow width={18} y={10.6} z={0} />
      {/* Spiral steps */}
      {steps.map((s, i) => (
        <mesh key={i} position={[s.x, s.y, s.z]} rotation={[0, s.rotY, 0]} castShadow>
          <boxGeometry args={[1.2, 0.18, 0.55]} />
          <meshStandardMaterial color="#5a5a5a" roughness={0.95} />
        </mesh>
      ))}
      {/* Vista point light — ambient glow from top */}
      <pointLight position={[0, 11, 0]} intensity={1.5} color="#c0d8ff" distance={15} />
    </group>
  );
}

// ─── Neon City Modules ────────────────────────────────────────────────────────

function NeonSignPlane({
  position,
  color,
  width,
  height,
}: {
  position: [number, number, number];
  color: string;
  width: number;
  height: number;
}) {
  return (
    <mesh position={position} castShadow>
      <planeGeometry args={[width, height]} />
      <meshStandardMaterial
        color={color}
        emissive={color}
        emissiveIntensity={1.5}
        roughness={0.3}
        metalness={0.2}
      />
    </mesh>
  );
}

function CityPlazaModule({ position, rotation }: ModuleProps) {
  return (
    <group position={position} rotation={rotation}>
      {/* Dark wet-look floor */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[14, 14]} />
        <meshStandardMaterial color="#111118" roughness={0.05} metalness={0.8} />
      </mesh>
      {/* Neon signs on side planes */}
      <NeonSignPlane position={[-6.5, 3, 0]} color="#ff2090" width={0.15} height={3} />
      <NeonSignPlane position={[6.5, 4, -2]} color="#00e5ff" width={0.15} height={2} />
      <NeonSignPlane position={[0, 3.5, -6.5]} color="#cc00ff" width={5} height={0.12} />
      {/* Bench silhouettes */}
      {([-3, 3] as number[]).map((x, i) => (
        <group key={i} position={[x, 0, 2]}>
          <mesh position={[0, 0.4, 0]} castShadow>
            <boxGeometry args={[1.6, 0.08, 0.4]} />
            <meshStandardMaterial color="#1a1a2e" roughness={0.6} metalness={0.5} />
          </mesh>
          <mesh position={[-0.6, 0.2, 0]} castShadow>
            <boxGeometry args={[0.06, 0.4, 0.4]} />
            <meshStandardMaterial color="#222" />
          </mesh>
          <mesh position={[0.6, 0.2, 0]} castShadow>
            <boxGeometry args={[0.06, 0.4, 0.4]} />
            <meshStandardMaterial color="#222" />
          </mesh>
        </group>
      ))}
      {/* Neon fog atmosphere lights */}
      <pointLight position={[-4, 1, -3]} intensity={2} color="#ff2090" distance={10} />
      <pointLight position={[4, 1, 2]} intensity={2} color="#00e5ff" distance={10} />
    </group>
  );
}

function CityAlleyModule({ position, rotation }: ModuleProps) {
  const escapeSteps = useMemo(
    () => Array.from({ length: 6 }, (_, i) => ({ y: 0.6 + i * 0.55 })),
    []
  );

  return (
    <group position={position} rotation={rotation}>
      {/* Alley floor */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[4, 14]} />
        <meshStandardMaterial color="#0e0e16" roughness={0.4} metalness={0.3} />
      </mesh>
      {/* Left wall */}
      <mesh position={[-2, 4, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.25, 8, 14]} />
        <meshStandardMaterial color="#1a1a22" roughness={0.8} />
      </mesh>
      {/* Right wall */}
      <mesh position={[2, 4, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.25, 8, 14]} />
        <meshStandardMaterial color="#1a1a22" roughness={0.8} />
      </mesh>
      {/* Fire escape platform */}
      <mesh position={[-1.7, 3.5, -4]} castShadow>
        <boxGeometry args={[0.5, 0.06, 1.2]} />
        <meshStandardMaterial color="#2a2a35" roughness={0.7} metalness={0.6} />
      </mesh>
      {/* Fire escape ladder rungs */}
      {escapeSteps.map((s, i) => (
        <mesh key={i} position={[-1.82, s.y, -4.2]} castShadow>
          <boxGeometry args={[0.04, 0.04, 0.6]} />
          <meshStandardMaterial color="#333" metalness={0.7} />
        </mesh>
      ))}
      {/* Neon drip from top */}
      <NeonSignPlane position={[0, 7, -5]} color="#ff2090" width={3.5} height={0.08} />
      <pointLight position={[0, 6, -3]} intensity={1.5} color="#cc0066" distance={9} />
      {/* Puddle reflection hint */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.005, 2]}>
        <planeGeometry args={[3, 4]} />
        <meshStandardMaterial color="#ff2090" transparent opacity={0.08} roughness={0.0} metalness={1} />
      </mesh>
    </group>
  );
}

function CityRooftopModule({ position, rotation }: ModuleProps) {
  return (
    <group position={position} rotation={rotation}>
      {/* Flat roof surface */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[14, 14]} />
        <meshStandardMaterial color="#0f0f18" roughness={0.6} metalness={0.3} />
      </mesh>
      {/* HVAC box 1 */}
      <mesh position={[-3, 0.6, -3]} castShadow>
        <boxGeometry args={[2, 1.2, 1.5]} />
        <meshStandardMaterial color="#1a1a28" roughness={0.7} metalness={0.4} />
      </mesh>
      {/* HVAC box 2 */}
      <mesh position={[3, 0.4, 2]} castShadow>
        <boxGeometry args={[1.2, 0.8, 1.2]} />
        <meshStandardMaterial color="#1c1c2a" roughness={0.7} metalness={0.4} />
      </mesh>
      {/* Antenna */}
      <mesh position={[1, 1.6, -4]} castShadow>
        <cylinderGeometry args={[0.04, 0.06, 3.2, 6]} />
        <meshStandardMaterial color="#2a2a3a" roughness={0.5} metalness={0.7} />
      </mesh>
      {/* Antenna crossbar */}
      <mesh position={[1, 2.8, -4]} castShadow>
        <boxGeometry args={[0.8, 0.04, 0.04]} />
        <meshStandardMaterial color="#2a2a3a" metalness={0.7} />
      </mesh>
      {/* City glow from below — emissive ground plane */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.05, 0]}>
        <planeGeometry args={[14, 14]} />
        <meshStandardMaterial
          color="#4400aa"
          emissive="#4400aa"
          emissiveIntensity={0.4}
          roughness={1}
        />
      </mesh>
      {/* Rooftop glow light */}
      <pointLight position={[0, 0.5, 0]} intensity={1.0} color="#6600ff" distance={18} />
    </group>
  );
}

// ─── Wizard Academy Modules ───────────────────────────────────────────────────

function MagicPillar({ x, z, height = 3 }: { x: number; z: number; height?: number }) {
  const matRef = useRef<THREE.MeshStandardMaterial>(null!);
  useFrame(({ clock }) => {
    if (matRef.current) {
      matRef.current.emissiveIntensity = 0.3 + Math.sin(clock.elapsedTime * 1.8 + x) * 0.15;
    }
  });
  return (
    <group position={[x, 0, z]}>
      <mesh position={[0, height / 2, 0]} castShadow>
        <cylinderGeometry args={[0.25, 0.3, height, 8]} />
        <meshStandardMaterial ref={matRef} color="#3a3055" roughness={0.6} metalness={0.2}
          emissive="#8866cc" emissiveIntensity={0.3} />
      </mesh>
      <mesh position={[0, height + 0.15, 0]}>
        <sphereGeometry args={[0.22, 8, 6]} />
        <meshStandardMaterial color="#aa88ff" emissive="#aa88ff" emissiveIntensity={0.8} roughness={0} />
      </mesh>
    </group>
  );
}

function AcademyCourtyardModule({ position, rotation }: ModuleProps) {
  return (
    <group position={position} rotation={rotation}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[22, 22]} />
        <meshStandardMaterial color="#2a2840" roughness={0.9} />
      </mesh>
      {/* Stone tile pattern */}
      {[-8, -4, 0, 4, 8].map((x) =>
        [-8, -4, 0, 4, 8].map((z, j) => (
          <mesh key={`${x}-${j}`} rotation={[-Math.PI / 2, 0, 0]} position={[x, 0.002, z]} receiveShadow>
            <planeGeometry args={[3.6, 3.6]} />
            <meshStandardMaterial color={Math.abs(x + z) % 8 === 0 ? '#353255' : '#2e2b4a'} roughness={0.8} />
          </mesh>
        ))
      )}
      {/* Corner pillars */}
      {[[-8, -8], [8, -8], [-8, 8], [8, 8]].map(([x, z], i) => (
        <MagicPillar key={i} x={x} z={z} height={5} />
      ))}
      {/* Central fountain base */}
      <mesh position={[0, 0.2, 0]} castShadow>
        <cylinderGeometry args={[1.8, 2.0, 0.4, 16]} />
        <meshStandardMaterial color="#3d3b5a" roughness={0.7} />
      </mesh>
      <mesh position={[0, 0.6, 0]}>
        <cylinderGeometry args={[0.2, 0.2, 0.8, 8]} />
        <meshStandardMaterial color="#9977cc" emissive="#9977cc" emissiveIntensity={0.6} roughness={0} />
      </mesh>
      <pointLight position={[0, 1.5, 0]} intensity={1.2} color="#aa66ff" distance={14} />
    </group>
  );
}

function AcademyHallwayModule({ position, rotation }: ModuleProps) {
  return (
    <group position={position} rotation={rotation}>
      {/* Stone floor */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[7, 22]} />
        <meshStandardMaterial color="#282535" roughness={0.9} />
      </mesh>
      {/* Left wall */}
      <mesh position={[-3.4, 3.5, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.5, 7, 22]} />
        <meshStandardMaterial color="#2d2b42" roughness={0.85} />
      </mesh>
      {/* Right wall */}
      <mesh position={[3.4, 3.5, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.5, 7, 22]} />
        <meshStandardMaterial color="#2d2b42" roughness={0.85} />
      </mesh>
      {/* Arched ceiling hint */}
      <mesh position={[0, 6.8, 0]} receiveShadow>
        <boxGeometry args={[7, 0.4, 22]} />
        <meshStandardMaterial color="#252332" roughness={0.9} />
      </mesh>
      {/* Wall torch pairs */}
      {[-8, -2, 4].map((z, i) => (
        <group key={i}>
          <mesh position={[-2.9, 3.5, z]}>
            <cylinderGeometry args={[0.06, 0.06, 0.7, 6]} />
            <meshStandardMaterial color="#553311" roughness={0.8} />
          </mesh>
          <pointLight position={[-2.9, 3.8, z]} intensity={0.6} color="#ff8822" distance={5} />
          <mesh position={[2.9, 3.5, z]}>
            <cylinderGeometry args={[0.06, 0.06, 0.7, 6]} />
            <meshStandardMaterial color="#553311" roughness={0.8} />
          </mesh>
          <pointLight position={[2.9, 3.8, z]} intensity={0.6} color="#ff8822" distance={5} />
        </group>
      ))}
    </group>
  );
}

function AcademyLibraryModule({ position, rotation }: ModuleProps) {
  return (
    <group position={position} rotation={rotation}>
      {/* Floor */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[16, 16]} />
        <meshStandardMaterial color="#22203a" roughness={0.9} />
      </mesh>
      {/* Walls */}
      {[[-7.8, 3, 0, 0.4, 6, 16], [7.8, 3, 0, 0.4, 6, 16], [0, 3, -7.8, 16, 6, 0.4]].map(([x, y, z, w, h, d], i) => (
        <mesh key={i} position={[x, y, z]} castShadow>
          <boxGeometry args={[w as number, h as number, d as number]} />
          <meshStandardMaterial color="#1e1c30" roughness={0.85} />
        </mesh>
      ))}
      {/* Bookshelves against back wall */}
      {[-5, -1, 3].map((x, i) => (
        <group key={i} position={[x, 1.5, -6.5]}>
          <mesh castShadow>
            <boxGeometry args={[3, 3, 0.5]} />
            <meshStandardMaterial color="#3a2a18" roughness={0.9} />
          </mesh>
          {[0.6, 1.2, 1.8, 2.4].map((y, j) => (
            <mesh key={j} position={[0, y - 1.5 + 0.15, 0.25]} castShadow>
              <boxGeometry args={[2.6, 0.55, 0.35]} />
              <meshStandardMaterial color={['#8b2020', '#1a3a2a', '#2a2a6a', '#5a3a10'][j % 4]} roughness={0.7} />
            </mesh>
          ))}
        </group>
      ))}
      {/* Glowing orb in center */}
      <mesh position={[0, 3.5, 0]}>
        <sphereGeometry args={[0.4, 12, 10]} />
        <meshStandardMaterial color="#cc88ff" emissive="#cc88ff" emissiveIntensity={1.2} roughness={0} />
      </mesh>
      <pointLight position={[0, 3.5, 0]} intensity={1.5} color="#bb77ff" distance={12} />
    </group>
  );
}

function AcademyTowerModule({ position, rotation }: ModuleProps) {
  return (
    <group position={position} rotation={rotation}>
      {/* Base platform */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[5, 16]} />
        <meshStandardMaterial color="#28253c" roughness={0.9} />
      </mesh>
      {/* Tower cylinder */}
      <mesh position={[0, 6, 0]} castShadow>
        <cylinderGeometry args={[2.8, 3.2, 12, 12]} />
        <meshStandardMaterial color="#25223a" roughness={0.7} metalness={0.1} />
      </mesh>
      {/* Conical cap */}
      <mesh position={[0, 12.5, 0]} castShadow>
        <coneGeometry args={[3.0, 3, 12]} />
        <meshStandardMaterial color="#1a1828" roughness={0.6} metalness={0.2} />
      </mesh>
      {/* Beacon at peak */}
      <mesh position={[0, 14.5, 0]}>
        <sphereGeometry args={[0.35, 8, 6]} />
        <meshStandardMaterial color="#ffcc00" emissive="#ffcc00" emissiveIntensity={2.0} roughness={0} />
      </mesh>
      <pointLight position={[0, 14.5, 0]} intensity={3} color="#ffdd44" distance={30} />
      {/* Window slits */}
      {[0, 120, 240].map((deg, i) => {
        const rad = (deg * Math.PI) / 180;
        return (
          <mesh key={i} position={[Math.sin(rad) * 2.85, 7, Math.cos(rad) * 2.85]}
            rotation={[0, -rad, 0]}>
            <boxGeometry args={[0.3, 1.2, 0.1]} />
            <meshStandardMaterial color="#aa88ff" emissive="#aa88ff" emissiveIntensity={0.7} roughness={0} />
          </mesh>
        );
      })}
    </group>
  );
}

function AcademyGardenModule({ position, rotation }: ModuleProps) {
  return (
    <group position={position} rotation={rotation}>
      {/* Ground */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[16, 16]} />
        <meshStandardMaterial color="#1e2a1e" roughness={1} />
      </mesh>

      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.003, 0]} receiveShadow>
        <planeGeometry args={[1.5, 16]} />
        <meshStandardMaterial color="#2a2a1a" roughness={1} />
      </mesh>

      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.003, 0]} receiveShadow>
        <planeGeometry args={[16, 1.5]} />
        <meshStandardMaterial color="#2a2a1a" roughness={1} />
      </mesh>

      {/* Glowing herb patches */}
      {[
        [-4, -4],
        [4, -4],
        [-4, 4],
        [4, 4],
      ].map(([x, z], i) => (
        <group key={i} position={[x, 0, z]}>
          <mesh rotation={[-Math.PI / 2, 0, 0]}>
            <circleGeometry args={[1.8, 10]} />
            <meshStandardMaterial color="#1a3a1a" roughness={1} />
          </mesh>
          {[0, 1, 2, 3, 4].map((j) => {
            const a = (j / 5) * Math.PI * 2;
            return (
              <mesh key={j} position={[Math.cos(a) * 1.0, 0.25, Math.sin(a) * 1.0]}>
                <sphereGeometry args={[0.12, 6, 4]} />
                <meshStandardMaterial
                  color="#44ff88"
                  emissive="#44ff88"
                  emissiveIntensity={0.6}
                  roughness={0}
                />
              </mesh>
            );
          })}
        </group>
      ))}

      {/* Central stone marker */}
      <mesh position={[0, 0.5, 0]} castShadow>
        <cylinderGeometry args={[0.3, 0.4, 1.0, 8]} />
        <meshStandardMaterial color="#6a6a9a" roughness={0.7} metalness={0.1} />
      </mesh>
    </group>
  );
}

// ─── Extended Forest Modules ──────────────────────────────────────────────────

function ForestGroveModule({ position, rotation }: ModuleProps) {
  return (
    <group position={position} rotation={rotation}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[16, 16]} />
        <meshStandardMaterial color="#162a1e" roughness={1} />
      </mesh>
      <TreeGroup count={22} spread={7} baseY={0} trunkColor="#2a1505" leafColor="#1a4822" />
      {/* Giant mushrooms */}
      {[[-3, 2], [4, -3], [-2, -4]].map(([x, z], i) => (
        <group key={i} position={[x, 0, z]}>
          <mesh position={[0, 0.6, 0]} castShadow>
            <cylinderGeometry args={[0.2, 0.25, 1.2, 6]} />
            <meshStandardMaterial color="#ddccff" roughness={0.7} />
          </mesh>
          <mesh position={[0, 1.4, 0]} castShadow>
            <sphereGeometry args={[0.9, 10, 6]} />
            <meshStandardMaterial color="#cc44ff" emissive="#cc44ff" emissiveIntensity={0.5} roughness={0.3} />
          </mesh>
          <pointLight position={[x, 1.6, z]} intensity={0.5} color="#cc44ff" distance={4} />
        </group>
      ))}
    </group>
  );
}

function ForestRuinsModule({ position, rotation }: ModuleProps) {
  return (
    <group position={position} rotation={rotation}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[14, 14]} />
        <meshStandardMaterial color="#1e2a1a" roughness={1} />
      </mesh>
      {/* Crumbled stone columns */}
      {[[-4, -3], [4, -3], [-3, 3], [3, 3]].map(([x, z], i) => {
        const h = [2.5, 1.8, 3.2, 2.0][i];
        return (
          <mesh key={i} position={[x, h / 2, z]} castShadow>
            <cylinderGeometry args={[0.35, 0.4, h, 8]} />
            <meshStandardMaterial color="#7a7a6a" roughness={0.9} />
          </mesh>
        );
      })}
      {/* Fallen column segment */}
      <mesh position={[0, 0.2, -1]} rotation={[0, 0.8, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.38, 0.38, 2.5, 8]} />
        <meshStandardMaterial color="#707060" roughness={0.9} />
      </mesh>
      {/* Rune glow from ground */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 0]}>
        <circleGeometry args={[2, 16]} />
        <meshStandardMaterial color="#4488ff" emissive="#4488ff" emissiveIntensity={0.4} transparent opacity={0.5} roughness={1} />
      </mesh>
      <pointLight position={[0, 0.5, 0]} intensity={0.8} color="#4488ff" distance={8} />
      <TreeGroup count={8} spread={6} baseY={0} trunkColor="#2a1505" leafColor="#1a3a20" />
    </group>
  );
}

// ─── Extended Castle Modules ──────────────────────────────────────────────────

function CastleLibraryModule({ position, rotation }: ModuleProps) {
  return (
    <group position={position} rotation={rotation}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[12, 14]} />
        <meshStandardMaterial color="#2a2218" roughness={0.9} />
      </mesh>
      {[[-5.8, 3, 0, 0.4, 6, 14], [5.8, 3, 0, 0.4, 6, 14], [0, 3, -6.8, 12, 6, 0.4]].map(([x, y, z, w, h, d], i) => (
        <mesh key={i} position={[x, y, z]} castShadow>
          <boxGeometry args={[w as number, h as number, d as number]} />
          <meshStandardMaterial color="#2e261a" roughness={0.85} />
        </mesh>
      ))}
      {/* Stone shelf units */}
      {[-4, 0, 4].map((x, i) => (
        <group key={i} position={[x, 1.5, -5.5]}>
          <mesh castShadow>
            <boxGeometry args={[3, 3, 0.5]} />
            <meshStandardMaterial color="#3a2a18" roughness={0.9} />
          </mesh>
          {[0, 1, 2].map((row) => (
            <mesh key={row} position={[0, row * 0.9 - 0.9, 0.28]} castShadow>
              <boxGeometry args={[2.6, 0.7, 0.3]} />
              <meshStandardMaterial color={['#4a200a', '#1a2a0a', '#0a1a3a'][row]} roughness={0.7} />
            </mesh>
          ))}
        </group>
      ))}
      {/* Candle chandelier */}
      {[-2, 0, 2].map((x, i) => (
        <group key={i} position={[x, 4.5, 0]}>
          <mesh>
            <sphereGeometry args={[0.12, 6, 4]} />
            <meshStandardMaterial color="#ffdd88" emissive="#ffdd88" emissiveIntensity={1.5} roughness={0} />
          </mesh>
          <pointLight intensity={0.5} color="#ffcc44" distance={6} />
        </group>
      ))}
    </group>
  );
}

function CastleGardenModule({ position, rotation }: ModuleProps) {
  return (
    <group position={position} rotation={rotation}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[18, 18]} />
        <meshStandardMaterial color="#1e2e12" roughness={1} />
      </mesh>
      {/* Stone perimeter wall stubs */}
      {[[-8.5, 0, 0, 0.5, 2, 18], [8.5, 0, 0, 0.5, 2, 18], [0, 0, -8.5, 18, 2, 0.5]].map(([x, y, z, w, h, d], i) => (
        <mesh key={i} position={[x, h / 2, z]} castShadow>
          <boxGeometry args={[w as number, h as number, d as number]} />
          <meshStandardMaterial color="#6e6050" roughness={0.9} />
        </mesh>
      ))}
      {/* Hedge rows */}
      {[[-4, -2], [4, -2], [-4, 3], [4, 3]].map(([x, z], i) => (
        <mesh key={i} position={[x, 0.75, z]} castShadow>
          <boxGeometry args={[2, 1.5, 5]} />
          <meshStandardMaterial color="#1a3a12" roughness={1} />
        </mesh>
      ))}
      {/* Stone fountain */}
      <mesh position={[0, 0.3, 0]} castShadow>
        <cylinderGeometry args={[1.5, 1.8, 0.6, 12]} />
        <meshStandardMaterial color="#7a6a50" roughness={0.8} />
      </mesh>
      <mesh position={[0, 1.0, 0]}>
        <cylinderGeometry args={[0.18, 0.18, 0.8, 8]} />
        <meshStandardMaterial color="#8a7a60" roughness={0.7} />
      </mesh>
      <pointLight position={[0, 0.8, 0]} intensity={0.6} color="#88bbff" distance={8} />
    </group>
  );
}

// ─── Extended City Modules ────────────────────────────────────────────────────

function CityMarketModule({ position, rotation }: ModuleProps) {
  return (
    <group position={position} rotation={rotation}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[20, 20]} />
        <meshStandardMaterial color="#0d0d1e" roughness={0.5} metalness={0.2} />
      </mesh>
      {/* Stall awnings */}
      {[[-6, -5], [0, -5], [6, -5], [-6, 5], [0, 5]].map(([x, z], i) => (
        <group key={i} position={[x, 2.5, z]}>
          <mesh castShadow>
            <boxGeometry args={[3, 0.15, 2]} />
            <meshStandardMaterial color={['#cc0044', '#0044cc', '#44cc00', '#cc4400', '#8800cc'][i % 5]}
              emissive={['#cc0044', '#0044cc', '#44cc00', '#cc4400', '#8800cc'][i % 5]}
              emissiveIntensity={0.4} roughness={0.5} />
          </mesh>
          {/* Counter */}
          <mesh position={[0, -1.3, 0.8]} castShadow>
            <boxGeometry args={[2.8, 1.0, 0.3]} />
            <meshStandardMaterial color="#1a1a2e" roughness={0.7} metalness={0.3} />
          </mesh>
          <pointLight position={[0, 0, 0]} intensity={0.7} color={['#ff2266', '#2266ff', '#66ff22', '#ff6622', '#aa22ff'][i % 5]} distance={5} />
        </group>
      ))}
      {/* Overhead light strings */}
      {[-7, -3, 1, 5].map((z, i) => (
        <mesh key={i} position={[0, 4.5, z]}>
          <boxGeometry args={[20, 0.04, 0.04]} />
          <meshStandardMaterial color="#ffee88" emissive="#ffee88" emissiveIntensity={0.6} roughness={0} />
        </mesh>
      ))}
    </group>
  );
}

function CitySubwayModule({ position, rotation }: ModuleProps) {
  return (
    <group position={position} rotation={rotation}>
      {/* Platform floor */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[10, 20]} />
        <meshStandardMaterial color="#0a0a15" roughness={0.4} metalness={0.3} />
      </mesh>
      {/* Tile strip */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.003, 0]} receiveShadow>
        <planeGeometry args={[5, 20]} />
        <meshStandardMaterial color="#111122" roughness={0.3} metalness={0.4} />
      </mesh>
      {/* Side walls */}
      {[[-4.8, 2.5, 0, 0.4, 5, 20], [4.8, 2.5, 0, 0.4, 5, 20]].map(([x, y, z, w, h, d], i) => (
        <mesh key={i} position={[x, y, z]} castShadow>
          <boxGeometry args={[w as number, h as number, d as number]} />
          <meshStandardMaterial color="#0d0d20" roughness={0.5} metalness={0.3} />
        </mesh>
      ))}
      {/* Overhead tube lighting */}
      {[-7, -3, 1, 5].map((z, i) => (
        <group key={i} position={[0, 4.5, z]}>
          <mesh>
            <boxGeometry args={[8, 0.2, 0.4]} />
            <meshStandardMaterial color="#4466ff" emissive="#4466ff" emissiveIntensity={1.0} roughness={0} />
          </mesh>
          <pointLight intensity={0.8} color="#4466ff" distance={7} />
        </group>
      ))}
      {/* Platform edge warning strip */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 0]}>
        <planeGeometry args={[0.4, 20]} />
        <meshStandardMaterial color="#ffcc00" emissive="#ffcc00" emissiveIntensity={0.5} roughness={1} />
      </mesh>
    </group>
  );
}

// ─── Extended Props ───────────────────────────────────────────────────────────

function GlowingMushroomProp({ position }: { position: [number, number, number] }) {
  const matRef = useRef<THREE.MeshStandardMaterial>(null!);
  useFrame(({ clock }) => {
    if (matRef.current) {
      matRef.current.emissiveIntensity = 0.5 + Math.sin(clock.elapsedTime * 2.1 + position[0]) * 0.3;
    }
  });
  return (
    <group position={position}>
      <mesh position={[0, 0.55, 0]} castShadow>
        <cylinderGeometry args={[0.12, 0.15, 1.1, 6]} />
        <meshStandardMaterial color="#ddccff" roughness={0.6} />
      </mesh>
      <mesh position={[0, 1.25, 0]} castShadow>
        <sphereGeometry args={[0.52, 10, 6]} />
        <meshStandardMaterial ref={matRef} color="#bb44ee" emissive="#bb44ee" emissiveIntensity={0.5} roughness={0.2} />
      </mesh>
      <pointLight position={[0, 1.25, 0]} intensity={0.5} color="#cc44ff" distance={3} />
    </group>
  );
}

function AncientTomeProp({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      <mesh position={[0, 0.15, 0]} rotation={[0, 0.4, 0]} castShadow>
        <boxGeometry args={[0.8, 0.28, 1.2]} />
        <meshStandardMaterial color="#8b5e2a" roughness={0.8} />
      </mesh>
      {/* Pages visible edge */}
      <mesh position={[0.38, 0.15, 0]} rotation={[0, 0.4, 0]} castShadow>
        <boxGeometry args={[0.05, 0.22, 1.1]} />
        <meshStandardMaterial color="#e8e0d0" roughness={0.9} />
      </mesh>
      {/* Glowing rune on cover */}
      <mesh position={[0, 0.3, 0]}>
        <circleGeometry args={[0.2, 8]} />
        <meshStandardMaterial color="#88aaff" emissive="#88aaff" emissiveIntensity={0.8} roughness={0} />
      </mesh>
    </group>
  );
}

function MagicCrystalProp({ position }: { position: [number, number, number] }) {
  const groupRef = useRef<THREE.Group>(null!);
  const matRef = useRef<THREE.MeshStandardMaterial>(null!);
  useFrame(({ clock }) => {
    if (groupRef.current) {
      groupRef.current.rotation.y = clock.elapsedTime * 0.8;
    }
    if (matRef.current) {
      matRef.current.emissiveIntensity = 0.8 + Math.sin(clock.elapsedTime * 3.0) * 0.3;
    }
  });
  return (
    <group position={position}>
      {/* Base */}
      <mesh position={[0, 0.15, 0]} castShadow>
        <cylinderGeometry args={[0.3, 0.35, 0.3, 6]} />
        <meshStandardMaterial color="#555566" roughness={0.7} metalness={0.3} />
      </mesh>
      <group ref={groupRef} position={[0, 1.0, 0]}>
        <mesh castShadow>
          <octahedronGeometry args={[0.55]} />
          <meshStandardMaterial ref={matRef} color="#88ffcc" emissive="#88ffcc" emissiveIntensity={0.8}
            roughness={0} metalness={0.1} transparent opacity={0.85} />
        </mesh>
      </group>
      <pointLight position={[0, 1.0, 0]} intensity={0.8} color="#88ffcc" distance={5} />
    </group>
  );
}

function StoneFountainProp({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      <mesh position={[0, 0.25, 0]} castShadow>
        <cylinderGeometry args={[1.4, 1.6, 0.5, 12]} />
        <meshStandardMaterial color="#8a7a60" roughness={0.85} />
      </mesh>
      <mesh position={[0, 0.8, 0]} castShadow>
        <cylinderGeometry args={[0.15, 0.15, 0.7, 8]} />
        <meshStandardMaterial color="#9a8a70" roughness={0.8} />
      </mesh>
      {/* Water surface in basin */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.52, 0]}>
        <circleGeometry args={[1.2, 12]} />
        <meshStandardMaterial color="#88bbff" emissive="#88bbff" emissiveIntensity={0.3} roughness={0} transparent opacity={0.7} />
      </mesh>
      <pointLight position={[0, 0.6, 0]} intensity={0.5} color="#88ccff" distance={4} />
    </group>
  );
}

function VendorStallProp({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      {/* Counter */}
      <mesh position={[0, 0.5, 0]} castShadow>
        <boxGeometry args={[2.5, 1.0, 0.8]} />
        <meshStandardMaterial color="#1a1a2e" roughness={0.7} metalness={0.3} />
      </mesh>
      {/* Awning */}
      <mesh position={[0, 1.3, -0.1]} castShadow>
        <boxGeometry args={[2.8, 0.1, 1.2]} />
        <meshStandardMaterial color="#cc2244" emissive="#cc2244" emissiveIntensity={0.3} roughness={0.5} />
      </mesh>
      {/* Posts */}
      {[-1.2, 1.2].map((x, i) => (
        <mesh key={i} position={[x, 0.7, -0.6]} castShadow>
          <cylinderGeometry args={[0.04, 0.04, 1.4, 6]} />
          <meshStandardMaterial color="#2a2a3a" roughness={0.6} metalness={0.5} />
        </mesh>
      ))}
      <pointLight position={[0, 1.3, 0]} intensity={0.5} color="#ff4466" distance={4} />
    </group>
  );
}

function CrystalOrbProp({ position }: { position: [number, number, number] }) {
  const matRef = useRef<THREE.MeshStandardMaterial>(null!);
  useFrame(({ clock }) => {
    if (matRef.current) {
      matRef.current.emissiveIntensity = 1.0 + Math.sin(clock.elapsedTime * 1.5) * 0.5;
    }
  });
  return (
    <group position={position}>
      {/* Pedestal */}
      <mesh position={[0, 0.3, 0]} castShadow>
        <cylinderGeometry args={[0.2, 0.28, 0.6, 8]} />
        <meshStandardMaterial color="#3a3060" roughness={0.5} metalness={0.4} />
      </mesh>
      {/* The orb */}
      <mesh position={[0, 0.85, 0]}>
        <sphereGeometry args={[0.38, 14, 10]} />
        <meshStandardMaterial ref={matRef} color="#dd88ff" emissive="#dd88ff" emissiveIntensity={1.0}
          roughness={0} metalness={0.1} transparent opacity={0.9} />
      </mesh>
      <pointLight position={[0, 0.85, 0]} intensity={1.0} color="#cc66ff" distance={5} />
    </group>
  );
}

function BarrelProp({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      {/* Barrel body */}
      <mesh position={[0, 0.4, 0]} castShadow>
        <cylinderGeometry args={[0.32, 0.28, 0.8, 12]} />
        <meshStandardMaterial color="#6b4226" roughness={0.9} />
      </mesh>
      {/* Top rim */}
      <mesh position={[0, 0.8, 0]} castShadow>
        <cylinderGeometry args={[0.33, 0.33, 0.04, 12]} />
        <meshStandardMaterial color="#4a3520" roughness={0.7} metalness={0.2} />
      </mesh>
      {/* Metal band */}
      <mesh position={[0, 0.5, 0]}>
        <cylinderGeometry args={[0.34, 0.34, 0.04, 12]} />
        <meshStandardMaterial color="#555" roughness={0.5} metalness={0.5} />
      </mesh>
      <mesh position={[0, 0.3, 0]}>
        <cylinderGeometry args={[0.32, 0.32, 0.04, 12]} />
        <meshStandardMaterial color="#555" roughness={0.5} metalness={0.5} />
      </mesh>
    </group>
  );
}

function BenchProp({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      {/* Seat plank */}
      <mesh position={[0, 0.4, 0]} castShadow>
        <boxGeometry args={[1.2, 0.06, 0.35]} />
        <meshStandardMaterial color="#8b6b42" roughness={0.85} />
      </mesh>
      {/* Left legs */}
      <mesh position={[-0.45, 0.2, -0.12]} castShadow>
        <boxGeometry args={[0.06, 0.4, 0.06]} />
        <meshStandardMaterial color="#6b4e30" roughness={0.9} />
      </mesh>
      <mesh position={[-0.45, 0.2, 0.12]} castShadow>
        <boxGeometry args={[0.06, 0.4, 0.06]} />
        <meshStandardMaterial color="#6b4e30" roughness={0.9} />
      </mesh>
      {/* Right legs */}
      <mesh position={[0.45, 0.2, -0.12]} castShadow>
        <boxGeometry args={[0.06, 0.4, 0.06]} />
        <meshStandardMaterial color="#6b4e30" roughness={0.9} />
      </mesh>
      <mesh position={[0.45, 0.2, 0.12]} castShadow>
        <boxGeometry args={[0.06, 0.4, 0.06]} />
        <meshStandardMaterial color="#6b4e30" roughness={0.9} />
      </mesh>
      {/* Backrest */}
      <mesh position={[0, 0.65, -0.15]} castShadow>
        <boxGeometry args={[1.2, 0.45, 0.04]} />
        <meshStandardMaterial color="#8b6b42" roughness={0.85} />
      </mesh>
    </group>
  );
}

function CampfireProp({ position }: { position: [number, number, number] }) {
  const flameRef = useRef<THREE.Mesh>(null);

  useFrame(({ clock }) => {
    if (flameRef.current) {
      const t = clock.elapsedTime;
      flameRef.current.scale.y = 0.8 + Math.sin(t * 7.2) * 0.25 + Math.sin(t * 11.5) * 0.1;
      flameRef.current.scale.x = 0.9 + Math.sin(t * 5.3) * 0.15;
    }
  });

  return (
    <group position={position}>
      {/* Stone ring */}
      {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => {
        const a = (i / 8) * Math.PI * 2;
        return (
          <mesh key={i} position={[Math.cos(a) * 0.4, 0.08, Math.sin(a) * 0.4]} castShadow>
            <icosahedronGeometry args={[0.1, 0]} />
            <meshStandardMaterial color="#666" roughness={0.95} />
          </mesh>
        );
      })}
      {/* Logs */}
      <mesh position={[0, 0.08, 0]} rotation={[0, 0, Math.PI / 6]} castShadow>
        <cylinderGeometry args={[0.05, 0.06, 0.5, 6]} />
        <meshStandardMaterial color="#3b2107" roughness={0.95} />
      </mesh>
      <mesh position={[0, 0.08, 0]} rotation={[0, Math.PI / 3, -Math.PI / 6]} castShadow>
        <cylinderGeometry args={[0.05, 0.06, 0.5, 6]} />
        <meshStandardMaterial color="#3b2107" roughness={0.95} />
      </mesh>
      {/* Flame */}
      <mesh ref={flameRef} position={[0, 0.3, 0]}>
        <coneGeometry args={[0.15, 0.4, 8]} />
        <meshStandardMaterial color="#ff6600" emissive="#ff4400" emissiveIntensity={2} transparent opacity={0.8} />
      </mesh>
      <pointLight position={[0, 0.4, 0]} intensity={2.5} color="#ff8833" distance={8} />
    </group>
  );
}

function RackProp({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      {/* Frame uprights */}
      <mesh position={[-0.3, 0.75, 0]} castShadow>
        <boxGeometry args={[0.05, 1.5, 0.05]} />
        <meshStandardMaterial color="#6b4e30" roughness={0.9} />
      </mesh>
      <mesh position={[0.3, 0.75, 0]} castShadow>
        <boxGeometry args={[0.05, 1.5, 0.05]} />
        <meshStandardMaterial color="#6b4e30" roughness={0.9} />
      </mesh>
      {/* Shelves */}
      {[0.3, 0.7, 1.1].map((y, i) => (
        <mesh key={i} position={[0, y, 0]} castShadow>
          <boxGeometry args={[0.65, 0.04, 0.2]} />
          <meshStandardMaterial color="#8b6b42" roughness={0.85} />
        </mesh>
      ))}
      {/* Scroll items on shelves */}
      {[0.38, 0.78].map((y, i) => (
        <mesh key={`scroll-${i}`} position={[0.05, y, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.03, 0.03, 0.2, 6]} />
          <meshStandardMaterial color="#d4c8a0" roughness={0.7} />
        </mesh>
      ))}
    </group>
  );
}

function PillarProp({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      {/* Base */}
      <mesh position={[0, 0.1, 0]} castShadow>
        <cylinderGeometry args={[0.35, 0.4, 0.2, 10]} />
        <meshStandardMaterial color="#8a8a8a" roughness={0.85} />
      </mesh>
      {/* Column */}
      <mesh position={[0, 1.5, 0]} castShadow>
        <cylinderGeometry args={[0.22, 0.26, 2.8, 10]} />
        <meshStandardMaterial color="#999" roughness={0.8} />
      </mesh>
      {/* Capital */}
      <mesh position={[0, 2.95, 0]} castShadow>
        <cylinderGeometry args={[0.35, 0.24, 0.15, 10]} />
        <meshStandardMaterial color="#8a8a8a" roughness={0.85} />
      </mesh>
    </group>
  );
}

function PedestalProp({ position }: { position: [number, number, number] }) {
  const glowRef = useRef<THREE.PointLight>(null);

  useFrame(({ clock }) => {
    if (glowRef.current) {
      glowRef.current.intensity = 1.2 + Math.sin(clock.elapsedTime * 1.8) * 0.4;
    }
  });

  return (
    <group position={position}>
      {/* Base */}
      <mesh position={[0, 0.12, 0]} castShadow>
        <cylinderGeometry args={[0.35, 0.4, 0.24, 8]} />
        <meshStandardMaterial color="#3a3060" roughness={0.6} metalness={0.3} />
      </mesh>
      {/* Column */}
      <mesh position={[0, 0.6, 0]} castShadow>
        <cylinderGeometry args={[0.18, 0.3, 0.8, 8]} />
        <meshStandardMaterial color="#4a4078" roughness={0.5} metalness={0.3} />
      </mesh>
      {/* Top plate */}
      <mesh position={[0, 1.05, 0]} castShadow>
        <cylinderGeometry args={[0.28, 0.2, 0.1, 8]} />
        <meshStandardMaterial color="#5a50a0" emissive="#6644cc" emissiveIntensity={0.4} roughness={0.3} />
      </mesh>
      <pointLight ref={glowRef} position={[0, 1.2, 0]} intensity={1.2} color="#7755dd" distance={5} />
    </group>
  );
}

function BrazierProp({ position }: { position: [number, number, number] }) {
  const flameRef = useRef<THREE.Mesh>(null);

  useFrame(({ clock }) => {
    if (flameRef.current) {
      const t = clock.elapsedTime;
      flameRef.current.scale.y = 0.85 + Math.sin(t * 6.5) * 0.2;
      flameRef.current.scale.x = 0.9 + Math.sin(t * 4.8) * 0.12;
    }
  });

  return (
    <group position={position}>
      {/* Stand legs */}
      {[0, 1, 2].map((i) => {
        const a = (i / 3) * Math.PI * 2;
        return (
          <mesh key={i} position={[Math.cos(a) * 0.18, 0.3, Math.sin(a) * 0.18]} castShadow>
            <boxGeometry args={[0.04, 0.6, 0.04]} />
            <meshStandardMaterial color="#444" roughness={0.6} metalness={0.6} />
          </mesh>
        );
      })}
      {/* Bowl */}
      <mesh position={[0, 0.6, 0]} castShadow>
        <cylinderGeometry args={[0.3, 0.15, 0.25, 10]} />
        <meshStandardMaterial color="#3a3a3a" roughness={0.5} metalness={0.7} />
      </mesh>
      {/* Flame */}
      <mesh ref={flameRef} position={[0, 0.9, 0]}>
        <coneGeometry args={[0.12, 0.35, 8]} />
        <meshStandardMaterial color="#ff5500" emissive="#ff3300" emissiveIntensity={2} transparent opacity={0.8} />
      </mesh>
      <pointLight position={[0, 0.9, 0]} intensity={2} color="#ff7733" distance={7} />
    </group>
  );
}

function BasketProp({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      {/* Basket body */}
      <mesh position={[0, 0.15, 0]} castShadow>
        <cylinderGeometry args={[0.2, 0.15, 0.3, 10]} />
        <meshStandardMaterial color="#b8954a" roughness={0.9} />
      </mesh>
      {/* Rim */}
      <mesh position={[0, 0.3, 0]}>
        <cylinderGeometry args={[0.22, 0.22, 0.04, 10]} />
        <meshStandardMaterial color="#a0803a" roughness={0.85} />
      </mesh>
      {/* Herb tufts */}
      <mesh position={[0.05, 0.35, 0.02]}>
        <sphereGeometry args={[0.08, 6, 5]} />
        <meshStandardMaterial color="#3a7a3a" roughness={0.9} />
      </mesh>
      <mesh position={[-0.06, 0.33, -0.04]}>
        <sphereGeometry args={[0.06, 6, 5]} />
        <meshStandardMaterial color="#4a8a40" roughness={0.9} />
      </mesh>
    </group>
  );
}

function ChestProp({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      {/* Body */}
      <mesh position={[0, 0.2, 0]} castShadow>
        <boxGeometry args={[0.6, 0.35, 0.4]} />
        <meshStandardMaterial color="#6b4226" roughness={0.85} />
      </mesh>
      {/* Lid (slightly arched via cylinder) */}
      <mesh position={[0, 0.42, 0]} castShadow>
        <boxGeometry args={[0.62, 0.1, 0.42]} />
        <meshStandardMaterial color="#7a4e2e" roughness={0.8} />
      </mesh>
      {/* Metal clasp */}
      <mesh position={[0, 0.3, 0.21]}>
        <boxGeometry args={[0.1, 0.12, 0.02]} />
        <meshStandardMaterial color="#c8a84a" roughness={0.4} metalness={0.6} />
      </mesh>
      {/* Metal bands */}
      <mesh position={[-0.2, 0.2, 0]}>
        <boxGeometry args={[0.03, 0.36, 0.42]} />
        <meshStandardMaterial color="#555" roughness={0.5} metalness={0.5} />
      </mesh>
      <mesh position={[0.2, 0.2, 0]}>
        <boxGeometry args={[0.03, 0.36, 0.42]} />
        <meshStandardMaterial color="#555" roughness={0.5} metalness={0.5} />
      </mesh>
    </group>
  );
}

function CrateProp({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      {/* Main box */}
      <mesh position={[0, 0.25, 0]} castShadow>
        <boxGeometry args={[0.5, 0.5, 0.5]} />
        <meshStandardMaterial color="#9a7a4a" roughness={0.9} />
      </mesh>
      {/* Cross slats */}
      <mesh position={[0, 0.25, 0.26]}>
        <boxGeometry args={[0.48, 0.04, 0.02]} />
        <meshStandardMaterial color="#7a6030" roughness={0.85} />
      </mesh>
      <mesh position={[0, 0.25, -0.26]}>
        <boxGeometry args={[0.48, 0.04, 0.02]} />
        <meshStandardMaterial color="#7a6030" roughness={0.85} />
      </mesh>
      <mesh position={[0.26, 0.25, 0]}>
        <boxGeometry args={[0.02, 0.04, 0.48]} />
        <meshStandardMaterial color="#7a6030" roughness={0.85} />
      </mesh>
      <mesh position={[-0.26, 0.25, 0]}>
        <boxGeometry args={[0.02, 0.04, 0.48]} />
        <meshStandardMaterial color="#7a6030" roughness={0.85} />
      </mesh>
    </group>
  );
}

// ─── Legacy semantic registry (fallback only) ────────────────────────────────

const LEGACY_MODULE_COMPONENTS: Record<string, ComponentType<ModuleProps>> = {
  forest_path_A: ForestPathModule,
  forest_clearing_B: ForestClearingModule,
  forest_overlook_C: ForestOverlookModule,
  forest_grove_D: ForestGroveModule,
  forest_ruins_E: ForestRuinsModule,
  castle_courtyard_A: CastleCourtyardModule,
  castle_hallway_B: CastleHallwayModule,
  castle_tower_C: CastleTowerModule,
  castle_library_D: CastleLibraryModule,
  castle_garden_E: CastleGardenModule,
  city_plaza_A: CityPlazaModule,
  city_alley_B: CityAlleyModule,
  city_rooftop_C: CityRooftopModule,
  city_market_D: CityMarketModule,
  city_subway_E: CitySubwayModule,
  academy_courtyard_A: AcademyCourtyardModule,
  academy_hallway_B: AcademyHallwayModule,
  academy_library_C: AcademyLibraryModule,
  academy_tower_D: AcademyTowerModule,
  academy_garden_E: AcademyGardenModule,
};

function WorldModule({ mod }: { mod: ResolvedModule }) {
  const Component = LEGACY_MODULE_COMPONENTS[mod.module_id];

  if (!Component) {
    // Fallback: render a labeled box for unknown modules
    return (
      <mesh
        position={toXYZ(mod.transform.position)}
        rotation={toXYZ(mod.transform.rotation)}
        scale={toXYZ(mod.transform.scale)}
        castShadow
        receiveShadow
      >
        <boxGeometry args={[mod.size[0], mod.size[1], mod.size[2]]} />
        <meshStandardMaterial color={mod.color} roughness={0.8} metalness={0.1} transparent opacity={0.7} />
      </mesh>
    );
  }

  return (
    <Component
      position={toXYZ(mod.transform.position)}
      rotation={toXYZ(mod.transform.rotation)}
    />
  );
}

// ─── Prop Components ──────────────────────────────────────────────────────────

function LanternProp({ position }: { position: [number, number, number] }) {
  const groupRef = useRef<THREE.Group>(null);

  useFrame(({ clock }) => {
    if (groupRef.current) {
      groupRef.current.rotation.z = Math.sin(clock.elapsedTime * 0.8) * 0.08;
    }
  });

  return (
    <group ref={groupRef} position={position}>
      {/* Hanging wire */}
      <mesh position={[0, 0.4, 0]}>
        <cylinderGeometry args={[0.01, 0.01, 0.8, 4]} />
        <meshStandardMaterial color="#555" />
      </mesh>
      {/* Lantern body */}
      <mesh position={[0, 0, 0]} castShadow>
        <sphereGeometry args={[0.22, 10, 8]} />
        <meshStandardMaterial
          color="#ffd86b"
          emissive="#ffd86b"
          emissiveIntensity={1.2}
          roughness={0.2}
          transparent
          opacity={0.9}
        />
      </mesh>
      <pointLight position={[0, 0, 0]} intensity={1.5} color="#ffd86b" distance={5} />
    </group>
  );
}

function CampStoolProp({ position }: { position: [number, number, number] }) {
  const legPositions: [number, number, number][] = [
    [-0.18, -0.18, -0.18],
    [0.18, -0.18, -0.18],
    [-0.18, -0.18, 0.18],
    [0.18, -0.18, 0.18],
  ];

  return (
    <group position={position}>
      {/* Seat */}
      <mesh position={[0, 0.35, 0]} castShadow>
        <cylinderGeometry args={[0.25, 0.25, 0.06, 12]} />
        <meshStandardMaterial color="#8b5a3c" roughness={0.8} />
      </mesh>
      {/* Legs */}
      {legPositions.map((lp, i) => (
        <mesh key={i} position={[lp[0], lp[1] + 0.26, lp[2]]} castShadow>
          <cylinderGeometry args={[0.025, 0.025, 0.44, 5]} />
          <meshStandardMaterial color="#6b3e26" roughness={0.9} />
        </mesh>
      ))}
    </group>
  );
}

function RuneObeliskProp({ position }: { position: [number, number, number] }) {
  const meshRef = useRef<THREE.Mesh>(null);

  useFrame(({ clock }) => {
    if (meshRef.current) {
      meshRef.current.rotation.y = clock.elapsedTime * 0.3;
    }
  });

  return (
    <group position={position}>
      {/* Base */}
      <mesh position={[0, 0.15, 0]} castShadow>
        <boxGeometry args={[0.6, 0.3, 0.6]} />
        <meshStandardMaterial color="#3a3a4a" roughness={0.8} />
      </mesh>
      {/* Hexagonal prism body */}
      <mesh ref={meshRef} position={[0, 1.2, 0]} castShadow>
        <cylinderGeometry args={[0.22, 0.28, 2.1, 6]} />
        <meshStandardMaterial
          color="#1a1a4a"
          emissive="#3333cc"
          emissiveIntensity={0.6}
          roughness={0.4}
          metalness={0.3}
        />
      </mesh>
      {/* Tip */}
      <mesh position={[0, 2.4, 0]} castShadow>
        <cylinderGeometry args={[0, 0.22, 0.5, 6]} />
        <meshStandardMaterial color="#2222aa" emissive="#4444ff" emissiveIntensity={0.8} />
      </mesh>
      <pointLight position={[0, 1.5, 0]} intensity={0.8} color="#4444ff" distance={6} />
    </group>
  );
}

function WallTorchProp({ position }: { position: [number, number, number] }) {
  const flameRef = useRef<THREE.Mesh>(null);

  useFrame(({ clock }) => {
    if (flameRef.current) {
      const t = clock.elapsedTime;
      flameRef.current.scale.y = 0.85 + Math.sin(t * 8.3) * 0.2 + Math.sin(t * 13.7) * 0.1;
      flameRef.current.scale.x = 0.9 + Math.sin(t * 6.1) * 0.15;
    }
  });

  return (
    <group position={position}>
      {/* Bracket */}
      <mesh position={[0, 0, -0.1]} castShadow>
        <boxGeometry args={[0.08, 0.08, 0.2]} />
        <meshStandardMaterial color="#444" roughness={0.9} metalness={0.5} />
      </mesh>
      {/* Torch stick */}
      <mesh position={[0, 0.2, 0]} castShadow>
        <cylinderGeometry args={[0.03, 0.035, 0.4, 5]} />
        <meshStandardMaterial color="#5a3a1a" roughness={0.95} />
      </mesh>
      {/* Flame cone */}
      <mesh ref={flameRef} position={[0, 0.55, 0]} castShadow>
        <coneGeometry args={[0.1, 0.35, 6]} />
        <meshStandardMaterial
          color="#ff5500"
          emissive="#ff6600"
          emissiveIntensity={2.5}
          roughness={0.2}
          transparent
          opacity={0.9}
        />
      </mesh>
      <pointLight position={[0, 0.6, 0]} intensity={1.2} color="#ff6600" distance={6} />
    </group>
  );
}

function KnightStatueProp({ position }: { position: [number, number, number] }) {
  // LatheGeometry silhouette — points defining a simplified humanoid side profile
  const lathePoints = useMemo(() => {
    const pts: THREE.Vector2[] = [];
    // base
    pts.push(new THREE.Vector2(0.3, 0));
    pts.push(new THREE.Vector2(0.28, 0.1));
    // legs/torso
    pts.push(new THREE.Vector2(0.22, 0.5));
    pts.push(new THREE.Vector2(0.28, 0.9));
    pts.push(new THREE.Vector2(0.32, 1.1));
    // chest
    pts.push(new THREE.Vector2(0.3, 1.5));
    // shoulders narrow
    pts.push(new THREE.Vector2(0.25, 1.7));
    // neck
    pts.push(new THREE.Vector2(0.12, 1.8));
    // head
    pts.push(new THREE.Vector2(0.18, 1.95));
    pts.push(new THREE.Vector2(0.2, 2.15));
    pts.push(new THREE.Vector2(0.17, 2.35));
    // helmet crest
    pts.push(new THREE.Vector2(0.08, 2.5));
    pts.push(new THREE.Vector2(0.02, 2.55));
    return pts;
  }, []);

  return (
    <group position={position}>
      {/* Pedestal */}
      <mesh position={[0, 0.2, 0]} castShadow>
        <boxGeometry args={[0.7, 0.4, 0.7]} />
        <meshStandardMaterial color="#5a5a5a" roughness={0.9} metalness={0.1} />
      </mesh>
      {/* Lathe silhouette body */}
      <mesh position={[0, 0.4, 0]} castShadow>
        <latheGeometry args={[lathePoints, 12]} />
        <meshStandardMaterial color="#888" roughness={0.2} metalness={0.8} />
      </mesh>
    </group>
  );
}

function NeonSignProp({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      {/* Frame */}
      <mesh position={[0, 0, -0.05]} castShadow>
        <boxGeometry args={[2.2, 0.8, 0.06]} />
        <meshStandardMaterial color="#1a1a1a" roughness={0.6} metalness={0.6} />
      </mesh>
      {/* Emissive sign face */}
      <mesh position={[0, 0, 0]}>
        <planeGeometry args={[2.0, 0.6]} />
        <meshStandardMaterial
          color="#ff00ff"
          emissive="#ff00ff"
          emissiveIntensity={2.0}
          roughness={0.1}
        />
      </mesh>
      <pointLight position={[0, 0, 0.3]} intensity={1.0} color="#ff00ff" distance={6} />
    </group>
  );
}

function HoloboardProp({ position }: { position: [number, number, number] }) {
  const matRef = useRef<THREE.MeshStandardMaterial>(null);

  useFrame(({ clock }) => {
    if (matRef.current?.map) {
      matRef.current.map.offset.y = (clock.elapsedTime * 0.15) % 1;
      matRef.current.map.needsUpdate = true;
    }
    if (matRef.current) {
      matRef.current.emissiveIntensity = 1.2 + Math.sin(clock.elapsedTime * 2.5) * 0.3;
    }
  });

  return (
    <group position={position}>
      {/* Stand */}
      <mesh position={[0, 0.5, 0]} castShadow>
        <cylinderGeometry args={[0.04, 0.06, 1.0, 6]} />
        <meshStandardMaterial color="#2a2a3a" roughness={0.4} metalness={0.8} />
      </mesh>
      {/* Holographic panel */}
      <mesh position={[0, 1.3, 0]}>
        <planeGeometry args={[1.4, 0.9]} />
        <meshStandardMaterial
          ref={matRef}
          color="#00ffff"
          emissive="#00ffff"
          emissiveIntensity={1.2}
          roughness={0.0}
          transparent
          opacity={0.75}
        />
      </mesh>
      <pointLight position={[0, 1.3, 0.3]} intensity={0.8} color="#00ffff" distance={5} />
    </group>
  );
}

function ScrollRackProp({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      <mesh position={[0, 0.8, 0]} castShadow>
        <boxGeometry args={[0.8, 1.6, 0.3]} />
        <meshStandardMaterial color="#7a5c3e" roughness={0.85} />
      </mesh>
      {[0.3, 0.7, 1.1].map((y, i) => (
        <mesh key={i} position={[0, y, 0.16]} castShadow>
          <cylinderGeometry args={[0.06, 0.06, 0.6, 6]} rotation={[0, 0, Math.PI / 2]} />
          <meshStandardMaterial color="#d4b483" roughness={0.7} />
        </mesh>
      ))}
    </group>
  );
}

function StonePillarProp({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      <mesh position={[0, 1.8, 0]} castShadow>
        <cylinderGeometry args={[0.35, 0.4, 3.6, 10]} />
        <meshStandardMaterial color="#888880" roughness={0.9} />
      </mesh>
      <mesh position={[0, 0.05, 0]} castShadow>
        <cylinderGeometry args={[0.5, 0.55, 0.1, 10]} />
        <meshStandardMaterial color="#777770" roughness={0.95} />
      </mesh>
    </group>
  );
}

function ArcanePedestalProp({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      <mesh position={[0, 0.5, 0]} castShadow>
        <cylinderGeometry args={[0.3, 0.45, 1, 8]} />
        <meshStandardMaterial color="#6644aa" roughness={0.6} />
      </mesh>
      <mesh position={[0, 1.1, 0]}>
        <sphereGeometry args={[0.15, 10, 8]} />
        <meshStandardMaterial color="#bb88ff" emissive="#9b59ff" emissiveIntensity={1.5} transparent opacity={0.85} />
      </mesh>
      <pointLight position={[0, 1.2, 0]} intensity={0.8} color="#9b59ff" distance={5} />
    </group>
  );
}

function IronBrazierProp({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      <mesh position={[0, 0.4, 0]} castShadow>
        <cylinderGeometry args={[0.35, 0.2, 0.8, 8]} />
        <meshStandardMaterial color="#444" metalness={0.7} roughness={0.4} />
      </mesh>
      <mesh position={[0, 0.85, 0]}>
        <coneGeometry args={[0.15, 0.35, 6]} />
        <meshStandardMaterial color="#ff5500" emissive="#ff4400" emissiveIntensity={2} transparent opacity={0.75} />
      </mesh>
      <pointLight position={[0, 0.9, 0]} intensity={1.5} color="#ff6600" distance={6} />
    </group>
  );
}

function HerbBasketProp({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      <mesh position={[0, 0.2, 0]} castShadow>
        <cylinderGeometry args={[0.3, 0.25, 0.4, 10]} />
        <meshStandardMaterial color="#8b7355" roughness={0.9} />
      </mesh>
      <mesh position={[0, 0.4, 0]}>
        <sphereGeometry args={[0.25, 8, 6]} />
        <meshStandardMaterial color="#55aa44" roughness={0.8} />
      </mesh>
    </group>
  );
}

function TreasureChestProp({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      <mesh position={[0, 0.25, 0]} castShadow>
        <boxGeometry args={[0.8, 0.5, 0.5]} />
        <meshStandardMaterial color="#6b4226" roughness={0.8} />
      </mesh>
      <mesh position={[0, 0.52, 0]} castShadow>
        <boxGeometry args={[0.82, 0.06, 0.52]} />
        <meshStandardMaterial color="#d4a017" metalness={0.5} roughness={0.4} />
      </mesh>
      <mesh position={[0, 0.35, 0.26]}>
        <boxGeometry args={[0.15, 0.1, 0.02]} />
        <meshStandardMaterial color="#d4a017" metalness={0.7} roughness={0.3} />
      </mesh>
    </group>
  );
}

function SupplyCrateProp({ position }: { position: [number, number, number] }) {
  return (
    <mesh position={[position[0], position[1] + 0.4, position[2]]} castShadow>
      <boxGeometry args={[0.8, 0.8, 0.8]} />
      <meshStandardMaterial color="#8b7355" roughness={0.85} />
    </mesh>
  );
}

// ─── Prop registry ────────────────────────────────────────────────────────────

type PropComponent = ComponentType<{ position: [number, number, number] }>;

const LEGACY_PROP_COMPONENTS: Record<string, PropComponent> = {
  lantern_hanging: LanternProp,
  camp_stool: CampStoolProp,
  rune_obelisk: RuneObeliskProp,
  wall_torch: WallTorchProp,
  knight_statue: KnightStatueProp,
  neon_sign: NeonSignProp,
  holoboard: HoloboardProp,
  glowing_mushroom: GlowingMushroomProp,
  ancient_tome: AncientTomeProp,
  magic_crystal: MagicCrystalProp,
  stone_fountain: StoneFountainProp,
  vendor_stall: VendorStallProp,
  crystal_orb: CrystalOrbProp,
};

function WorldProp({ prop }: { prop: ResolvedProp }) {
  const Component = LEGACY_PROP_COMPONENTS[prop.prop_id];
  const pos = toXYZ(prop.world_position);

  if (!Component) {
    // Fallback sphere for unknown props
    return (
      <mesh position={pos} castShadow>
        <sphereGeometry args={[0.35, 12, 10]} />
        <meshStandardMaterial color={prop.color} emissive={prop.color} emissiveIntensity={0.5} roughness={0.3} />
      </mesh>
    );
  }

  return <Component position={pos} />;
}

// ─── Template-backed render path ─────────────────────────────────────────────

type ModuleTemplateComponent = ComponentType<{ node: RenderModuleNode }>;
type PropTemplateComponent = ComponentType<{ node: RenderPropNode }>;
type ModuleTemplateEntry = {
  render: ModuleTemplateComponent;
};

type AtmospherePreset = {
  ambient: { intensity: number; color: string };
  directional: { position: [number, number, number]; intensity: number; color: string };
  accents?: Array<{ position: [number, number, number]; intensity: number; color: string; distance: number }>;
};
type AtmosphereAccent = NonNullable<AtmospherePreset['accents']>[number];

type ThemePalette = {
  ground: string;
  surface: string;
  structure: string;
  trim: string;
  accent: string;
  glow: string;
  foliage: string;
  metal: string;
  wood: string;
  haze: string;
  water: string;
};

const MODULE_VARIANT_COMPONENTS: Record<string, ComponentType<ModuleProps>> = {
  forest_path: ForestPathModule,
  forest_clearing: ForestClearingModule,
  forest_grove: ForestGroveModule,
  forest_overlook: ForestOverlookModule,
  forest_ruins: ForestRuinsModule,
  castle_courtyard: CastleCourtyardModule,
  castle_hallway: CastleHallwayModule,
  castle_tower: CastleTowerModule,
  castle_library: CastleLibraryModule,
  castle_garden: CastleGardenModule,
  city_plaza: CityPlazaModule,
  city_alley: CityAlleyModule,
  city_rooftop: CityRooftopModule,
  city_market: CityMarketModule,
  city_subway: CitySubwayModule,
  academy_courtyard: AcademyCourtyardModule,
  academy_hallway: AcademyHallwayModule,
  academy_library: AcademyLibraryModule,
  academy_tower: AcademyTowerModule,
  academy_garden: AcademyGardenModule,
};

const ATMOSPHERE_PRESETS: Record<WorldThemeId | 'default', AtmospherePreset> = {
  forest: {
    ambient: { intensity: 0.25, color: '#4060a0' },
    directional: { position: [5, 10, 5], intensity: 0.5, color: '#b0c8ff' },
    accents: [{ position: [0, 6, 0], intensity: 0.4, color: '#40aa80', distance: 20 }],
  },
  castle: {
    ambient: { intensity: 0.2, color: '#503820' },
    directional: { position: [-4, 12, -2], intensity: 0.6, color: '#ffd060' },
    accents: [{ position: [0, 5, 0], intensity: 0.3, color: '#ffaa44', distance: 25 }],
  },
  neon: {
    ambient: { intensity: 0.15, color: '#0a0015' },
    directional: { position: [0, 20, 0], intensity: 0.2, color: '#4400aa' },
    accents: [{ position: [0, 3, 0], intensity: 0.5, color: '#6600cc', distance: 30 }],
  },
  academy: {
    ambient: { intensity: 0.2, color: '#1a1035' },
    directional: { position: [3, 14, 5], intensity: 0.4, color: '#8866dd' },
    accents: [
      { position: [0, 8, 0], intensity: 0.6, color: '#aa66ff', distance: 35 },
      { position: [-10, 4, -10], intensity: 0.3, color: '#4488ff', distance: 20 },
    ],
  },
  default: {
    ambient: { intensity: 0.3, color: '#6080c0' },
    directional: { position: [8, 12, 8], intensity: 0.7, color: '#c0d8ff' },
  },
};

const THEME_PALETTES: Record<WorldThemeId | 'default', ThemePalette> = {
  forest: {
    ground: '#1d3224',
    surface: '#2b472f',
    structure: '#534b40',
    trim: '#7d735e',
    accent: '#6c5631',
    glow: '#78b88f',
    foliage: '#35603a',
    metal: '#6f7f73',
    wood: '#3b2107',
    haze: '#b0d0ff',
    water: '#5b7fb8',
  },
  castle: {
    ground: '#4d4a45',
    surface: '#6a6862',
    structure: '#7b7a76',
    trim: '#b8a77d',
    accent: '#865d40',
    glow: '#f3bf6d',
    foliage: '#57744c',
    metal: '#8f8f96',
    wood: '#5a381a',
    haze: '#e8d4b0',
    water: '#88bbff',
  },
  neon: {
    ground: '#090d1b',
    surface: '#141a28',
    structure: '#23283a',
    trim: '#49567d',
    accent: '#00b2ff',
    glow: '#ff42d6',
    foliage: '#1c4138',
    metal: '#7986a6',
    wood: '#443344',
    haze: '#4f1b8a',
    water: '#4477cc',
  },
  academy: {
    ground: '#171625',
    surface: '#2c2741',
    structure: '#514777',
    trim: '#b9a0ff',
    accent: '#5f9dff',
    glow: '#d181ff',
    foliage: '#446051',
    metal: '#8e88ae',
    wood: '#6a4c22',
    haze: '#8866dd',
    water: '#55a7ff',
  },
  default: {
    ground: '#223148',
    surface: '#314665',
    structure: '#5a6f8f',
    trim: '#9bb1d5',
    accent: '#76b0ff',
    glow: '#8fd2ff',
    foliage: '#406658',
    metal: '#8da3bf',
    wood: '#5d4730',
    haze: '#b9d3ff',
    water: '#6ca6ff',
  },
};

const SURFACE_COLORS: Record<SurfaceMaterialId, string> = {
  forest_ground: '#213525',
  dirt_path: '#47331f',
  castle_stone: '#6c6863',
  academy_stone: '#40385c',
  neon_asphalt: '#101525',
  garden_ground: '#294028',
  ruins_stone: '#5f6258',
  library_floor: '#4a3224',
  subway_platform: '#151a27',
};

const LEGACY_WORLD_PALETTE_IDS: Record<string, string> = {
  magical_forest: 'forest',
  enchanted_castle: 'castle',
  neon_city: 'neon',
  wizard_academy: 'academy',
};

function variantParam(params: Record<string, string | number | boolean>): string | null {
  const variant = params.variant;
  return typeof variant === 'string' ? variant : null;
}

function numberParam(
  params: Record<string, string | number | boolean>,
  key: string,
  fallback: number,
): number {
  const value = params[key];
  return typeof value === 'number' ? value : fallback;
}

function themePalette(themeVariant: WorldThemeId | string): ThemePalette {
  if (themeVariant in THEME_PALETTES) {
    return THEME_PALETTES[themeVariant as WorldThemeId | 'default'];
  }

  return THEME_PALETTES.default;
}

function surfaceColor(surfaceId: SurfaceMaterialId | string, themeVariant: WorldThemeId | string): string {
  if (surfaceId in SURFACE_COLORS) {
    return SURFACE_COLORS[surfaceId as SurfaceMaterialId];
  }

  return themePalette(themeVariant).surface;
}

function paletteIdForWorld(worldFamily: string): string {
  return LEGACY_WORLD_PALETTE_IDS[worldFamily] ?? worldFamily;
}

function positionWithOffset(
  position: readonly [number, number, number],
  offset?: readonly [number, number, number],
): [number, number, number] {
  if (!offset) {
    return toXYZ(position);
  }

  return [position[0] + offset[0], position[1] + offset[1], position[2] + offset[2]];
}

function hasOpening(node: RenderModuleNode, side: string): boolean {
  return node.opening_sides.includes(side as RenderModuleNode['opening_sides'][number]);
}

function TemplateNodeGroup({
  node,
  children,
}: {
  node: RenderModuleNode;
  children: ReactNode;
}) {
  return (
    <group
      position={toXYZ(node.transform.position)}
      rotation={toXYZ(node.transform.rotation)}
      scale={toXYZ(node.transform.scale)}
    >
      {children}
    </group>
  );
}

function TemplateFallbackBox({
  transform,
  size,
  color,
}: {
  transform: { position: [number, number, number]; rotation: [number, number, number]; scale: [number, number, number] };
  size: [number, number, number];
  color: string;
}) {
  return (
    <mesh
      position={transform.position}
      rotation={transform.rotation}
      scale={transform.scale}
      castShadow
      receiveShadow
    >
      <boxGeometry args={size} />
      <meshStandardMaterial color={color} roughness={0.8} metalness={0.1} transparent opacity={0.7} />
    </mesh>
  );
}

function TemplateBox({
  position,
  args,
  color,
  roughness = 0.8,
  metalness = 0.1,
  emissive,
  emissiveIntensity,
}: {
  position: [number, number, number];
  args: [number, number, number];
  color: string;
  roughness?: number;
  metalness?: number;
  emissive?: string;
  emissiveIntensity?: number;
}) {
  return (
    <mesh position={position} castShadow receiveShadow>
      <boxGeometry args={args} />
      <meshStandardMaterial
        color={color}
        roughness={roughness}
        metalness={metalness}
        emissive={emissive}
        emissiveIntensity={emissiveIntensity}
      />
    </mesh>
  );
}

function TemplateSlab({
  width,
  depth,
  color,
  y = 0,
}: {
  width: number;
  depth: number;
  color: string;
  y?: number;
}) {
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, y, 0]} receiveShadow>
      <planeGeometry args={[width, depth]} />
      <meshStandardMaterial color={color} roughness={0.95} />
    </mesh>
  );
}

function TemplateDisc({
  radius,
  color,
  y = 0,
  opacity,
}: {
  radius: number;
  color: string;
  y?: number;
  opacity?: number;
}) {
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, y, 0]} receiveShadow>
      <circleGeometry args={[radius, 24]} />
      <meshStandardMaterial
        color={color}
        roughness={0.95}
        transparent={opacity !== undefined}
        opacity={opacity}
      />
    </mesh>
  );
}

function TemplateGlowOrb({
  position,
  radius,
  color,
  intensity,
  distance,
}: {
  position: [number, number, number];
  radius: number;
  color: string;
  intensity: number;
  distance: number;
}) {
  return (
    <group position={position}>
      <mesh>
        <sphereGeometry args={[radius, 10, 8]} />
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={1.1} roughness={0} />
      </mesh>
      <pointLight intensity={intensity} color={color} distance={distance} />
    </group>
  );
}

function TemplateBench({
  x,
  z,
  palette,
}: {
  x: number;
  z: number;
  palette: ThemePalette;
}) {
  return (
    <group position={[x, 0, z]}>
      <TemplateBox position={[0, 0.42, 0]} args={[1.7, 0.08, 0.45]} color={palette.metal} roughness={0.55} metalness={0.45} />
      <TemplateBox position={[0, 0.78, -0.16]} args={[1.7, 0.08, 0.18]} color={palette.metal} roughness={0.55} metalness={0.45} />
      <TemplateBox position={[-0.62, 0.2, 0]} args={[0.08, 0.4, 0.4]} color={palette.structure} />
      <TemplateBox position={[0.62, 0.2, 0]} args={[0.08, 0.4, 0.4]} color={palette.structure} />
    </group>
  );
}

function TemplateShelfBank({
  x,
  z,
  width,
  height,
  depth,
  palette,
}: {
  x: number;
  z: number;
  width: number;
  height: number;
  depth: number;
  palette: ThemePalette;
}) {
  return (
    <group position={[x, height / 2, z]}>
      <TemplateBox position={[0, 0, 0]} args={[width, height, depth]} color={palette.wood} roughness={0.9} />
      {[0.22, 0.5, 0.78].map((ratio, index) => (
        <TemplateBox
          key={index}
          position={[0, height * ratio - height / 2, depth * 0.35]}
          args={[width * 0.85, 0.18, depth * 0.75]}
          color={index % 2 === 0 ? palette.glow : palette.accent}
          roughness={0.6}
          metalness={0.15}
          emissive={index % 2 === 0 ? palette.glow : palette.accent}
          emissiveIntensity={0.15}
        />
      ))}
    </group>
  );
}

function TemplateHedgePatch({
  position,
  args,
  palette,
}: {
  position: [number, number, number];
  args: [number, number, number];
  palette: ThemePalette;
}) {
  return <TemplateBox position={position} args={args} color={palette.foliage} roughness={1} metalness={0} />;
}

function TemplateRingPosts({
  radius,
  count,
  color,
}: {
  radius: number;
  count: number;
  color: string;
}) {
  return (
    <>
      {Array.from({ length: count }, (_, index) => {
        const angle = (index / count) * Math.PI * 2;
        return (
          <TemplateBox
            key={`${radius}-${index}`}
            position={[Math.cos(angle) * radius, 0.35, Math.sin(angle) * radius]}
            args={[0.25, 0.7, 0.25]}
            color={color}
          />
        );
      })}
    </>
  );
}

function TemplatePerimeterWalls({
  width,
  depth,
  height,
  thickness,
  color,
  openings = [],
}: {
  width: number;
  depth: number;
  height: number;
  thickness: number;
  color: string;
  openings?: readonly string[];
}) {
  return (
    <>
      {!openings.includes('north') && (
        <TemplateBox position={[0, height / 2, -depth / 2]} args={[width, height, thickness]} color={color} />
      )}
      {!openings.includes('south') && (
        <TemplateBox position={[0, height / 2, depth / 2]} args={[width, height, thickness]} color={color} />
      )}
      {!openings.includes('west') && (
        <TemplateBox position={[-width / 2, height / 2, 0]} args={[thickness, height, depth]} color={color} />
      )}
      {!openings.includes('east') && (
        <TemplateBox position={[width / 2, height / 2, 0]} args={[thickness, height, depth]} color={color} />
      )}
    </>
  );
}

function hashSeed(value: string): number {
  let hash = 0;

  for (let index = 0; index < value.length; index += 1) {
    hash = (hash * 31 + value.charCodeAt(index)) >>> 0;
  }

  return hash;
}

function seededUnit(seed: number): number {
  const value = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return value - Math.floor(value);
}

function scatterPoint(
  node: RenderModuleNode,
  layer: RenderScatterLayer,
  index: number,
  count: number,
  width: number,
  depth: number,
): [number, number, number] {
  const seed = hashSeed(`${node.node_id}:${layer.kind}:${layer.zone}:${index + (layer.seed_offset ?? 0)}`);
  const halfWidth = width / 2;
  const halfDepth = depth / 2;
  const jitterX = (seededUnit(seed + 1) - 0.5) * Math.max(width * 0.14, 0.7);
  const jitterZ = (seededUnit(seed + 2) - 0.5) * Math.max(depth * 0.14, 0.7);

  if (layer.zone === 'corners') {
    const corners: Array<[number, number]> = [
      [-halfWidth * 0.62, -halfDepth * 0.62],
      [halfWidth * 0.62, -halfDepth * 0.62],
      [-halfWidth * 0.62, halfDepth * 0.62],
      [halfWidth * 0.62, halfDepth * 0.62],
    ];
    const [x, z] = corners[index % corners.length];
    return [x + jitterX * 0.25, 0, z + jitterZ * 0.25];
  }

  if (layer.zone === 'center') {
    const angle = (index / Math.max(count, 1)) * Math.PI * 2;
    return [Math.cos(angle) * halfWidth * 0.24 + jitterX * 0.45, 0, Math.sin(angle) * halfDepth * 0.24 + jitterZ * 0.45];
  }

  if (layer.zone === 'edge') {
    const side = index % 4;

    if (side === 0) return [-halfWidth * 0.68, 0, ((index / Math.max(count, 1)) - 0.5) * depth * 0.75 + jitterZ * 0.3];
    if (side === 1) return [halfWidth * 0.68, 0, ((index / Math.max(count, 1)) - 0.5) * depth * 0.75 + jitterZ * 0.3];
    if (side === 2) return [((index / Math.max(count, 1)) - 0.5) * width * 0.75 + jitterX * 0.3, 0, -halfDepth * 0.68];
    return [((index / Math.max(count, 1)) - 0.5) * width * 0.75 + jitterX * 0.3, 0, halfDepth * 0.68];
  }

  const angle = (index / Math.max(count, 1)) * Math.PI * 2;
  return [Math.cos(angle) * halfWidth * 0.78 + jitterX * 0.2, 0, Math.sin(angle) * halfDepth * 0.78 + jitterZ * 0.2];
}

function TemplateTree({
  position,
  palette,
  scale = 1,
}: {
  position: [number, number, number];
  palette: ThemePalette;
  scale?: number;
}) {
  return (
    <group position={position} scale={scale}>
      <mesh castShadow position={[0, 1.15, 0]}>
        <cylinderGeometry args={[0.12, 0.18, 2.3, 6]} />
        <meshStandardMaterial color={palette.wood} roughness={0.95} />
      </mesh>
      <mesh castShadow position={[0, 2.55, 0]}>
        <sphereGeometry args={[0.82, 8, 6]} />
        <meshStandardMaterial color={palette.foliage} roughness={0.9} />
      </mesh>
      <mesh castShadow position={[0, 3.1, 0]}>
        <sphereGeometry args={[0.48, 7, 5]} />
        <meshStandardMaterial color={palette.foliage} roughness={0.92} />
      </mesh>
    </group>
  );
}

function TemplateRock({
  position,
  palette,
  scale = 1,
}: {
  position: [number, number, number];
  palette: ThemePalette;
  scale?: number;
}) {
  return (
    <mesh position={[position[0], position[1] + 0.22 * scale, position[2]]} scale={scale} castShadow receiveShadow>
      <icosahedronGeometry args={[0.24, 0]} />
      <meshStandardMaterial color={palette.structure} roughness={0.94} />
    </mesh>
  );
}

function TemplateScatterLayers({
  node,
  width,
  depth,
}: {
  node: RenderModuleNode;
  width: number;
  depth: number;
}) {
  const palette = themePalette(node.theme_variant);

  return (
    <>
      {node.scatter_layers.flatMap((layer, layerIndex) => {
        const count = Math.max(1, Math.min(layer.density, layer.kind === 'trees' ? 10 : 8));

        return Array.from({ length: count }, (_, index) => {
          const position = scatterPoint(node, layer, index + layerIndex, count, width, depth);
          const key = `${node.node_id}:${layer.kind}:${layerIndex}:${index}`;

          switch (layer.kind) {
            case 'trees':
              return <TemplateTree key={key} position={position} palette={palette} scale={0.8 + seededUnit(index + layerIndex) * 0.45} />;
            case 'rocks':
              return <TemplateRock key={key} position={position} palette={palette} scale={0.7 + seededUnit(index + layerIndex + 1) * 0.6} />;
            case 'mushrooms':
              return <GlowingMushroomProp key={key} position={position} />;
            case 'crates':
              return <TemplateBox key={key} position={[position[0], 0.38, position[2]]} args={[0.7, 0.76, 0.7]} color={palette.wood} roughness={0.9} />;
            case 'bookshelves':
              return <TemplateShelfBank key={key} x={position[0]} z={position[2]} width={1.8} height={2.8} depth={0.42} palette={palette} />;
            case 'neon_panels':
              return (
                <group key={key} position={[position[0], 2.8 + seededUnit(index + 3) * 1.4, position[2]]} rotation={[0, Math.atan2(-position[0], -position[2]), 0]}>
                  <NeonSignPlane position={[0, 0, 0]} color={index % 2 === 0 ? palette.glow : palette.accent} width={1.6 + seededUnit(index + 4) * 1.2} height={0.12} />
                </group>
              );
            case 'herbs':
              return <TemplateHedgePatch key={key} position={[position[0], 0.16, position[2]]} args={[1.6, 0.32, 1.6]} palette={palette} />;
            case 'benches':
              return <TemplateBench key={key} x={position[0]} z={position[2]} palette={palette} />;
            default:
              return null;
          }
        });
      })}
    </>
  );
}

function renderLegacyVariantModule(node: RenderModuleNode): ReactNode | null {
  const variant = variantParam(node.params);
  const Component = variant ? MODULE_VARIANT_COMPONENTS[variant] : undefined;

  if (!Component) {
    return null;
  }

  return (
    <Component
      position={toXYZ(node.transform.position)}
      rotation={toXYZ(node.transform.rotation)}
    />
  );
}

function PathSegmentTemplate({ node }: { node: RenderModuleNode }) {
  const palette = themePalette(node.theme_variant);
  const width = numberParam(node.params, 'width', node.size[0]);
  const depth = numberParam(node.params, 'depth', node.size[2]);
  const pathWidth = numberParam(node.params, 'path_width', Math.max(width * 0.24, 2));
  const groundColor = surfaceColor(node.surface_id, node.theme_variant);

  return (
    <TemplateNodeGroup node={node}>
      <TemplateSlab width={width} depth={depth} color={groundColor} />
      <TemplateSlab width={pathWidth} depth={depth} color={palette.accent} y={0.01} />

      {node.theme_variant === 'forest' ? (
        <>
          <TreeGroup count={10} spread={Math.max(width, depth) * 0.42} baseY={0} trunkColor={palette.wood} leafColor={palette.foliage} />
          <RockScatter count={7} spread={Math.max(width, depth) * 0.36} />
        </>
      ) : null}

      {node.theme_variant === 'castle' || node.theme_variant === 'academy' ? (
        <>
          {[-1, 1].map((side) => (
            <TemplateGlowOrb
              key={side}
              position={[side * (pathWidth * 0.95), 1.6, depth * 0.15]}
              radius={0.14}
              color={palette.glow}
              intensity={0.45}
              distance={6}
            />
          ))}
        </>
      ) : null}

      {node.theme_variant === 'neon' ? (
        <>
          <TemplateSlab width={width * 0.92} depth={0.18} color={palette.glow} y={0.012} />
          <TemplateSlab width={width * 0.92} depth={0.18} color={palette.accent} y={0.014} />
        </>
      ) : null}
    </TemplateNodeGroup>
  );
}

function ClearingTemplate({ node }: { node: RenderModuleNode }) {
  const palette = themePalette(node.theme_variant);
  const radius = numberParam(node.params, 'radius', Math.max(node.size[0], node.size[2]) * 0.45);

  return (
    <TemplateNodeGroup node={node}>
      <TemplateDisc radius={radius} color={surfaceColor(node.surface_id, node.theme_variant)} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 0]} receiveShadow>
        <ringGeometry args={[radius * 0.72, radius, 24]} />
        <meshStandardMaterial color={palette.foliage} roughness={1} />
      </mesh>

      {node.theme_variant === 'forest' ? (
        <>
          <TreeGroup count={18} spread={radius} baseY={0} trunkColor={palette.wood} leafColor={palette.foliage} />
          <RockScatter count={5} spread={radius * 0.55} />
          {[0, 1, 2, 3, 4, 5].map((index) => {
            const angle = (index / 6) * Math.PI * 2;
            return (
              <mesh key={index} position={[Math.cos(angle) * 0.7, 0.08, Math.sin(angle) * 0.7]} castShadow>
                <icosahedronGeometry args={[0.12, 0]} />
                <meshStandardMaterial color="#555" roughness={0.95} />
              </mesh>
            );
          })}
        </>
      ) : (
        <TemplateRingPosts radius={radius * 0.72} count={8} color={palette.structure} />
      )}

      {node.theme_variant === 'academy' ? (
        <>
          {[
            [-radius * 0.58, -radius * 0.58],
            [radius * 0.58, -radius * 0.58],
            [-radius * 0.58, radius * 0.58],
            [radius * 0.58, radius * 0.58],
          ].map(([x, z], index) => (
            <MagicPillar key={index} x={x} z={z} height={4.5} />
          ))}
          <TemplateGlowOrb position={[0, 0.9, 0]} radius={0.18} color={palette.glow} intensity={0.8} distance={10} />
        </>
      ) : null}
    </TemplateNodeGroup>
  );
}

function VistaPlatformTemplate({ node }: { node: RenderModuleNode }) {
  const palette = themePalette(node.theme_variant);
  const width = numberParam(node.params, 'width', node.size[0]);
  const depth = numberParam(node.params, 'depth', node.size[2]);
  const elevated = typeof node.params.elevated === 'boolean' ? node.params.elevated : true;

  return (
    <TemplateNodeGroup node={node}>
      <TemplateBox position={[0, elevated ? 0.4 : 0.2, 0]} args={[width, elevated ? 0.8 : 0.4, depth]} color={palette.structure} />
      {[-0.45, -0.15, 0.15, 0.45].map((offset, index) => (
        <TemplateBox
          key={index}
          position={[offset * width, 1.45, -depth / 2 + 0.28]}
          args={[0.16, 1.15, 0.16]}
          color={palette.trim}
        />
      ))}
      <TemplateBox position={[0, 1.95, -depth / 2 + 0.28]} args={[width * 0.9, 0.12, 0.12]} color={palette.trim} />

      {node.theme_variant === 'forest' ? (
        <>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 1.4, -depth * 1.55]}>
            <planeGeometry args={[width * 4, depth * 1.5]} />
            <meshStandardMaterial color={palette.haze} transparent opacity={0.08} fog={false} />
          </mesh>
          <TreeGroup count={6} spread={Math.max(width, depth) * 0.4} baseY={0.8} trunkColor={palette.wood} leafColor={palette.foliage} />
        </>
      ) : null}

      {node.theme_variant === 'neon' ? (
        <>
          <NeonSignPlane position={[0, 3.5, -depth * 0.72]} color={palette.accent} width={width * 0.9} height={0.14} />
          <TemplateSlab width={width * 0.96} depth={depth * 0.96} color={palette.haze} y={-0.04} />
        </>
      ) : null}
    </TemplateNodeGroup>
  );
}

function CourtyardTemplate({ node }: { node: RenderModuleNode }) {
  const palette = themePalette(node.theme_variant);
  const width = numberParam(node.params, 'width', node.size[0]);
  const depth = numberParam(node.params, 'depth', node.size[2]);

  return (
    <TemplateNodeGroup node={node}>
      <TemplateSlab width={width} depth={depth} color={surfaceColor(node.surface_id, node.theme_variant)} />
      <TemplatePerimeterWalls width={width} depth={depth} height={2.2} thickness={0.4} color={palette.structure} openings={node.opening_sides} />
      <TemplateBox position={[0, 0.05, 0]} args={[width * 0.24, 0.1, depth * 0.24]} color={palette.trim} />

      {node.theme_variant === 'castle' ? (
        <>
          {[
            [-width / 2 + 1.4, -depth / 2 + 1.4],
            [width / 2 - 1.4, -depth / 2 + 1.4],
            [-width / 2 + 1.4, depth / 2 - 1.4],
            [width / 2 - 1.4, depth / 2 - 1.4],
          ].map(([x, z], index) => (
            <mesh key={index} position={[x, 3, z]} castShadow>
              <cylinderGeometry args={[1.05, 1.2, 6, 10]} />
              <meshStandardMaterial color={palette.structure} roughness={0.9} />
            </mesh>
          ))}
          <pointLight position={[-width * 0.32, 2.6, 0]} intensity={1.1} color={palette.glow} distance={8} />
          <pointLight position={[width * 0.32, 2.6, 0]} intensity={1.1} color={palette.glow} distance={8} />
        </>
      ) : null}

      {node.theme_variant === 'academy' ? (
        <>
          {[
            [-width * 0.36, -depth * 0.36],
            [width * 0.36, -depth * 0.36],
            [-width * 0.36, depth * 0.36],
            [width * 0.36, depth * 0.36],
          ].map(([x, z], index) => (
            <MagicPillar key={index} x={x} z={z} height={5} />
          ))}
          <TemplateGlowOrb position={[0, 1.4, 0]} radius={0.22} color={palette.glow} intensity={1.1} distance={14} />
        </>
      ) : null}
    </TemplateNodeGroup>
  );
}

function CorridorTemplate({ node }: { node: RenderModuleNode }) {
  const palette = themePalette(node.theme_variant);
  const width = numberParam(node.params, 'width', node.size[0]);
  const depth = numberParam(node.params, 'depth', node.size[2]);
  const wallHeight = node.theme_variant === 'academy' ? 7 : 5;

  return (
    <TemplateNodeGroup node={node}>
      <TemplateSlab width={width} depth={depth} color={surfaceColor(node.surface_id, node.theme_variant)} />
      <TemplateBox position={[-width / 2 + 0.2, wallHeight / 2, 0]} args={[0.4, wallHeight, depth]} color={palette.structure} />
      <TemplateBox position={[width / 2 - 0.2, wallHeight / 2, 0]} args={[0.4, wallHeight, depth]} color={palette.structure} />
      {!hasOpening(node, 'north') && (
        <TemplateBox position={[0, wallHeight / 2, -depth / 2 + 0.2]} args={[width, wallHeight, 0.4]} color={palette.trim} />
      )}
      {!hasOpening(node, 'south') && (
        <TemplateBox position={[0, wallHeight / 2, depth / 2 - 0.2]} args={[width, wallHeight, 0.4]} color={palette.trim} />
      )}
      <TemplateBox position={[0, wallHeight + 1.1, 0]} args={[width, 0.16, depth]} color={palette.metal} metalness={0.35} />
      {[-0.35, 0.35].map((side) =>
        [-0.3, 0.3].map((offset, index) => (
          <TemplateGlowOrb
            key={`${side}-${index}`}
            position={[side * width, 2.2, offset * depth]}
            radius={0.11}
            color={node.theme_variant === 'academy' ? palette.glow : palette.accent}
            intensity={0.4}
            distance={6}
          />
        ))
      )}
    </TemplateNodeGroup>
  );
}

function TowerTemplate({ node }: { node: RenderModuleNode }) {
  const palette = themePalette(node.theme_variant);
  const radius = numberParam(node.params, 'radius', Math.max(node.size[0], node.size[2]) * 0.4);
  const height = numberParam(node.params, 'height', node.size[1]);

  return (
    <TemplateNodeGroup node={node}>
      <TemplateDisc radius={radius * 1.8} color={surfaceColor(node.surface_id, node.theme_variant)} />
      <mesh position={[0, height / 2, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[radius, radius * 1.05, height, 14]} />
        <meshStandardMaterial color={palette.structure} roughness={0.85} />
      </mesh>

      {node.theme_variant === 'castle' ? (
        <>
          <mesh position={[0, height + 0.2, 0]} castShadow>
            <cylinderGeometry args={[radius * 1.08, radius * 1.08, 0.4, 14]} />
            <meshStandardMaterial color={palette.trim} roughness={0.75} />
          </mesh>
          <BattlementRow width={radius * 5.4} y={height + 0.5} z={0} />
        </>
      ) : null}

      {node.theme_variant === 'academy' ? (
        <>
          <mesh position={[0, height + 1.5, 0]} castShadow>
            <coneGeometry args={[radius * 1.1, 3, 12]} />
            <meshStandardMaterial color={palette.trim} roughness={0.7} metalness={0.15} />
          </mesh>
          <TemplateGlowOrb position={[0, height + 3, 0]} radius={0.26} color={palette.accent} intensity={2.2} distance={24} />
        </>
      ) : null}

      {node.theme_variant === 'forest' ? (
        <TemplateGlowOrb position={[0, height + 1, 0]} radius={0.2} color={palette.glow} intensity={1.0} distance={12} />
      ) : null}
    </TemplateNodeGroup>
  );
}

function LibraryTemplate({ node }: { node: RenderModuleNode }) {
  const palette = themePalette(node.theme_variant);
  const width = numberParam(node.params, 'width', node.size[0]);
  const depth = numberParam(node.params, 'depth', node.size[2]);

  return (
    <TemplateNodeGroup node={node}>
      <TemplateSlab width={width} depth={depth} color={surfaceColor(node.surface_id, node.theme_variant)} />
      <TemplatePerimeterWalls width={width} depth={depth} height={4.5} thickness={0.3} color={palette.structure} openings={node.opening_sides} />
      {[-width * 0.32, 0, width * 0.32].map((x, index) => (
        <TemplateShelfBank key={index} x={x} z={-depth / 2 + 1.1} width={3} height={3} depth={0.5} palette={palette} />
      ))}
      <TemplateGlowOrb position={[0, 3.4, 0]} radius={0.24} color={palette.glow} intensity={1.3} distance={12} />
    </TemplateNodeGroup>
  );
}

function PlazaTemplate({ node }: { node: RenderModuleNode }) {
  const palette = themePalette(node.theme_variant);
  const width = numberParam(node.params, 'width', node.size[0]);
  const depth = numberParam(node.params, 'depth', node.size[2]);

  return (
    <TemplateNodeGroup node={node}>
      <TemplateSlab width={width} depth={depth} color={surfaceColor(node.surface_id, node.theme_variant)} />
      <NeonSignPlane position={[-width / 2 + 0.5, 3, 0]} color={palette.glow} width={0.16} height={3} />
      <NeonSignPlane position={[width / 2 - 0.5, 4, -depth * 0.16]} color={palette.accent} width={0.16} height={2.1} />
      <NeonSignPlane position={[0, 3.5, -depth / 2 + 0.5]} color={palette.trim} width={width * 0.45} height={0.14} />
      <TemplateBench x={-width * 0.22} z={depth * 0.14} palette={palette} />
      <TemplateBench x={width * 0.22} z={depth * 0.14} palette={palette} />
      <pointLight position={[-width * 0.28, 1, -depth * 0.2]} intensity={2} color={palette.glow} distance={10} />
      <pointLight position={[width * 0.28, 1, depth * 0.14]} intensity={2} color={palette.accent} distance={10} />
    </TemplateNodeGroup>
  );
}

function AlleyTemplate({ node }: { node: RenderModuleNode }) {
  const palette = themePalette(node.theme_variant);
  const width = numberParam(node.params, 'width', node.size[0]);
  const depth = numberParam(node.params, 'depth', node.size[2]);

  return (
    <TemplateNodeGroup node={node}>
      <TemplateSlab width={width} depth={depth} color={surfaceColor(node.surface_id, node.theme_variant)} />
      <TemplateBox position={[-width / 2 + 0.25, 4, 0]} args={[0.25, 8, depth]} color={palette.structure} />
      <TemplateBox position={[width / 2 - 0.25, 4, 0]} args={[0.25, 8, depth]} color={palette.structure} />
      <TemplateBox position={[-width / 2 + 0.28, 3.5, -depth * 0.28]} args={[0.5, 0.08, 1.2]} color={palette.metal} roughness={0.65} metalness={0.6} />
      {Array.from({ length: 6 }, (_, index) => (
        <TemplateBox
          key={index}
          position={[-width / 2 + 0.16, 0.6 + index * 0.55, -depth * 0.3]}
          args={[0.04, 0.04, 0.6]}
          color={palette.metal}
          roughness={0.5}
          metalness={0.7}
        />
      ))}
      <NeonSignPlane position={[0, 7, -depth * 0.36]} color={palette.glow} width={width * 0.9} height={0.08} />
      <pointLight position={[0, 6, -depth * 0.22]} intensity={1.5} color={palette.glow} distance={9} />
      <TemplateSlab width={width * 0.72} depth={depth * 0.28} color={palette.glow} y={0.004} />
    </TemplateNodeGroup>
  );
}

function RooftopTemplate({ node }: { node: RenderModuleNode }) {
  const palette = themePalette(node.theme_variant);
  const width = numberParam(node.params, 'width', node.size[0]);
  const depth = numberParam(node.params, 'depth', node.size[2]);

  return (
    <TemplateNodeGroup node={node}>
      <TemplateSlab width={width} depth={depth} color={surfaceColor(node.surface_id, node.theme_variant)} />
      <TemplateBox position={[-width * 0.2, 0.6, -depth * 0.22]} args={[2, 1.2, 1.5]} color={palette.structure} roughness={0.7} metalness={0.4} />
      <TemplateBox position={[width * 0.2, 0.4, depth * 0.15]} args={[1.2, 0.8, 1.2]} color={palette.structure} roughness={0.7} metalness={0.4} />
      <mesh position={[width * 0.06, 1.6, -depth * 0.28]} castShadow>
        <cylinderGeometry args={[0.04, 0.06, 3.2, 6]} />
        <meshStandardMaterial color={palette.metal} roughness={0.5} metalness={0.7} />
      </mesh>
      <TemplateBox position={[width * 0.06, 2.8, -depth * 0.28]} args={[0.8, 0.04, 0.04]} color={palette.metal} roughness={0.5} metalness={0.7} />
      <TemplateSlab width={width} depth={depth} color={palette.haze} y={-0.05} />
      <pointLight position={[0, 0.5, 0]} intensity={1.0} color={palette.accent} distance={18} />
    </TemplateNodeGroup>
  );
}

function GardenTemplate({ node }: { node: RenderModuleNode }) {
  const palette = themePalette(node.theme_variant);
  const width = numberParam(node.params, 'width', node.size[0]);
  const depth = numberParam(node.params, 'depth', node.size[2]);

  return (
    <TemplateNodeGroup node={node}>
      <TemplateSlab width={width} depth={depth} color={surfaceColor(node.surface_id, node.theme_variant)} />
      <TemplateSlab width={width * 0.2} depth={depth} color={palette.trim} y={0.01} />
      <TemplateSlab width={width} depth={depth * 0.2} color={palette.trim} y={0.01} />

      {node.theme_variant === 'castle' ? (
        <>
          {[
            [-width * 0.22, -depth * 0.12],
            [width * 0.22, -depth * 0.12],
            [-width * 0.22, depth * 0.18],
            [width * 0.22, depth * 0.18],
          ].map(([x, z], index) => (
            <TemplateHedgePatch key={index} position={[x, 0.75, z]} args={[2, 1.5, 5]} palette={palette} />
          ))}
          <TemplateGlowOrb position={[0, 0.8, 0]} radius={0.16} color={palette.water} intensity={0.55} distance={8} />
        </>
      ) : null}

      {node.theme_variant === 'academy' ? (
        <>
          {[
            [-width * 0.25, -depth * 0.25],
            [width * 0.25, -depth * 0.25],
            [-width * 0.25, depth * 0.25],
            [width * 0.25, depth * 0.25],
          ].map(([x, z], index) => (
            <group key={index} position={[x, 0, z]}>
              <TemplateDisc radius={1.8} color={palette.foliage} />
              {[0, 1, 2, 3, 4].map((petal) => {
                const angle = (petal / 5) * Math.PI * 2;
                return (
                  <TemplateGlowOrb
                    key={petal}
                    position={[Math.cos(angle) * 1.0, 0.28, Math.sin(angle) * 1.0]}
                    radius={0.12}
                    color={palette.glow}
                    intensity={0.25}
                    distance={3}
                  />
                );
              })}
            </group>
          ))}
          <TemplateBox position={[0, 0.5, 0]} args={[0.7, 1.0, 0.7]} color={palette.structure} roughness={0.72} metalness={0.08} />
        </>
      ) : null}

      {node.theme_variant === 'forest' ? (
        <>
          <TemplateHedgePatch position={[-width * 0.28, 0.35, -depth * 0.28]} args={[width * 0.2, 0.7, depth * 0.2]} palette={palette} />
          <TemplateHedgePatch position={[width * 0.28, 0.35, depth * 0.28]} args={[width * 0.2, 0.7, depth * 0.2]} palette={palette} />
          <TemplateGlowOrb position={[0, 0.3, 0]} radius={0.1} color={palette.glow} intensity={0.2} distance={4} />
        </>
      ) : null}
    </TemplateNodeGroup>
  );
}

function MarketTemplate({ node }: { node: RenderModuleNode }) {
  const palette = themePalette(node.theme_variant);
  const width = numberParam(node.params, 'width', node.size[0]);
  const depth = numberParam(node.params, 'depth', node.size[2]);
  const stallColors = [palette.glow, palette.accent, palette.trim, '#ff6622', '#66ff22'];

  return (
    <TemplateNodeGroup node={node}>
      <TemplateSlab width={width} depth={depth} color={surfaceColor(node.surface_id, node.theme_variant)} />
      {[
        [-width * 0.3, -depth * 0.25],
        [0, -depth * 0.25],
        [width * 0.3, -depth * 0.25],
        [-width * 0.3, depth * 0.25],
        [0, depth * 0.25],
      ].map(([x, z], index) => {
        const awning = stallColors[index % stallColors.length];
        return (
          <group key={`${node.node_id}-stall-${index}`} position={[x, 0, z]}>
            <TemplateBox position={[0, 0.45, 0.2]} args={[width * 0.16, 0.9, 0.8]} color={palette.structure} />
            <TemplateBox
              position={[0, 1.3, -0.1]}
              args={[width * 0.18, 0.12, 1.3]}
              color={awning}
              emissive={awning}
              emissiveIntensity={0.35}
            />
            <pointLight position={[0, 1.2, 0]} intensity={0.45} color={awning} distance={4} />
          </group>
        );
      })}
      {[-0.35, -0.05, 0.25, 0.55].map((ratio, index) => (
        <TemplateBox
          key={index}
          position={[0, 4.5, ratio * depth]}
          args={[width, 0.04, 0.04]}
          color={palette.trim}
          roughness={0}
          emissive={palette.trim}
          emissiveIntensity={0.6}
        />
      ))}
    </TemplateNodeGroup>
  );
}

function SubwayTemplate({ node }: { node: RenderModuleNode }) {
  const palette = themePalette(node.theme_variant);
  const width = numberParam(node.params, 'width', node.size[0]);
  const depth = numberParam(node.params, 'depth', node.size[2]);

  return (
    <TemplateNodeGroup node={node}>
      <TemplateSlab width={width} depth={depth} color={surfaceColor(node.surface_id, node.theme_variant)} />
      <TemplateSlab width={Math.max(width * 0.5, 0.5)} depth={depth} color={palette.trim} y={0.01} />
      <TemplateBox position={[-width / 2 + 0.22, 2.4, 0]} args={[0.44, 4.8, depth]} color={palette.structure} />
      <TemplateBox position={[width / 2 - 0.22, 2.4, 0]} args={[0.44, 4.8, depth]} color={palette.structure} />
      {[-0.35, -0.15, 0.05, 0.25].map((ratio, index) => (
        <group key={index} position={[0, 4.5, ratio * depth]}>
          <TemplateBox position={[0, 0, 0]} args={[width * 0.8, 0.16, 0.4]} color={palette.glow} emissive={palette.glow} emissiveIntensity={0.6} />
          <pointLight intensity={0.8} color={palette.glow} distance={7} />
        </group>
      ))}
    </TemplateNodeGroup>
  );
}

function RuinsTemplate({ node }: { node: RenderModuleNode }) {
  const palette = themePalette(node.theme_variant);
  const width = numberParam(node.params, 'width', node.size[0]);
  const depth = numberParam(node.params, 'depth', node.size[2]);

  return (
    <TemplateNodeGroup node={node}>
      <TemplateSlab width={width} depth={depth} color={surfaceColor(node.surface_id, node.theme_variant)} />
      {[
        [-width * 0.28, depth * 0.28, 2.6],
        [width * 0.28, depth * 0.24, 2.1],
        [-width * 0.2, -depth * 0.26, 3.1],
        [width * 0.22, -depth * 0.24, 1.8],
      ].map(([x, z, h], index) => (
        <mesh key={`${node.node_id}-ruin-${index}`} position={[x, h / 2, z]} castShadow>
          <cylinderGeometry args={[0.28, 0.34, h, 8]} />
          <meshStandardMaterial color={palette.structure} roughness={0.92} />
        </mesh>
      ))}
      <mesh position={[0, 0.2, -1]} rotation={[0, 0.8, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.38, 0.38, 2.5, 8]} />
        <meshStandardMaterial color={palette.trim} roughness={0.9} />
      </mesh>
      <TemplateDisc radius={2} color={palette.glow} y={0.01} opacity={0.45} />
      <pointLight position={[0, 0.5, 0]} intensity={0.8} color={palette.glow} distance={8} />
      <TreeGroup count={8} spread={Math.max(width, depth) * 0.42} baseY={0} trunkColor={palette.wood} leafColor={palette.foliage} />
    </TemplateNodeGroup>
  );
}

function HollowTemplate({ node }: { node: RenderModuleNode }) {
  const palette = themePalette(node.theme_variant);
  const width = numberParam(node.params, 'width', node.size[0]);
  const depth = numberParam(node.params, 'depth', node.size[2]);
  const radius = Math.max(width, depth) * 0.38;

  return (
    <TemplateNodeGroup node={node}>
      <TemplateDisc radius={radius} color={surfaceColor(node.surface_id, node.theme_variant)} />
      {/* Root walls */}
      {[0, 1.2, 2.4, 3.6, 5.0].map((angle, i) => (
        <mesh key={`${node.node_id}-root-${i}`} position={[Math.cos(angle) * radius * 0.85, 1.8, Math.sin(angle) * radius * 0.85]} castShadow>
          <cylinderGeometry args={[0.3, 0.5, 3.6, 6]} />
          <meshStandardMaterial color={palette.wood} roughness={0.95} />
        </mesh>
      ))}
      <TemplateDisc radius={radius * 0.5} color={palette.glow} y={0.02} opacity={0.3} />
      <pointLight position={[0, 1.5, 0]} intensity={0.6} color={palette.glow} distance={8} />
      <TreeGroup count={6} spread={radius * 1.3} baseY={0} trunkColor={palette.wood} leafColor={palette.foliage} />
    </TemplateNodeGroup>
  );
}

function VaultRoomTemplate({ node }: { node: RenderModuleNode }) {
  const palette = themePalette(node.theme_variant);
  const width = numberParam(node.params, 'width', node.size[0]);
  const depth = numberParam(node.params, 'depth', node.size[2]);
  const wallHeight = 5;

  return (
    <TemplateNodeGroup node={node}>
      <TemplateSlab width={width} depth={depth} color={surfaceColor(node.surface_id, node.theme_variant)} />
      <TemplateBox position={[-width / 2 + 0.25, wallHeight / 2, 0]} args={[0.5, wallHeight, depth]} color={palette.structure} />
      <TemplateBox position={[width / 2 - 0.25, wallHeight / 2, 0]} args={[0.5, wallHeight, depth]} color={palette.structure} />
      {!hasOpening(node, 'north') && (
        <TemplateBox position={[0, wallHeight / 2, -depth / 2 + 0.25]} args={[width, wallHeight, 0.5]} color={palette.trim} />
      )}
      {!hasOpening(node, 'south') && (
        <TemplateBox position={[0, wallHeight / 2, depth / 2 - 0.25]} args={[width, wallHeight, 0.5]} color={palette.trim} />
      )}
      <TemplateBox position={[0, wallHeight + 0.1, 0]} args={[width, 0.2, depth]} color={palette.metal} metalness={0.4} />
      <pointLight position={[0, 3, 0]} intensity={0.4} color="#553322" distance={10} />
    </TemplateNodeGroup>
  );
}

function LoungeTemplate({ node }: { node: RenderModuleNode }) {
  const palette = themePalette(node.theme_variant);
  const width = numberParam(node.params, 'width', node.size[0]);
  const depth = numberParam(node.params, 'depth', node.size[2]);

  return (
    <TemplateNodeGroup node={node}>
      <TemplateSlab width={width} depth={depth} color={surfaceColor(node.surface_id, node.theme_variant)} />
      <TemplateBox position={[-width / 2 + 0.2, 2, 0]} args={[0.4, 4, depth]} color={palette.structure} />
      <TemplateBox position={[width / 2 - 0.2, 2, 0]} args={[0.4, 4, depth]} color={palette.structure} />
      <TemplateBox position={[0, 4.1, 0]} args={[width, 0.15, depth]} color={palette.metal} metalness={0.5} />
      {/* Neon strip lighting */}
      <TemplateSlab width={width * 0.8} depth={0.1} color={palette.glow} y={3.9} opacity={0.7} />
      <pointLight position={[0, 3.5, 0]} intensity={1.2} color={palette.glow} distance={12} />
      <pointLight position={[-width * 0.3, 1, depth * 0.2]} intensity={0.5} color="#ff44aa" distance={6} />
    </TemplateNodeGroup>
  );
}

function ObservatoryTemplate({ node }: { node: RenderModuleNode }) {
  const palette = themePalette(node.theme_variant);
  const width = numberParam(node.params, 'width', node.size[0]);
  const depth = numberParam(node.params, 'depth', node.size[2]);
  const radius = Math.min(width, depth) * 0.45;

  return (
    <TemplateNodeGroup node={node}>
      <TemplateDisc radius={radius} color={surfaceColor(node.surface_id, node.theme_variant)} />
      {/* Low walls */}
      {Array.from({ length: 8 }).map((_, i) => {
        const angle = (i / 8) * Math.PI * 2;
        return (
          <mesh key={`${node.node_id}-wall-${i}`} position={[Math.cos(angle) * radius * 0.92, 1.2, Math.sin(angle) * radius * 0.92]} castShadow>
            <boxGeometry args={[1.2, 2.4, 0.3]} />
            <meshStandardMaterial color={palette.structure} roughness={0.85} />
          </mesh>
        );
      })}
      {/* Central telescope pillar */}
      <mesh position={[0, 2, 0]} castShadow>
        <cylinderGeometry args={[0.3, 0.4, 4, 8]} />
        <meshStandardMaterial color={palette.metal} metalness={0.6} roughness={0.3} />
      </mesh>
      <TemplateGlowOrb position={[0, 4.2, 0]} radius={0.4} color={palette.glow} intensity={1.5} distance={12} />
    </TemplateNodeGroup>
  );
}

const MODULE_TEMPLATES: Record<string, ModuleTemplateEntry> = {
  path_segment: { render: PathSegmentTemplate },
  clearing: { render: ClearingTemplate },
  vista_platform: { render: VistaPlatformTemplate },
  courtyard: { render: CourtyardTemplate },
  corridor: { render: CorridorTemplate },
  tower: { render: TowerTemplate },
  library: { render: LibraryTemplate },
  plaza: { render: PlazaTemplate },
  alley: { render: AlleyTemplate },
  rooftop: { render: RooftopTemplate },
  garden: { render: GardenTemplate },
  market: { render: MarketTemplate },
  subway: { render: SubwayTemplate },
  ruins: { render: RuinsTemplate },
  hollow: { render: HollowTemplate },
  vault_room: { render: VaultRoomTemplate },
  lounge: { render: LoungeTemplate },
  observatory: { render: ObservatoryTemplate },
};

const PROP_TEMPLATES: Record<string, PropTemplateComponent> = {
  lantern: ({ node }) => <LanternProp position={positionWithOffset(node.world_position, node.anchor_offset)} />,
  torch: ({ node }) => <WallTorchProp position={positionWithOffset(node.world_position, node.anchor_offset)} />,
  stool: ({ node }) => <CampStoolProp position={positionWithOffset(node.world_position, node.anchor_offset)} />,
  statue: ({ node }) => <KnightStatueProp position={positionWithOffset(node.world_position, node.anchor_offset)} />,
  sign: ({ node }) => <NeonSignProp position={positionWithOffset(node.world_position, node.anchor_offset)} />,
  holoboard: ({ node }) => <HoloboardProp position={positionWithOffset(node.world_position, node.anchor_offset)} />,
  obelisk: ({ node }) => <RuneObeliskProp position={positionWithOffset(node.world_position, node.anchor_offset)} />,
  mushroom: ({ node }) => <GlowingMushroomProp position={positionWithOffset(node.world_position, node.anchor_offset)} />,
  tome: ({ node }) => <AncientTomeProp position={positionWithOffset(node.world_position, node.anchor_offset)} />,
  crystal: ({ node }) => <MagicCrystalProp position={positionWithOffset(node.world_position, node.anchor_offset)} />,
  fountain: ({ node }) => <StoneFountainProp position={positionWithOffset(node.world_position, node.anchor_offset)} />,
  vendor_stall: ({ node }) => <VendorStallProp position={positionWithOffset(node.world_position, node.anchor_offset)} />,
  crystal_orb: ({ node }) => <CrystalOrbProp position={positionWithOffset(node.world_position, node.anchor_offset)} />,
  barrel: ({ node }) => <BarrelProp position={positionWithOffset(node.world_position, node.anchor_offset)} />,
  bench: ({ node }) => <BenchProp position={positionWithOffset(node.world_position, node.anchor_offset)} />,
  campfire: ({ node }) => <CampfireProp position={positionWithOffset(node.world_position, node.anchor_offset)} />,
  rack: ({ node }) => <ScrollRackProp position={positionWithOffset(node.world_position, node.anchor_offset)} />,
  pillar: ({ node }) => <StonePillarProp position={positionWithOffset(node.world_position, node.anchor_offset)} />,
  pedestal: ({ node }) => <ArcanePedestalProp position={positionWithOffset(node.world_position, node.anchor_offset)} />,
  brazier: ({ node }) => <IronBrazierProp position={positionWithOffset(node.world_position, node.anchor_offset)} />,
  basket: ({ node }) => <HerbBasketProp position={positionWithOffset(node.world_position, node.anchor_offset)} />,
  chest: ({ node }) => <TreasureChestProp position={positionWithOffset(node.world_position, node.anchor_offset)} />,
  crate: ({ node }) => <SupplyCrateProp position={positionWithOffset(node.world_position, node.anchor_offset)} />,
};

function RenderPlanModule({ node }: { node: RenderModuleNode }) {
  const templateEntry = MODULE_TEMPLATES[node.template_id];

  if (!templateEntry) {
    const legacyVariant = renderLegacyVariantModule(node);

    if (legacyVariant) {
      return legacyVariant;
    }

    return (
      <TemplateFallbackBox
        transform={{
          position: toXYZ(node.transform.position),
          rotation: toXYZ(node.transform.rotation),
          scale: toXYZ(node.transform.scale),
        }}
        size={toXYZ(node.size)}
        color="#5a6f8f"
      />
    );
  }

  const Component = templateEntry.render;
  return <Component node={node} />;
}

function RenderPlanProp({ node }: { node: RenderPropNode }) {
  const Component = PROP_TEMPLATES[node.template_id];

  if (!Component) {
    return (
      <mesh position={positionWithOffset(node.world_position, node.anchor_offset)} castShadow>
        <sphereGeometry args={[0.35, 12, 10]} />
        <meshStandardMaterial color="#9fd6ff" emissive="#9fd6ff" emissiveIntensity={0.4} roughness={0.3} />
      </mesh>
    );
  }

  return <Component node={node} />;
}

function RenderPlanLight({ node }: { node: RenderLightNode }) {
  if (node.light_type === 'ambient') {
    return <ambientLight intensity={node.intensity} color={node.color} />;
  }

  if (node.light_type === 'directional') {
    return (
      <directionalLight
        position={toXYZ(node.position ?? [8, 12, 8])}
        intensity={node.intensity}
        color={node.color}
        castShadow
      />
    );
  }

  return (
    <pointLight
      position={toXYZ(node.position ?? [0, 2, 0])}
      intensity={node.intensity}
      color={node.color}
      distance={node.distance}
    />
  );
}

function WorldAtmosphere({ paletteId }: { paletteId: string }) {
  const preset =
    paletteId in ATMOSPHERE_PRESETS
      ? ATMOSPHERE_PRESETS[paletteId as WorldThemeId | 'default']
      : ATMOSPHERE_PRESETS.default;

  return (
    <>
      <ambientLight intensity={preset.ambient.intensity} color={preset.ambient.color} />
      <directionalLight
        position={preset.directional.position}
        intensity={preset.directional.intensity}
        color={preset.directional.color}
        castShadow
      />
      {preset.accents?.map((accent: AtmosphereAccent, index: number) => (
        <pointLight
          key={`${paletteId}-${index}`}
          position={accent.position}
          intensity={accent.intensity}
          color={accent.color}
          distance={accent.distance}
        />
      ))}
    </>
  );
}

function RenderPlanWorld({ manifest }: { manifest: CompiledSceneManifest }) {
  const moduleNodes = manifest.render_plan.nodes.filter(
    (node): node is RenderModuleNode => node.kind === 'module_recipe'
  );
  const propNodes = manifest.render_plan.nodes.filter(
    (node): node is RenderPropNode => node.kind === 'prop_recipe'
  );
  const lightNodes = manifest.render_plan.nodes.filter(
    (node): node is RenderLightNode => node.kind === 'light'
  );

  return (
    <>
      <WorldAtmosphere paletteId={manifest.render_plan.theme.palette_id} />

      {moduleNodes.map((node) => (
        <RenderPlanModule key={node.node_id} node={node} />
      ))}

      {propNodes.map((node) => (
        <RenderPlanProp key={node.node_id} node={node} />
      ))}

      {lightNodes.map((node) => (
        <RenderPlanLight key={node.node_id} node={node} />
      ))}
    </>
  );
}

// ─── Main renderer ────────────────────────────────────────────────────────────

export function WorldModuleRenderer({ manifest }: WorldModuleRendererProps) {
  if (manifest.render_plan) {
    return <RenderPlanWorld manifest={manifest} />;
  }

  return (
    <>
      <WorldAtmosphere paletteId={paletteIdForWorld(manifest.world_family)} />

      {manifest.modules.map((mod) => (
        <WorldModule key={mod.instance_id} mod={mod} />
      ))}

      {manifest.props.map((prop, i) => (
        <WorldProp key={`${prop.prop_id}-${i}`} prop={prop} />
      ))}
    </>
  );
}

export default WorldModuleRenderer;
