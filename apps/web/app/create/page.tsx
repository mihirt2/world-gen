'use client';

import { useState, useCallback, useEffect, useRef } from 'react';
import { Canvas } from '@react-three/fiber';
import { useThree } from '@react-three/fiber';
import { OrbitControls, Environment, Grid } from '@react-three/drei';
import * as THREE from 'three';
import Link from 'next/link';
import type {
  CompiledSceneManifest,
  ReasonerReview,
  SceneSpecDraft,
  VisualSeerReport,
  VisualReviewHistoryEntry,
  VisualViewCapture,
} from '@world-gen/scene-schema';
import { WorldModuleRenderer } from '@/components/scene/WorldModuleRenderer';
import { buildSceneCaptureViews } from '@/lib/scene/captureViews';
import { downloadSceneCaptures } from '@/lib/scene/downloadCaptures';
import {
  PlannerDebugDrawer,
  type PlannerFeedback,
  type PlannerResponse,
  type PlannerToolResult,
} from '@/components/debug-panel';
import { AgentProgress, type PlannerEvent } from '@/components/ui/AgentProgress';

// ─── Screenshot capture — must live inside <Canvas> to access useThree ────────
interface ScreenshotCaptureProps {
  manifest: CompiledSceneManifest;
  onCapture: (captures: VisualViewCapture[]) => Promise<void>;
  disabled?: boolean;
  captureCycle: number;
}

function capturePngBase64(
  gl: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.Camera,
): string {
  try {
    const rendererSize = gl.getSize(new THREE.Vector2());
    const pixelRatio = gl.getPixelRatio();
    const width = Math.max(1, Math.floor(rendererSize.x * pixelRatio));
    const height = Math.max(1, Math.floor(rendererSize.y * pixelRatio));
    const target = new THREE.WebGLRenderTarget(width, height, {
      format: THREE.RGBAFormat,
      type: THREE.UnsignedByteType,
      depthBuffer: true,
      stencilBuffer: false,
    });
    const previousTarget = gl.getRenderTarget();
    gl.setRenderTarget(target);
    gl.render(scene, camera);

    const pixels = new Uint8Array(width * height * 4);
    gl.readRenderTargetPixels(target, 0, 0, width, height, pixels);
    gl.setRenderTarget(previousTarget);
    target.dispose();

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Could not create 2D context for screenshot capture');
    }

    const imageData = ctx.createImageData(width, height);
    const rowStride = width * 4;
    for (let y = 0; y < height; y += 1) {
      const srcStart = (height - 1 - y) * rowStride;
      const dstStart = y * rowStride;
      imageData.data.set(pixels.subarray(srcStart, srcStart + rowStride), dstStart);
    }
    ctx.putImageData(imageData, 0, 0);
    return canvas.toDataURL('image/png').replace(/^data:image\/png;base64,/, '');
  } catch (error) {
    console.warn('[create] render-target capture failed, falling back to canvas capture', error);
    return gl.domElement.toDataURL('image/png').replace(/^data:image\/png;base64,/, '');
  }
}

function ScreenshotCapture({ manifest, onCapture, disabled = false, captureCycle }: ScreenshotCaptureProps) {
  const { gl, camera, scene } = useThree();
  const firedRef = useRef(false);

  useEffect(() => {
    firedRef.current = false;
  }, [captureCycle, manifest]);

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

            captures.push({
              view_id: view.view_id,
              yaw_deg: view.yaw_deg,
              pitch_deg: view.pitch_deg,
              distance: view.distance,
              image_base64: capturePngBase64(gl, scene, camera),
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

const VISUAL_REVIEW_LOOP_TIMEOUT_MS = 180_000;
const VISUAL_REVIEW_MODEL_CALLS_PER_PASS = 2;
const MAX_VISUAL_REVIEW_MODEL_CALLS = 8;
const MAX_VISUAL_REVIEW_PASSES = Math.max(
  1,
  Math.floor(MAX_VISUAL_REVIEW_MODEL_CALLS / VISUAL_REVIEW_MODEL_CALLS_PER_PASS)
);

function buildReviewSignature(
  manifest: CompiledSceneManifest | null,
  draft: SceneSpecDraft | null,
): string {
  return JSON.stringify({
    scene_id: manifest?.scene_id ?? null,
    atmosphere: manifest?.atmosphere ?? null,
    render_theme: manifest?.render_plan?.theme ?? null,
    props: draft?.props ?? null,
    visual_overrides: draft?.visual_overrides ?? null,
  });
}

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
  const [captureCycle, setCaptureCycle] = useState(0);
  const [reviewLoopEnabled, setReviewLoopEnabled] = useState(false);
  const captureStartedRef = useRef(false);
  const reviewLoopStartedAtRef = useRef(0);
  const reviewHistoryRef = useRef<VisualReviewHistoryEntry[]>([]);
  const seerStageStartedAtRef = useRef(0);

  const appendPlannerEvent = useCallback((event: PlannerEvent) => {
    setStreamEvents((previous) => [...previous, event]);
  }, []);

  const handleCapture = useCallback(async (captures: VisualViewCapture[]) => {
    if (!manifest || !draft || captureStartedRef.current || !reviewLoopEnabled) return;
    captureStartedRef.current = true;
    const passIndex = reviewHistoryRef.current.length + 1;

    if (passIndex > MAX_VISUAL_REVIEW_PASSES) {
      setReviewLoopEnabled(false);
      appendPlannerEvent({
        stage: 'seer_done',
        progress: 1,
        message: `Seer stopped after ${MAX_VISUAL_REVIEW_MODEL_CALLS} model calls.`,
        data: {
          pass_index: passIndex - 1,
          model_call_limit: MAX_VISUAL_REVIEW_MODEL_CALLS,
        },
      });
      setSeerStatus(
        `Review loop stopped after ${MAX_VISUAL_REVIEW_MODEL_CALLS} model calls (${MAX_VISUAL_REVIEW_PASSES} passes).`
      );
      return;
    }

    seerStageStartedAtRef.current = performance.now();
    appendPlannerEvent({
      stage: 'seer_start',
      progress: 0.88,
      message: `Seer analyzing ${captures.length} views for pass ${passIndex}`,
      data: {
        pass_index: passIndex,
        capture_count: captures.length,
        scene_id: manifest.scene_id,
      },
    });
    setSeerStatus(`Seer analyzing ${captures.length} views for pass ${passIndex}...`);
    try {
      await downloadSceneCaptures(manifest.scene_id, captures, 'create', passIndex);
      const res = await fetch('/api/scene-feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          screenshots: captures,
          manifest,
          draft,
          original_prompt: prompt,
          pass_index: passIndex,
          review_history: reviewHistoryRef.current,
        }),
        signal: AbortSignal.timeout(30_000),
      });
      if (!res.ok) {
        appendPlannerEvent({
          stage: 'seer_done',
          progress: 1,
          message: 'Seer review failed',
          data: {
            pass_index: passIndex,
            scene_id: manifest.scene_id,
            ok: false,
          },
        });
        setSeerStatus('Seer review failed');
        setReviewLoopEnabled(false);
        return;
      }
      const data = await res.json() as {
        ok: boolean;
        feedback: string;
        issues: string[];
        images_analyzed?: number;
        seer_report?: VisualSeerReport;
      };
      if (!data.ok || !data.seer_report) {
        appendPlannerEvent({
          stage: 'seer_done',
          progress: 1,
          message: data.ok ? 'Seer returned no report' : 'Visual critique unavailable',
          data: {
            pass_index: passIndex,
            scene_id: manifest.scene_id,
            ok: false,
          },
        });
        setSeerStatus(data.ok ? 'Seer returned no report' : 'Visual critique unavailable');
        setReviewLoopEnabled(false);
        return;
      }
      if (data.ok && data.feedback) {
        setFeedback({
          text: data.feedback,
          issues: data.issues ?? [],
          imagesAnalyzed: data.images_analyzed ?? captures.length,
          seerReport: data.seer_report ?? null,
        });
      }

      appendPlannerEvent({
        stage: 'seer_review',
        progress: 0.93,
        message: `Seer pass ${passIndex}: score ${((data.seer_report.overall_score ?? 0) * 100).toFixed(0)}%`,
        data: {
          pass_index: passIndex,
          scene_id: manifest.scene_id,
          images_analyzed: data.images_analyzed ?? captures.length,
          overall_score: data.seer_report.overall_score ?? null,
          should_revise: data.seer_report.should_revise,
          blocking_visual_issues: data.seer_report.blocking_visual_issues,
        },
      });
      setSeerStatus(
        `Seer pass ${passIndex}: score ${((data.seer_report.overall_score ?? 0) * 100).toFixed(0)}% — consulting reasoner...`,
      );
      appendPlannerEvent({
        stage: 'seer_reasoner',
        progress: 0.96,
        message: `Reasoner reviewing Seer pass ${passIndex}`,
        data: {
          pass_index: passIndex,
          scene_id: manifest.scene_id,
        },
      });

      const reviseRes = await fetch('/api/visual-revise', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: prompt.trim(),
          draft,
          manifest,
          seer_report: data.seer_report,
          pass_index: passIndex,
          review_history: reviewHistoryRef.current,
          iterate_with_builder: true,
        }),
        signal: AbortSignal.timeout(120_000),
      });
      const revised = await reviseRes.json() as PlannerResponse & {
        reasoner_review?: ReasonerReview | null;
      };
      setPlannerResponse(revised);

      const reasonerReview = revised.reasoner_review ?? null;
      reviewHistoryRef.current = [
        ...reviewHistoryRef.current,
        {
          pass_index: passIndex,
          seer_summary: data.seer_report.summary,
          seer_should_revise: data.seer_report.should_revise,
          seer_blocking_issues: data.seer_report.blocking_visual_issues,
          reasoner_summary: reasonerReview?.summary ?? null,
          reasoner_satisfied: reasonerReview?.satisfied ?? null,
        },
      ];

      if (!reviseRes.ok || revised.error) {
        if (!data.seer_report.should_revise) {
          setReviewLoopEnabled(false);
          appendPlannerEvent({
            stage: 'seer_done',
            progress: 1,
            message: `Seer satisfied after pass ${passIndex}; no further revision needed`,
            data: {
              pass_index: passIndex,
              scene_id: manifest.scene_id,
              duration_ms: Math.round(performance.now() - seerStageStartedAtRef.current),
            },
          });
          setSeerStatus(`Seer satisfied after pass ${passIndex}; no further revision needed`);
          setTimeout(() => setSeerStatus(null), 5000);
          return;
        }
        appendPlannerEvent({
          stage: 'seer_done',
          progress: 1,
          message: 'Reasoner revision failed',
          data: {
            pass_index: passIndex,
            scene_id: manifest.scene_id,
            duration_ms: Math.round(performance.now() - seerStageStartedAtRef.current),
          },
        });
        setSeerStatus('Reasoner revision failed');
        setReviewLoopEnabled(false);
        return;
      }

      const revisedManifest =
        revised.compiled_manifest ??
        revised.tool_results?.find(
          (result: PlannerToolResult) => result.tool_name === 'compile_scene' && result.ok && result.payload?.manifest,
        )?.payload?.manifest ??
        manifest;
      const revisedDraft = revised.director_turn?.draft ?? draft;
      const seerSatisfied = !data.seer_report.should_revise;
      const reasonerSatisfied = reasonerReview?.satisfied ?? seerSatisfied;

      setManifest(revisedManifest);
      setDraft(revisedDraft);

      if (Date.now() - reviewLoopStartedAtRef.current > VISUAL_REVIEW_LOOP_TIMEOUT_MS) {
        setReviewLoopEnabled(false);
        appendPlannerEvent({
          stage: 'seer_done',
          progress: 1,
          message: 'Review loop stopped after hitting the visual-review timeout',
          data: {
            pass_index: passIndex,
            scene_id: manifest.scene_id,
            duration_ms: Math.round(performance.now() - seerStageStartedAtRef.current),
          },
        });
        setSeerStatus('Review loop stopped after hitting the visual-review timeout');
        return;
      }

      const stalled =
        buildReviewSignature(revisedManifest, revisedDraft) === buildReviewSignature(manifest, draft) &&
        (!seerSatisfied || !reasonerSatisfied);

      if (stalled) {
        setReviewLoopEnabled(false);
        appendPlannerEvent({
          stage: 'seer_done',
          progress: 1,
          message: 'Review loop stalled because the latest pass produced no visible scene change',
          data: {
            pass_index: passIndex,
            scene_id: manifest.scene_id,
            duration_ms: Math.round(performance.now() - seerStageStartedAtRef.current),
          },
        });
        setSeerStatus('Review loop stalled because the latest pass produced no visible scene change');
        return;
      }

      if (seerSatisfied && reasonerSatisfied) {
        setReviewLoopEnabled(false);
        appendPlannerEvent({
          stage: 'seer_done',
          progress: 1,
          message: `Seer and reasoner satisfied after pass ${passIndex}`,
          data: {
            pass_index: passIndex,
            scene_id: manifest.scene_id,
            duration_ms: Math.round(performance.now() - seerStageStartedAtRef.current),
            reasoner_satisfied: reasonerSatisfied,
          },
        });
        setSeerStatus(`Seer and reasoner satisfied after pass ${passIndex}`);
        setTimeout(() => setSeerStatus(null), 5000);
        return;
      }

      if (passIndex >= MAX_VISUAL_REVIEW_PASSES) {
        setReviewLoopEnabled(false);
        appendPlannerEvent({
          stage: 'seer_done',
          progress: 1,
          message: `Review loop stopped after ${MAX_VISUAL_REVIEW_MODEL_CALLS} model calls.`,
          data: {
            pass_index: passIndex,
            scene_id: manifest.scene_id,
            duration_ms: Math.round(performance.now() - seerStageStartedAtRef.current),
            model_call_limit: MAX_VISUAL_REVIEW_MODEL_CALLS,
          },
        });
        setSeerStatus(
          `Review loop stopped after ${MAX_VISUAL_REVIEW_MODEL_CALLS} model calls (${MAX_VISUAL_REVIEW_PASSES} passes).`
        );
        return;
      }

      captureStartedRef.current = false;
      setCaptureCycle((value) => value + 1);
      appendPlannerEvent({
        stage: 'seer_iteration',
        progress: 0.97,
        message: `Pass ${passIndex} complete — seer=${seerSatisfied ? 'ok' : 'revise'}, reasoner=${reasonerSatisfied ? 'ok' : 'continue'}; recapturing...`,
        data: {
          pass_index: passIndex,
          scene_id: manifest.scene_id,
          duration_ms: Math.round(performance.now() - seerStageStartedAtRef.current),
          reasoner_satisfied: reasonerSatisfied,
          should_revise: !seerSatisfied,
        },
      });
      setSeerStatus(
        `Pass ${passIndex} complete — seer=${seerSatisfied ? 'ok' : 'revise'}, reasoner=${reasonerSatisfied ? 'ok' : 'continue'}; recapturing...`,
      );
      return;
    } catch {
      appendPlannerEvent({
        stage: 'seer_done',
        progress: 1,
        message: 'Visual review loop failed',
        data: {
          pass_index: passIndex,
          scene_id: manifest.scene_id,
          duration_ms: Math.round(performance.now() - seerStageStartedAtRef.current),
        },
      });
      setSeerStatus('Visual review loop failed');
      setReviewLoopEnabled(false);
    } finally {
      captureStartedRef.current = false;
    }
  }, [appendPlannerEvent, draft, manifest, prompt, reviewLoopEnabled]);

  // Elapsed timer during loading
  useEffect(() => {
    if (pageState !== 'loading' && !(pageState === 'result' && reviewLoopEnabled)) return;
    const id = setInterval(() => {
      setElapsed(Date.now() - buildStartTime);
    }, 100);
    return () => clearInterval(id);
  }, [pageState, buildStartTime, reviewLoopEnabled]);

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
    setCaptureCycle(0);
    setReviewLoopEnabled(false);
    setBuildStartTime(Date.now());
    setElapsed(0);
    captureStartedRef.current = false;
    reviewLoopStartedAtRef.current = Date.now();
    reviewHistoryRef.current = [];

    try {
      // Try streaming endpoint first
      const res = await fetch('/api/orchestrate-stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: prompt.trim() }),
      });

      if (!res.ok || !res.body) {
        // Fall back to non-streaming if SSE not available
        const fallbackRes = await fetch('/api/orchestrate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ prompt: prompt.trim() }),
        });
        const data = await fallbackRes.json() as PlannerResponse & {
          draft?: SceneSpecDraft | null;
        };
        setPlannerResponse(data);
        if (!fallbackRes.ok || data.error) {
          setErrorMsg(data.detail ?? data.error ?? `HTTP ${fallbackRes.status}`);
          setPageState('error');
          return;
        }
        const m = data.compiled_manifest ?? null;
        const nextDraft = data.director_turn?.draft ?? data.draft ?? null;
        setManifest(m);
        setDraft(nextDraft);
        setReviewLoopEnabled(Boolean(m && nextDraft));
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
        const nextDraft = finalResponse.director_turn?.draft ?? null;
        setManifest(m);
        setDraft(nextDraft);
        setReviewLoopEnabled(Boolean(m && nextDraft));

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
      {(pageState === 'loading' || (pageState === 'result' && reviewLoopEnabled)) && (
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
                key={captureCycle}
                manifest={manifest}
                onCapture={handleCapture}
                captureCycle={captureCycle}
                disabled={!reviewLoopEnabled}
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
