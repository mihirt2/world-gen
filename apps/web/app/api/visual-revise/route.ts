import { NextRequest, NextResponse } from 'next/server';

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

export async function POST(req: NextRequest): Promise<NextResponse> {
  try {
    const body = await req.json();
    const orchestratorUrl = resolveOrchestratorUrl();
    if (!orchestratorUrl) {
      return NextResponse.json(
        {
          error: 'orchestrator_unconfigured',
          detail: 'ORCHESTRATOR_URL is not configured for visual revision.',
        },
        { status: 503 },
      );
    }

    const response = await fetch(`${orchestratorUrl}/visual-revise`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(300_000),
    });

    if (!response.ok) {
      const text = await response.text();
      return NextResponse.json(
        { error: `Orchestrator error: ${response.status}`, detail: text },
        { status: response.status },
      );
    }

    return NextResponse.json(await response.json());
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    const status =
      message.includes('ECONNREFUSED') || message.includes('fetch failed') ? 503 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
