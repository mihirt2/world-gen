import { NextRequest, NextResponse } from 'next/server';
import { orchestrateScene } from '@/lib/scene/sceneOrchestrator';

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

async function runLocalOrchestrator(prompt: string) {
  const result = await orchestrateScene(prompt, {
    maxRefinementIterations: 2,
    approvalThreshold: 0.65,
  });

  if (!result.ok || !result.manifest) {
    return NextResponse.json(
      {
        error: 'local_orchestrator_failed',
        detail: result.error ?? 'Local scene orchestration failed.',
        result,
      },
      { status: 500 }
    );
  }

  return NextResponse.json({
    compiled_manifest: result.manifest,
    draft: result.draft,
    critique: result.critique,
    iterations: result.iterations,
    source: 'local-web-orchestrator',
  });
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  let prompt = '';

  try {
    const {
      prompt: rawPrompt,
      provider = 'k2_think',
      world_family_hint,
    } = await req.json();

    if (!rawPrompt || typeof rawPrompt !== 'string' || rawPrompt.trim().length === 0) {
      return NextResponse.json({ error: 'prompt is required' }, { status: 400 });
    }

    prompt = rawPrompt.trim();

    const orchestratorUrl = resolveOrchestratorUrl();
    if (!orchestratorUrl) {
      return runLocalOrchestrator(prompt);
    }

    const response = await fetch(`${orchestratorUrl}/plan`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prompt,
        provider,
        world_family_hint,
      }),
      signal: AbortSignal.timeout(300_000),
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

    // If the remote orchestrator is not reachable, fall back to the local TS path.
    if (message.includes('ECONNREFUSED') || message.includes('fetch failed')) {
      if (prompt) {
        return runLocalOrchestrator(prompt);
      }
      return NextResponse.json(
        {
          error: 'orchestrator_offline',
          detail:
            'Remote orchestrator is not reachable and no prompt was available for local fallback.',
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
