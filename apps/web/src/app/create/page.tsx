'use client';

import { useState, useCallback, useEffect, useRef } from 'react';
import { Canvas } from '@react-three/fiber';
import { useThree } from '@react-three/fiber';
import { OrbitControls, Environment, Grid } from '@react-three/drei';
import Link from 'next/link';
import type { CompiledSceneManifest, SceneSpecDraft } from '@world-gen/scene-schema';
import { WorldModuleRenderer } from '@/components/scene/WorldModuleRenderer';

// ─── Visual feedback from K2 vision model ─────────────────────────────────────
interface K2Feedback {
  text: string;
  issues: string[];
}

// ─── Screenshot capture — must live inside <Canvas> to access useThree ────────
interface ScreenshotCaptureProps {
  onCapture: (base64: string) => void;
}

function ScreenshotCapture({ onCapture }: ScreenshotCaptureProps) {
  const { gl } = useThree();
  const firedRef = useRef(false);

  useEffect(() => {
    if (firedRef.current) return;
    const timer = setTimeout(() => {
      if (firedRef.current) return;
      firedRef.current = true;
      try {
        const dataUrl = gl.domElement.toDataURL('image/png');
        // Strip the "data:image/png;base64," prefix
        const base64 = dataUrl.replace(/^data:image\/png;base64,/, '');
        onCapture(base64);
      } catch {
        // Canvas may be tainted or unavailable — silently skip
      }
    }, 2000);
    return () => clearTimeout(timer);
  }, [gl, onCapture]);

  return null;
}

// ─── API response shape ────────────────────────────────────────────────────────
interface ToolResult {
  tool_name: string;
  ok: boolean;
  payload: {
    ok?: boolean;
    manifest?: CompiledSceneManifest;
    issues?: unknown[];
    [key: string]: unknown;
  };
}

interface PlannerResponse {
  director_turn?: {
    draft?: SceneSpecDraft;
    notes?: string;
  };
  tool_results?: ToolResult[];
  compiled_manifest?: CompiledSceneManifest;
  error?: string;
  detail?: string;
  feedback_critique?: string | null;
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
  const [feedback, setFeedback] = useState<K2Feedback | null>(null);
  const [feedbackOpen, setFeedbackOpen] = useState(true);
  const capturedRef = useRef(false);

  const handleCapture = useCallback(async (base64: string) => {
    if (!manifest || capturedRef.current) return;
    capturedRef.current = true;
    try {
      const res = await fetch('/api/scene-feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          screenshot_base64: base64,
          manifest,
          original_prompt: prompt,
        }),
        signal: AbortSignal.timeout(30_000),
      });
      if (!res.ok) return;
      const data = await res.json() as { ok: boolean; feedback: string; issues: string[] };
      if (data.ok && data.feedback) {
        setFeedback({ text: data.feedback, issues: data.issues ?? [] });
        setFeedbackOpen(true);
      }
    } catch {
      // Silently swallow — feedback is non-critical
    }
  }, [manifest, prompt]);

  const handleBuild = useCallback(async () => {
    if (!prompt.trim() || pageState === 'loading') return;

    setPageState('loading');
    setManifest(null);
    setDraft(null);
    setNotes('');
    setErrorMsg('');
    setFeedback(null);
    capturedRef.current = false;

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

      // Extract compiled manifest — prefer top-level field, fall back to tool_results payload
      const extractedManifest =
        data.compiled_manifest ??
        data.tool_results?.find(
          (r) => r.tool_name === 'compile_scene' && r.ok && r.payload?.manifest
        )?.payload?.manifest ??
        null;
      setManifest(extractedManifest);
      setDraft(data.director_turn?.draft ?? null);
      setNotes(data.director_turn?.notes ?? '');

      if (data.feedback_critique) {
        setFeedback({
          text: data.feedback_critique,
          issues: [],
        });
        setFeedbackOpen(true);
      }
      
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
            {manifest ? <WorldModuleRenderer manifest={manifest} /> : <PlaceholderScene />}
            <OrbitControls
              target={[0, 1, 0]}
              maxPolarAngle={Math.PI / 2.1}
              minDistance={4}
              maxDistance={40}
            />
            {manifest && <ScreenshotCapture onCapture={handleCapture} />}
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

          {/* K2 Vision Feedback panel */}
          {feedback && (
            <div
              className="absolute bottom-16 right-6 z-10 w-80 bg-black/70 backdrop-blur-sm
                          border border-white/10 rounded-xl overflow-hidden"
            >
              <button
                onClick={() => setFeedbackOpen((o) => !o)}
                className="w-full flex items-center justify-between px-4 py-2.5
                           text-white/70 hover:text-white/90 transition-colors"
              >
                <span className="text-xs font-semibold uppercase tracking-wider">
                  K2 analyzed your world
                </span>
                <span className="text-white/40 text-[10px]">{feedbackOpen ? '▲' : '▼'}</span>
              </button>

              {feedbackOpen && (
                <div className="px-4 pb-4 space-y-2.5">
                  <p className="text-white/70 text-xs leading-relaxed">{feedback.text}</p>
                  {feedback.issues.length > 0 && (
                    <ul className="space-y-1">
                      {feedback.issues.map((issue, i) => (
                        <li key={i} className="flex gap-2 text-xs text-amber-400/80 leading-snug">
                          <span className="shrink-0 mt-0.5">•</span>
                          <span>{issue}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
          )}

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
