'use client';

import { useState, useCallback } from 'react';
import { Canvas } from '@react-three/fiber';
import { OrbitControls, Environment, Grid } from '@react-three/drei';
import Link from 'next/link';
import type { CompiledSceneManifest, SceneSpecDraft } from '@world-gen/scene-schema';

// ─── API response shape ────────────────────────────────────────────────────────
interface PlannerResponse {
  director_turn?: {
    draft?: SceneSpecDraft;
    notes?: string;
  };
  tool_results?: Array<{
    tool_name: string;
    ok: boolean;
    manifest?: CompiledSceneManifest;
    issues?: unknown[];
  }>;
  error?: string;
  detail?: string;
}

// ─── World colors by family ────────────────────────────────────────────────────
const FAMILY_COLORS: Record<string, { module: string; prop: string }> = {
  magical_forest: { module: '#345f4a', prop: '#ffd86b' },
  enchanted_castle: { module: '#8b7355', prop: '#ff6600' },
  neon_city: { module: '#1a1a2e', prop: '#ff00ff' },
};
const DEFAULT_COLORS = { module: '#334455', prop: '#88aaff' };

// ─── Scene renderer ────────────────────────────────────────────────────────────
function GeneratedScene({ manifest }: { manifest: CompiledSceneManifest }) {
  const colors = FAMILY_COLORS[manifest.world_family] ?? DEFAULT_COLORS;

  return (
    <>
      <ambientLight intensity={0.4} color="#6080c0" />
      <directionalLight position={[8, 12, 8]} intensity={0.9} color="#c0d8ff" castShadow />
      <pointLight position={[-5, 3, 2]} intensity={1.5} color="#ff9944" distance={12} />

      <Environment preset="night" />

      <Grid
        args={[40, 40]}
        cellSize={1}
        cellThickness={0.4}
        cellColor="#202040"
        sectionSize={5}
        sectionThickness={0.8}
        sectionColor="#303060"
        fadeDistance={30}
      />

      {/* Ground */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow position={[0, -0.01, 0]}>
        <planeGeometry args={[60, 60]} />
        <meshStandardMaterial color="#080820" roughness={1} />
      </mesh>

      {/* Modules — use resolved transform from manifest */}
      {manifest.modules.map((mod) => (
        <mesh
          key={mod.instance_id}
          position={mod.transform.position}
          rotation={mod.transform.rotation}
          scale={mod.transform.scale}
          castShadow
          receiveShadow
        >
          <boxGeometry args={[mod.size[0], mod.size[1], mod.size[2]]} />
          <meshStandardMaterial
            color={mod.color}
            roughness={0.8}
            metalness={0.1}
            transparent
            opacity={0.85}
          />
        </mesh>
      ))}

      {/* Props */}
      {manifest.props.map((prop, i) => (
        <mesh
          key={`${prop.prop_id}-${i}`}
          position={prop.world_position}
          castShadow
        >
          <sphereGeometry args={[0.4, 12, 12]} />
          <meshStandardMaterial
            color={colors.prop}
            emissive={colors.prop}
            emissiveIntensity={0.6}
            roughness={0.2}
          />
        </mesh>
      ))}
    </>
  );
}

// ─── Fallback canvas when manifest is unavailable ─────────────────────────────
function PlaceholderScene() {
  return (
    <>
      <ambientLight intensity={0.5} />
      <Environment preset="night" />
      <Grid args={[30, 30]} position={[0, 0, 0]} />
    </>
  );
}

// ─── Main page ─────────────────────────────────────────────────────────────────
type PageState = 'idle' | 'loading' | 'result' | 'error';

const LOADING_STEPS = [
  'K2 is reasoning about your world...',
  'Selecting modules and atmosphere...',
  'Validating scene layout...',
  'Compiling world manifest...',
] as const;

export default function CreatePage() {
  const [prompt, setPrompt] = useState('');
  const [pageState, setPageState] = useState<PageState>('idle');
  const [manifest, setManifest] = useState<CompiledSceneManifest | null>(null);
  const [draft, setDraft] = useState<SceneSpecDraft | null>(null);
  const [notes, setNotes] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [loadingStep, setLoadingStep] = useState(0);

  const handleBuild = useCallback(async () => {
    if (!prompt.trim() || pageState === 'loading') return;

    setPageState('loading');
    setManifest(null);
    setDraft(null);
    setNotes('');
    setErrorMsg('');

    let stepIdx = 0;
    setLoadingStep(stepIdx);
    const stepInterval = setInterval(() => {
      stepIdx = Math.min(stepIdx + 1, LOADING_STEPS.length - 1);
      setLoadingStep(stepIdx);
    }, 3000);

    try {
      const res = await fetch('/api/orchestrate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: prompt.trim(), max_iterations: 3 }),
      });

      clearInterval(stepInterval);
      const data: PlannerResponse = await res.json();

      if (!res.ok || data.error) {
        const msg = data.detail ?? data.error ?? `HTTP ${res.status}`;
        setErrorMsg(msg);
        setPageState('error');
        return;
      }

      // Extract compiled manifest from tool_results
      const compileResult = data.tool_results?.find(
        (r) => r.tool_name === 'compile_scene' && r.ok && r.manifest
      );
      const extractedManifest = compileResult?.manifest ?? null;
      setManifest(extractedManifest);
      setDraft(data.director_turn?.draft ?? null);
      setNotes(data.director_turn?.notes ?? '');
      setPageState('result');
    } catch (err) {
      clearInterval(stepInterval);
      setErrorMsg(err instanceof Error ? err.message : 'Unknown error');
      setPageState('error');
    }
  }, [prompt, pageState]);

  return (
    <main
      className="w-screen h-screen relative overflow-hidden"
      style={{ background: '#050510' }}
    >
      {/* Back link */}
      <Link
        href="/"
        className="absolute top-4 left-4 z-20 text-white/40 hover:text-white/80 text-sm transition-colors"
      >
        ← Back
      </Link>

      {/* ── IDLE / ERROR: prompt input ── */}
      {(pageState === 'idle' || pageState === 'error') && (
        <div className="absolute inset-0 flex flex-col items-center justify-center z-10 px-6">
          <h1 className="text-4xl font-bold text-white mb-2 tracking-tight">
            Build Your World
          </h1>
          <p className="text-white/40 text-sm mb-10">
            Describe any world — K2 will reason and build it for you
          </p>

          <div className="w-full max-w-2xl">
            <textarea
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) handleBuild();
              }}
              placeholder="moonlit magical forest with glowing lanterns and a wizard companion..."
              className="w-full h-28 bg-white/5 border border-white/10 rounded-xl px-4 py-3
                         text-white placeholder-white/25 text-sm resize-none
                         focus:outline-none focus:border-white/30 focus:bg-white/8"
            />

            {pageState === 'error' && (
              <p className="text-red-400/80 text-xs mt-2 px-1">{errorMsg}</p>
            )}

            <button
              onClick={handleBuild}
              disabled={!prompt.trim()}
              className="mt-4 w-full py-3 rounded-xl font-semibold text-sm
                         bg-indigo-600 hover:bg-indigo-500 disabled:bg-white/5
                         disabled:text-white/20 text-white transition-colors
                         shadow-lg shadow-indigo-900/40"
            >
              Build World
            </button>
            <p className="text-white/20 text-xs text-center mt-2">⌘+Enter to build</p>
          </div>
        </div>
      )}

      {/* ── LOADING ── */}
      {pageState === 'loading' && (
        <div className="absolute inset-0 flex flex-col items-center justify-center z-10">
          <div
            className="w-12 h-12 rounded-full border-2 border-indigo-500/30 border-t-indigo-400
                        animate-spin mb-6"
          />
          <p className="text-white/70 text-sm font-medium animate-pulse">
            {LOADING_STEPS[loadingStep]}
          </p>
          <p className="text-white/25 text-xs mt-2">&ldquo;{prompt}&rdquo;</p>
        </div>
      )}

      {/* ── RESULT: 3D canvas + metadata ── */}
      {pageState === 'result' && (
        <>
          {/* 3D Canvas */}
          <Canvas
            camera={{ position: [0, 8, 18], fov: 50 }}
            shadows
            className="absolute inset-0"
          >
            {manifest ? <GeneratedScene manifest={manifest} /> : <PlaceholderScene />}
            <OrbitControls
              target={[0, 1, 0]}
              maxPolarAngle={Math.PI / 2.1}
              minDistance={4}
              maxDistance={40}
            />
          </Canvas>

          {/* Metadata overlay */}
          <div
            className="absolute top-14 left-4 z-10 bg-black/60 backdrop-blur-sm
                        border border-white/10 rounded-xl p-4 max-w-xs text-xs space-y-1.5"
          >
            <p className="text-white/60 font-semibold uppercase tracking-wider text-[10px]">
              Generated Scene
            </p>
            {draft?.world_family && (
              <p className="text-white/80">
                <span className="text-white/40">World:</span> {draft.world_family}
              </p>
            )}
            {manifest && (
              <>
                <p className="text-white/80">
                  <span className="text-white/40">Modules:</span> {manifest.modules.length}
                </p>
                <p className="text-white/80">
                  <span className="text-white/40">Props:</span> {manifest.props.length}
                </p>
                <p className="text-white/80">
                  <span className="text-white/40">Budget:</span>{' '}
                  {manifest.budget.total_points}/{manifest.budget.max_budget_points} pts
                </p>
              </>
            )}
            {draft?.atmosphere?.skybox && (
              <p className="text-white/80">
                <span className="text-white/40">Sky:</span> {draft.atmosphere.skybox}
              </p>
            )}
            {!manifest && (
              <p className="text-yellow-400/70 text-[10px]">
                Scene compiled — start orchestrator to render live
              </p>
            )}
            {notes && (
              <p className="text-white/30 text-[10px] mt-2 border-t border-white/10 pt-2 leading-relaxed">
                {notes}
              </p>
            )}
          </div>

          {/* Controls hint */}
          <div
            className="absolute bottom-4 left-1/2 -translate-x-1/2 z-10
                        text-white/30 text-xs text-center pointer-events-none"
          >
            <p>Orbit: drag · Zoom: scroll</p>
          </div>

          {/* Build another */}
          <button
            onClick={() => setPageState('idle')}
            className="absolute bottom-6 right-6 z-10 px-4 py-2 rounded-lg text-xs
                       bg-white/5 hover:bg-white/10 text-white/50 hover:text-white/80
                       border border-white/10 transition-colors"
          >
            Build Another
          </button>
        </>
      )}
    </main>
  );
}
