'use client';

import { useState, useCallback, useEffect, useRef } from 'react';
import { Canvas } from '@react-three/fiber';
import { useThree } from '@react-three/fiber';
import { OrbitControls, Environment, Grid } from '@react-three/drei';
import * as THREE from 'three';
import Link from 'next/link';
import type {
  CompiledSceneManifest,
  SceneSpecDraft,
  VisualSeerReport,
  VisualViewCapture,
} from '@world-gen/scene-schema';
import { WorldModuleRenderer } from '@/components/scene/WorldModuleRenderer';
import { buildSceneCaptureViews } from '@/lib/scene/captureViews';
import {
  PlannerDebugDrawer,
  type PlannerFeedback,
  type PlannerResponse,
} from '../../../components/debug-panel';
import { AgentProgress, type PlannerEvent } from '@/components/ui/AgentProgress';

// ─── Screenshot capture — must live inside <Canvas> to access useThree ────────
interface ScreenshotCaptureProps {
  manifest: CompiledSceneManifest;
  onCapture: (captures: VisualViewCapture[]) => Promise<void>;
  disabled?: boolean;
}

function ScreenshotCapture({ manifest, onCapture, disabled = false }: ScreenshotCaptureProps) {
  const { gl, camera, scene } = useThree();
  const firedRef = useRef(false);

  useEffect(() => {
    if (disabled || firedRef.current) return;
    const timer = setTimeout(() => {
      if (disabled || firedRef.current) return;
      firedRef.current = true;

      void (async () => {
        const capturePlan = buildSceneCaptureViews(manifest);
        const originalPosition = camera.position.clone();
        const originalQuaternion = camera.quaternion.clone();
        const captures: VisualViewCapture[] = [];

        try {
          for (const view of capturePlan) {
            const yaw = THREE.MathUtils.degToRad(view.yaw_deg);
            const pitch = THREE.MathUtils.degToRad(view.pitch_deg);
            const horizontalDistance = Math.cos(pitch) * view.distance;
            const target = new THREE.Vector3(...view.target);

            camera.position.set(
              target.x + Math.sin(yaw) * horizontalDistance,
              target.y + Math.sin(pitch) * view.distance,
              target.z + Math.cos(yaw) * horizontalDistance,
            );
            camera.lookAt(target);
            camera.updateProjectionMatrix();
            camera.updateMatrixWorld();
            scene.updateMatrixWorld(true);
            gl.render(scene, camera);
            await new Promise((resolve) => requestAnimationFrame(() => resolve(undefined)));

            const dataUrl = gl.domElement.toDataURL('image/png');
            captures.push({
              view_id: view.view_id,
              yaw_deg: view.yaw_deg,
              pitch_deg: view.pitch_deg,
              distance: view.distance,
              image_base64: dataUrl.replace(/^data:image\/png;base64,/, ''),
            });
          }

          if (captures.length > 0) {
            await onCapture(captures);
          }
        } catch (error) {
          console.error('[create] screenshot capture failed', error);
          firedRef.current = false;
        } finally {
          camera.position.copy(originalPosition);
          camera.quaternion.copy(originalQuaternion);
          camera.updateProjectionMatrix();
          camera.updateMatrixWorld();
          gl.render(scene, camera);
        }
      })();
    }, 1500);
    return () => clearTimeout(timer);
  }, [camera, disabled, gl, manifest, onCapture, scene]);

  return null;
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

export default function CreatePage() {
  const [prompt, setPrompt] = useState('');
  const [pageState, setPageState] = useState<PageState>('idle');
  const [plannerResponse, setPlannerResponse] = useState<PlannerResponse | null>(null);
  const [manifest, setManifest] = useState<CompiledSceneManifest | null>(null);
  const [draft, setDraft] = useState<SceneSpecDraft | null>(null);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [streamEvents, setStreamEvents] = useState<PlannerEvent[]>([]);
  const [buildStartTime, setBuildStartTime] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [feedback, setFeedback] = useState<PlannerFeedback | null>(null);
  const [seerStatus, setSeerStatus] = useState<string | null>(null);
  const captureStartedRef = useRef(false);
  const revisionTriggeredRef = useRef(false);

  const handleCapture = useCallback(async (captures: VisualViewCapture[]) => {
    if (!manifest || !draft || captureStartedRef.current) return;
    captureStartedRef.current = true;
    setSeerStatus(`Seer analyzing ${captures.length} views...`);
    try {
      const res = await fetch('/api/scene-feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          screenshots: captures,
          manifest,
          draft,
          original_prompt: prompt,
        }),
        signal: AbortSignal.timeout(30_000),
      });
      if (!res.ok) return;
      const data = await res.json() as {
        ok: boolean;
        feedback: string;
        issues: string[];
        images_analyzed?: number;
        seer_report?: VisualSeerReport;
      };
      if (data.ok && data.feedback) {
        setFeedback({
          text: data.feedback,
          issues: data.issues ?? [],
          imagesAnalyzed: data.images_analyzed ?? captures.length,
          seerReport: data.seer_report ?? null,
        });
      }

      if (!data.ok || !data.seer_report?.should_revise || revisionTriggeredRef.current) {
        setSeerStatus(data.ok ? `Seer: score ${((data.seer_report?.overall_score ?? 0) * 100).toFixed(0)}% — no revision needed` : null);
        setTimeout(() => setSeerStatus(null), 4000);
        return;
      }

      revisionTriggeredRef.current = true;
      setSeerStatus(`Seer suggests revisions (score: ${((data.seer_report?.overall_score ?? 0) * 100).toFixed(0)}%) — Director revising...`);
      const reviseRes = await fetch('/api/visual-revise', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: prompt.trim(),
          draft,
          manifest,
          seer_report: data.seer_report,
          max_iterations: 1,
        }),
        signal: AbortSignal.timeout(120_000),
      });
      const revised = await reviseRes.json() as PlannerResponse;
      setPlannerResponse(revised);

      if (!reviseRes.ok || revised.error) {
        return;
      }

      const revisedManifest =
        revised.compiled_manifest ??
        revised.tool_results?.find(
          (result) => result.tool_name === 'compile_scene' && result.ok && result.payload?.manifest,
        )?.payload?.manifest ??
        null;

      setManifest(revisedManifest);
      setDraft(revised.director_turn?.draft ?? draft);
      setSeerStatus('Visual revision applied — scene updated');
      setTimeout(() => setSeerStatus(null), 4000);
    } catch {
      setSeerStatus(null);
    }
  }, [draft, manifest, prompt]);

  // Elapsed timer during loading
  useEffect(() => {
    if (pageState !== 'loading') return;
    const id = setInterval(() => {
      setElapsed(Date.now() - buildStartTime);
    }, 100);
    return () => clearInterval(id);
  }, [pageState, buildStartTime]);

  const handleBuild = useCallback(async () => {
    if (!prompt.trim() || pageState === 'loading') return;

    setPageState('loading');
    setManifest(null);
    setDraft(null);
    setErrorMsg('');
    setFeedback(null);
    setPlannerResponse(null);
    setStreamEvents([]);
    setSeerStatus(null);
    setBuildStartTime(Date.now());
    setElapsed(0);
    captureStartedRef.current = false;
    revisionTriggeredRef.current = false;

    try {
      // Try streaming endpoint first
      const res = await fetch('/api/orchestrate-stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: prompt.trim(), max_iterations: 3 }),
      });

      if (!res.ok || !res.body) {
        // Fall back to non-streaming if SSE not available
        const fallbackRes = await fetch('/api/orchestrate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ prompt: prompt.trim(), max_iterations: 3 }),
        });
        const data: PlannerResponse = await fallbackRes.json();
        setPlannerResponse(data);
        if (!fallbackRes.ok || data.error) {
          setErrorMsg(data.detail ?? data.error ?? `HTTP ${fallbackRes.status}`);
          setPageState('error');
          return;
        }
        const m = data.compiled_manifest ?? null;
        setManifest(m);
        setDraft(data.director_turn?.draft ?? null);
        setPageState('result');
        return;
      }

      // Parse SSE stream
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let finalResponse: PlannerResponse | null = null;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';

        for (const line of lines) {
          if (!line.startsWith('data: ')) continue;
          const jsonStr = line.slice(6).trim();
          if (!jsonStr) continue;

          try {
            const event: PlannerEvent = JSON.parse(jsonStr);
            setStreamEvents((prev) => [...prev, event]);

            // Extract final response from complete event
            if (event.stage === 'complete' && event.data.response) {
              finalResponse = event.data.response as PlannerResponse;
            }
            if (event.stage === 'error') {
              setErrorMsg(event.message);
              setPageState('error');
              return;
            }
          } catch {
            // Skip malformed events
          }
        }
      }

      if (finalResponse) {
        setPlannerResponse(finalResponse);
        const m = finalResponse.compiled_manifest ?? null;
        setManifest(m);
        setDraft(finalResponse.director_turn?.draft ?? null);

        if (finalResponse.feedback_critique) {
          setFeedback({
            text: finalResponse.feedback_critique,
            issues: [],
            imagesAnalyzed: 0,
            seerReport: null,
          });
        }

        setPageState('result');
      } else {
        setErrorMsg('No response received from orchestrator');
        setPageState('error');
      }
    } catch (err) {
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

      {/* ── LOADING: Live agent progress ── */}
      {pageState === 'loading' && (
        <AgentProgress events={streamEvents} prompt={prompt} elapsed={elapsed} />
      )}

      {(pageState === 'result' || (pageState === 'error' && (plannerResponse || errorMsg))) && (
        <PlannerDebugDrawer
          response={plannerResponse}
          manifest={manifest}
          draft={draft}
          prompt={prompt}
          feedback={feedback}
          errorMessage={errorMsg}
          onReset={() => setPageState('idle')}
        />
      )}

      {/* ── RESULT: 3D canvas + metadata ── */}
      {pageState === 'result' && (
        <>
          {/* 3D Canvas */}
          <Canvas
            camera={{ position: [0, 8, 18], fov: 50 }}
            gl={{ preserveDrawingBuffer: true }}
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
            {manifest && (
              <ScreenshotCapture
                manifest={manifest}
                onCapture={handleCapture}
                disabled={captureStartedRef.current || revisionTriggeredRef.current}
              />
            )}
          </Canvas>

          {/* Seer status banner */}
          {seerStatus && (
            <div
              className="absolute top-4 left-1/2 -translate-x-1/2 z-20
                          bg-black/60 backdrop-blur-sm border border-white/10
                          rounded-lg px-4 py-2 text-xs text-white/70
                          animate-pulse pointer-events-none"
            >
              {seerStatus}
            </div>
          )}

          {/* Controls hint */}
          <div
            className="absolute bottom-4 left-1/2 -translate-x-1/2 z-10
                        text-white/30 text-xs text-center pointer-events-none"
          >
            <p>Orbit: drag · Zoom: scroll</p>
          </div>
        </>
      )}
    </main>
  );
}
