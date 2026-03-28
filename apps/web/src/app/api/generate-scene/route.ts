/**
 * @deprecated Legacy TypeScript orchestration route.
 * The production MVP path is /create -> /api/orchestrate -> Python planner.
 */
import { NextRequest, NextResponse } from 'next/server';
import { orchestrateScene, type OrchestratorConfig } from '@/lib/scene/sceneOrchestrator';

// ─── LEGACY: POST /api/generate-scene ────────────────────────────────────────
// Body: { prompt: string, config?: Partial<OrchestratorConfig> }
// Returns: { result: OrchestratorResult }

export async function POST(request: NextRequest): Promise<NextResponse> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: 'Invalid JSON body.' },
      { status: 400 },
    );
  }

  if (typeof body !== 'object' || body === null) {
    return NextResponse.json(
      { error: 'Request body must be a JSON object.' },
      { status: 400 },
    );
  }

  const { prompt, config } = body as { prompt?: unknown; config?: unknown };

  if (typeof prompt !== 'string' || prompt.trim() === '') {
    return NextResponse.json(
      { error: 'Missing or empty "prompt" field in request body.' },
      { status: 400 },
    );
  }

  // Only accept config if it is a plain object; ignore otherwise.
  const orchestratorConfig: Partial<OrchestratorConfig> =
    typeof config === 'object' && config !== null && !Array.isArray(config)
      ? (config as Partial<OrchestratorConfig>)
      : {};

  let result;
  try {
    result = await orchestrateScene(prompt.trim(), orchestratorConfig);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json(
      { error: `Scene orchestration failed: ${message}` },
      { status: 500 },
    );
  }

  return NextResponse.json({ result });
}
