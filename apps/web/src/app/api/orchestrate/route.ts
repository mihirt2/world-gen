import { NextRequest, NextResponse } from 'next/server';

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

export async function POST(req: NextRequest): Promise<NextResponse> {
  try {
    const {
      prompt,
      max_iterations = 3,
      provider = 'k2_think',
      world_family_hint,
    } = await req.json();

    if (!prompt || typeof prompt !== 'string' || prompt.trim().length === 0) {
      return NextResponse.json({ error: 'prompt is required' }, { status: 400 });
    }

    const orchestratorUrl = resolveOrchestratorUrl();

    const response = await fetch(`${orchestratorUrl}/plan`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prompt: prompt.trim(),
        provider,
        max_iterations,
        world_family_hint,
      }),
      signal: AbortSignal.timeout(120_000),
    });

    if (!response.ok) {
      const text = await response.text();
      return NextResponse.json(
        { error: `Orchestrator error: ${response.status}`, detail: text },
        { status: response.status }
      );
    }

    const data = await response.json();
    return NextResponse.json(data);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    // If orchestrator is not running, return a helpful stub for UI development
    if (message.includes('ECONNREFUSED') || message.includes('fetch failed')) {
      return NextResponse.json(
        {
          error: 'orchestrator_offline',
          detail:
            'Python orchestrator is not running. Start it with: cd services/orchestrator && uvicorn app.main:app --reload',
        },
        { status: 503 }
      );
    }
    if (message.includes('timed out') || message.includes('aborted')) {
      return NextResponse.json(
        {
          error: 'orchestrator_timeout',
          detail: 'The Python orchestrator did not respond before the route timeout.',
        },
        { status: 504 }
      );
    }
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
