import { NextRequest, NextResponse } from 'next/server';
import { SceneValidator, MockAssetRegistry } from '@/lib/scene/sceneValidator';
import { getCritique } from '@/lib/scene/criticModel';
import type { SceneSpecDraft } from '@/lib/scene/sceneTypes';

// ─── POST /api/scene-critique ─────────────────────────────────────────────────
// Body: { draft: SceneSpecDraft, prompt: string }
// Returns: { validation: ValidationResult, critique: CritiqueReport }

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

  const { draft, prompt } = body as Record<string, unknown>;

  if (typeof prompt !== 'string' || prompt.trim() === '') {
    return NextResponse.json(
      { error: 'Missing or empty "prompt" field in request body.' },
      { status: 400 },
    );
  }

  if (typeof draft !== 'object' || draft === null) {
    return NextResponse.json(
      { error: 'Missing or invalid "draft" field in request body. Expected a SceneSpecDraft object.' },
      { status: 400 },
    );
  }

  const sceneDraft = draft as SceneSpecDraft;

  // ── Deterministic validation ───────────────────────────────────────────
  const registry = new MockAssetRegistry();
  const validator = new SceneValidator(registry);
  const validation = validator.validate(sceneDraft);

  // ── LLM critic ────────────────────────────────────────────────────────
  let critique;
  try {
    critique = await getCritique(sceneDraft, validation, prompt.trim());
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json(
      { error: `Critic model call failed: ${message}` },
      { status: 502 },
    );
  }

  return NextResponse.json({ validation, critique });
}
