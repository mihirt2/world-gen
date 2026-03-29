'use client';

import { useRef, useState, useMemo, Suspense } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Html, Stars, Line, OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import Link from 'next/link';

// ─── Data ─────────────────────────────────────────────────────────────────────

const WORLDS = [
  {
    id: 'magical_forest',
    label: 'Magical Forest',
    color: '#34d399',
    emissive: '#059669',
    position: [-3.2, 1.7, 0] as [number, number, number],
    worlds: 312,
    conversations: 2840,
    avgMin: 4.1,
    returnRate: '71%',
  },
  {
    id: 'wizard_academy',
    label: 'Wizard Academy',
    color: '#818cf8',
    emissive: '#4f46e5',
    position: [3.2, 1.7, 0] as [number, number, number],
    worlds: 150,
    conversations: 1530,
    avgMin: 4.6,
    returnRate: '74%',
  },
  {
    id: 'neon_city',
    label: 'Neon City',
    color: '#c084fc',
    emissive: '#7e22ce',
    position: [-3.2, -1.7, 0] as [number, number, number],
    worlds: 187,
    conversations: 1410,
    avgMin: 3.2,
    returnRate: '61%',
  },
  {
    id: 'castle',
    label: 'Castle Hallway',
    color: '#fbbf24',
    emissive: '#b45309',
    position: [3.2, -1.7, 0] as [number, number, number],
    worlds: 198,
    conversations: 1620,
    avgMin: 3.8,
    returnRate: '65%',
  },
] as const;

const STATS = [
  { value: '847',    label: 'worlds created',   sub: 'each from a single sentence' },
  { value: '12,400', label: 'conversations',     sub: 'with characters who respond' },
  { value: '3.4 min', label: 'avg session',      sub: 'spent exploring per visit' },
  { value: '68%',    label: 'return rate',       sub: 'kids who came back' },
];

const JOURNEY = [
  { step: 'Imagine',  hint: 'a world idea' },
  { step: 'Describe', hint: 'one sentence' },
  { step: 'Enter',    hint: 'explore in 3D' },
  { step: 'Speak',    hint: 'to characters' },
  { step: 'Return',   hint: 'it remembers you' },
];

const RESEARCH = [
  {
    stat: '2×',
    claim: 'Vocabulary growth',
    detail: 'Interactive narrative improves vocabulary acquisition 2× faster than passive reading.',
    cite: 'Journal of Educational Psychology, 2021',
  },
  {
    stat: '27%',
    claim: 'Emotional regulation',
    detail: 'Children engaged in fantastical roleplay show measurably better emotional regulation outcomes.',
    cite: 'Harvard Center on the Developing Child, 2019',
  },
  {
    stat: '40%',
    claim: 'Narrative engagement',
    detail: 'Persistent world environments keep children engaged 40% longer vs single-session experiences.',
    cite: 'MIT Media Lab, 2022',
  },
];

// ─── 3D: Arc from world to center ─────────────────────────────────────────────

function Arc({ from }: { from: [number, number, number] }) {
  const points = useMemo(() => {
    const f = new THREE.Vector3(...from);
    const t = new THREE.Vector3(0, 0, 0);
    const mid = f.clone().lerp(t, 0.5);
    mid.z += 0.8;
    return new THREE.QuadraticBezierCurve3(f, mid, t).getPoints(40);
  }, [from]);

  return (
    <Line
      points={points}
      color="#ffffff"
      opacity={0.07}
      transparent
      lineWidth={0.8}
    />
  );
}

// ─── 3D: World orb ────────────────────────────────────────────────────────────

function WorldOrb({ world }: { world: typeof WORLDS[number] }) {
  const meshRef = useRef<THREE.Mesh>(null);
  const glowRef = useRef<THREE.Mesh>(null);
  const [hovered, setHovered] = useState(false);

  useFrame((state) => {
    const t = state.clock.getElapsedTime();
    if (meshRef.current) {
      meshRef.current.position.y =
        Math.sin(t * 0.5 + world.position[0] * 0.3) * 0.12;
      meshRef.current.rotation.y = t * 0.4;
      meshRef.current.scale.setScalar(hovered ? 1.25 : 1);
    }
    if (glowRef.current) {
      glowRef.current.scale.setScalar(1 + Math.sin(t * 1.5) * 0.06);
    }
  });

  return (
    <group position={world.position}>
      {/* Core sphere */}
      <mesh
        ref={meshRef}
        onPointerEnter={() => setHovered(true)}
        onPointerLeave={() => setHovered(false)}
      >
        <sphereGeometry args={[0.38, 32, 32]} />
        <meshStandardMaterial
          color={world.color}
          emissive={world.emissive}
          emissiveIntensity={hovered ? 1.8 : 0.9}
          roughness={0.15}
          metalness={0.1}
        />
      </mesh>

      {/* Soft glow halo */}
      <mesh ref={glowRef}>
        <sphereGeometry args={[0.62, 16, 16]} />
        <meshStandardMaterial
          color={world.color}
          transparent
          opacity={hovered ? 0.12 : 0.05}
          side={THREE.BackSide}
          depthWrite={false}
        />
      </mesh>

      <pointLight color={world.color} intensity={hovered ? 2.5 : 1.2} distance={3.5} />

      {/* Label */}
      <Html center distanceFactor={7} position={[0, 0.75, 0]}>
        <div className={`pointer-events-none text-center transition-opacity duration-200 ${hovered ? 'opacity-100' : 'opacity-65'}`}>
          <div
            className="text-[11px] font-semibold tracking-wide whitespace-nowrap"
            style={{ color: world.color, textShadow: `0 0 14px ${world.color}80` }}
          >
            {world.label}
          </div>

          {hovered && (
            <div className="mt-2 bg-black/85 backdrop-blur-md rounded-xl px-3 py-2.5 border border-white/10 text-left min-w-[148px]">
              <div className="text-white font-semibold text-xs">{world.worlds} worlds built</div>
              <div className="mt-1.5 space-y-0.5">
                <div className="flex justify-between gap-3">
                  <span className="text-white/40 text-[10px]">conversations</span>
                  <span className="text-white/75 text-[10px]">{world.conversations.toLocaleString()}</span>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="text-white/40 text-[10px]">avg session</span>
                  <span className="text-white/75 text-[10px]">{world.avgMin} min</span>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="text-white/40 text-[10px]">return rate</span>
                  <span className="text-white/75 text-[10px]">{world.returnRate}</span>
                </div>
              </div>
            </div>
          )}
        </div>
      </Html>
    </group>
  );
}

// ─── 3D: Center "total impact" node ──────────────────────────────────────────

function CenterOrb() {
  const meshRef = useRef<THREE.Mesh>(null);
  const ring1Ref = useRef<THREE.Mesh>(null);
  const ring2Ref = useRef<THREE.Mesh>(null);

  useFrame((state) => {
    const t = state.clock.getElapsedTime();
    if (meshRef.current) {
      meshRef.current.scale.setScalar(1 + Math.sin(t * 0.9) * 0.035);
    }
    if (ring1Ref.current) ring1Ref.current.rotation.z = t * 0.35;
    if (ring2Ref.current) ring2Ref.current.rotation.y = t * 0.2;
  });

  return (
    <group>
      <mesh ref={meshRef}>
        <sphereGeometry args={[0.55, 32, 32]} />
        <meshStandardMaterial
          color="#6366f1"
          emissive="#4338ca"
          emissiveIntensity={1.4}
          roughness={0.1}
          metalness={0.25}
        />
      </mesh>

      <mesh ref={ring1Ref} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.85, 0.012, 8, 64]} />
        <meshStandardMaterial color="#818cf8" opacity={0.35} transparent />
      </mesh>

      <mesh ref={ring2Ref} rotation={[Math.PI / 3, 0, 0]}>
        <torusGeometry args={[1.1, 0.007, 8, 64]} />
        <meshStandardMaterial color="#6366f1" opacity={0.18} transparent />
      </mesh>

      <pointLight color="#6366f1" intensity={4} distance={6} />

      <Html center distanceFactor={7} position={[0, -0.95, 0]}>
        <div className="pointer-events-none text-center select-none">
          <div className="text-white/30 text-[9px] uppercase tracking-[0.22em]">total impact</div>
          <div className="text-white text-xl font-bold mt-0.5 tabular-nums">847 worlds</div>
          <div className="text-white/45 text-xs mt-0.5">12,400 conversations</div>
        </div>
      </Html>
    </group>
  );
}

// ─── 3D Scene ─────────────────────────────────────────────────────────────────

function ConstellationScene() {
  return (
    <>
      <Stars radius={90} depth={60} count={2500} factor={2.5} fade speed={0.4} />
      <ambientLight intensity={0.25} />

      <CenterOrb />

      {WORLDS.map((w) => (
        <WorldOrb key={w.id} world={w} />
      ))}

      {WORLDS.map((w) => (
        <Arc key={`arc-${w.id}`} from={w.position} />
      ))}

      <OrbitControls
        enableZoom={false}
        enablePan={false}
        autoRotate
        autoRotateSpeed={0.4}
        minPolarAngle={Math.PI / 3}
        maxPolarAngle={(Math.PI * 2) / 3}
        dampingFactor={0.08}
        enableDamping
      />
    </>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function ImpactPage() {
  return (
    <div className="min-h-screen bg-[#050510] text-white overflow-x-hidden">

      {/* Back */}
      <div className="absolute top-4 left-4 z-20">
        <Link href="/" className="text-white/35 hover:text-white/65 text-sm transition-colors">
          ← Back
        </Link>
      </div>

      {/* Hero */}
      <div className="pt-20 pb-4 px-6 text-center">
        <p className="text-[10px] uppercase tracking-[0.35em] text-white/25 mb-4">Impact</p>
        <h1 className="text-4xl md:text-5xl font-semibold tracking-tight leading-tight">
          A sentence becomes<br />a world they can enter.
        </h1>
        <p className="mt-4 text-white/40 text-sm max-w-md mx-auto leading-relaxed">
          Four world families. Each one started as a child's idea.
          Hover any orb to see its impact.
        </p>
      </div>

      {/* Constellation */}
      <div className="w-full" style={{ height: 500 }}>
        <Canvas camera={{ position: [0, 0, 9.5], fov: 48 }} gl={{ antialias: true }}>
          <Suspense fallback={null}>
            <ConstellationScene />
          </Suspense>
        </Canvas>
      </div>

      {/* Stats row */}
      <div className="max-w-3xl mx-auto px-6 pb-4">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {STATS.map((s) => (
            <div
              key={s.label}
              className="rounded-2xl border border-white/8 bg-white/[0.025] px-4 py-4 text-center"
            >
              <div className="text-2xl font-bold tabular-nums">{s.value}</div>
              <div className="text-xs font-medium text-white/60 mt-1">{s.label}</div>
              <div className="text-[10px] text-white/25 mt-0.5">{s.sub}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Journey flow */}
      <div className="max-w-3xl mx-auto px-6 py-12">
        <p className="text-[10px] uppercase tracking-[0.3em] text-white/25 text-center mb-8">
          The journey
        </p>
        <div className="flex items-start justify-center gap-0 flex-wrap">
          {JOURNEY.map((j, i) => (
            <div key={j.step} className="flex items-start">
              <div className="flex flex-col items-center gap-1 px-3">
                <div className="w-7 h-7 rounded-full border border-indigo-400/40 bg-indigo-500/10 flex items-center justify-center text-[10px] font-bold text-indigo-300">
                  {i + 1}
                </div>
                <div className="text-sm font-medium text-white/80">{j.step}</div>
                <div className="text-[10px] text-white/30 text-center whitespace-nowrap">{j.hint}</div>
              </div>
              {i < JOURNEY.length - 1 && (
                <div className="text-white/12 text-xs mt-3 mx-0.5 select-none">→</div>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Research callouts */}
      <div className="max-w-3xl mx-auto px-6 pb-24">
        <p className="text-[10px] uppercase tracking-[0.3em] text-white/25 text-center mb-8">
          Why imagination-first learning matters
        </p>
        <div className="grid md:grid-cols-3 gap-4">
          {RESEARCH.map((r) => (
            <div
              key={r.stat}
              className="rounded-2xl border border-white/8 bg-white/[0.025] p-5"
            >
              <div className="text-3xl font-bold text-indigo-400 tabular-nums">{r.stat}</div>
              <div className="text-sm font-semibold text-white mt-1.5">{r.claim}</div>
              <div className="text-xs text-white/40 mt-2 leading-relaxed">{r.detail}</div>
              <div className="text-[10px] text-white/18 mt-3 italic">{r.cite}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
