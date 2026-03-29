import { NextRequest } from 'next/server';

function resolveOrchestratorUrl(): string {
  const raw = process.env.ORCHESTRATOR_URL ?? 'http://127.0.0.1:8000';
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
    const { prompt, max_iterations = 3, provider = 'k2_think', world_family_hint } = body;

    if (!prompt || typeof prompt !== 'string' || prompt.trim().length === 0) {
      return new Response(JSON.stringify({ error: 'prompt is required' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const orchestratorUrl = resolveOrchestratorUrl();

    const upstream = await fetch(`${orchestratorUrl}/plan-stream`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prompt: prompt.trim(),
        provider,
        max_iterations,
        world_family_hint,
      }),
      signal: AbortSignal.timeout(180_000),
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
