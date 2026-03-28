import { NextRequest, NextResponse } from 'next/server';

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

    const orchestratorUrl = process.env.ORCHESTRATOR_URL ?? 'http://localhost:8000';

    const response = await fetch(`${orchestratorUrl}/plan`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prompt: prompt.trim(),
        provider,
        max_iterations,
        world_family_hint,
      }),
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
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
