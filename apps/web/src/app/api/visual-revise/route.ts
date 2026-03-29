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
    const body = await req.json();
    const orchestratorUrl = resolveOrchestratorUrl();

    const response = await fetch(`${orchestratorUrl}/visual-revise`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(120_000),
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
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
