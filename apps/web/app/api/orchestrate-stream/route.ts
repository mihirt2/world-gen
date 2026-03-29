import { NextRequest } from 'next/server';
import { orchestrateScene, type OrchestratorStage } from '@/lib/scene/sceneOrchestrator';

function resolveOrchestratorUrl(): string | null {
  const raw = process.env.ORCHESTRATOR_URL?.trim();
  if (!raw) {
    return null;
  }

  try {
    const url = new URL(raw);
    if (url.hostname === 'localhost') {
      url.hostname = '127.0.0.1';
    }
    return url.toString().replace(/\/$/, '');
  } catch {
    return raw.replace('localhost', '127.0.0.1').replace(/\/$/, '');
  }
}

export async function POST(req: NextRequest): Promise<Response> {
  try {
    const body = await req.json();
    const { prompt, provider = 'k2_think', world_family_hint } = body;

    if (!prompt || typeof prompt !== 'string' || prompt.trim().length === 0) {
      return new Response(JSON.stringify({ error: 'prompt is required' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const orchestratorUrl = resolveOrchestratorUrl();
    if (!orchestratorUrl) {
      const encoder = new TextEncoder();
      const stageToEvent = (
        stage: OrchestratorStage,
        data: Record<string, unknown> | null,
      ): { stage: string; progress: number; message: string; data: Record<string, unknown> } => {
        switch (stage) {
          case 'generating':
            return {
              stage: 'k2_drafting',
              progress: 0.08,
              message: 'Director is reasoning about your world...',
              data: data ?? {},
            };
          case 'validating':
            return {
              stage: 'k2_done',
              progress: 0.22,
              message: 'Draft updated and validated',
              data: data ?? {},
            };
          case 'critiquing':
            return {
              stage: 'hermes_start',
              progress: 0.38,
              message: 'Critic is reviewing the scene draft...',
              data: data ?? {},
            };
          case 'refining':
            return {
              stage: 'hermes_iteration',
              progress: 0.62,
              message: 'Builder is revising the scene layout...',
              data: data ?? {},
            };
          case 'compiling':
            return {
              stage: 'compiled',
              progress: 0.9,
              message: 'Compiling scene draft...',
              data: data ?? {},
            };
          case 'done':
            return {
              stage: 'compiled',
              progress: 0.95,
              message: 'Scene compiled successfully',
              data: data ?? {},
            };
          case 'failed':
            return {
              stage: 'error',
              progress: 1,
              message: typeof data?.error === 'string' ? data.error : 'Scene generation failed',
              data: data ?? {},
            };
        }
      };

      const stream = new ReadableStream({
        async start(controller) {
          const send = (event: { stage: string; progress: number; message: string; data: Record<string, unknown> }) => {
            controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
          };

          try {
            const result = await orchestrateScene(prompt.trim(), {
              maxRefinementIterations: 2,
              approvalThreshold: 0.65,
              onProgress(stage, rawData) {
                const data =
                  rawData && typeof rawData === 'object'
                    ? (rawData as Record<string, unknown>)
                    : {};
                send(stageToEvent(stage, data));
              },
            });

            if (!result.ok || !result.manifest) {
              send({
                stage: 'error',
                progress: 1,
                message: result.error ?? 'Local scene orchestration failed.',
                data: {
                  draft: result.draft ?? null,
                  critique: result.critique ?? null,
                },
              });
              controller.close();
              return;
            }

            send({
              stage: 'complete',
              progress: 1,
              message: 'Done - local orchestrator finished',
              data: {
                response: {
                  provider: 'local-web-orchestrator',
                  director_turn: {
                    draft: result.draft ?? null,
                    notes: result.critique?.revision_instructions ?? null,
                  },
                  compiled_manifest: result.manifest,
                  critique: result.critique ?? null,
                },
              },
            });
          } catch (error) {
            const message = error instanceof Error ? error.message : 'Unknown error';
            send({
              stage: 'error',
              progress: 1,
              message,
              data: {},
            });
          } finally {
            controller.close();
          }
        },
      });

      return new Response(stream, {
        headers: {
          'Content-Type': 'text/event-stream',
          'Cache-Control': 'no-cache',
          Connection: 'keep-alive',
          'X-Accel-Buffering': 'no',
        },
      });
    }

    const upstream = await fetch(`${orchestratorUrl}/plan-stream`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prompt: prompt.trim(),
        provider,
        world_family_hint,
      }),
      signal: AbortSignal.timeout(300_000),
    });

    if (!upstream.ok) {
      const text = await upstream.text();
      return new Response(
        JSON.stringify({ error: `Orchestrator error: ${upstream.status}`, detail: text }),
        { status: upstream.status, headers: { 'Content-Type': 'application/json' } },
      );
    }

    // Proxy the SSE stream through to the browser
    const stream = new ReadableStream({
      async start(controller) {
        const reader = upstream.body?.getReader();
        if (!reader) {
          controller.close();
          return;
        }
        const decoder = new TextDecoder();
        try {
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            controller.enqueue(new TextEncoder().encode(decoder.decode(value, { stream: true })));
          }
        } catch {
          // Stream interrupted — close gracefully
        } finally {
          controller.close();
        }
      },
    });

    return new Response(stream, {
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        Connection: 'keep-alive',
        'X-Accel-Buffering': 'no',
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    if (message.includes('ECONNREFUSED') || message.includes('fetch failed')) {
      return new Response(
        JSON.stringify({
          error: 'orchestrator_offline',
          detail: 'Python orchestrator is not running.',
        }),
        { status: 503, headers: { 'Content-Type': 'application/json' } },
      );
    }
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
}
