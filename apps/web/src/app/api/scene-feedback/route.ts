import { NextRequest, NextResponse } from 'next/server';
import OpenAI from 'openai';
import type { CompiledSceneManifest } from '@world-gen/scene-schema';

// ─── POST /api/scene-feedback ─────────────────────────────────────────────────
// Body: { screenshot_base64: string, manifest: CompiledSceneManifest, original_prompt: string }
// Returns: { ok: boolean, feedback: string, issues: string[] }

interface FeedbackRequestBody {
  screenshot_base64: string | null;
  manifest: CompiledSceneManifest;
  original_prompt: string;
}

interface FeedbackResponse {
  ok: boolean;
  feedback: string;
  issues: string[];
}

const VISION_MODEL =
  process.env.OPENROUTER_VISION_MODEL ?? 'google/gemini-2.0-flash-001';

function getClient(): OpenAI {
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) throw new Error('OPENROUTER_API_KEY is not set');
  return new OpenAI({
    baseURL: 'https://openrouter.ai/api/v1',
    apiKey,
    defaultHeaders: {
      'HTTP-Referer': 'http://localhost:3000',
      'X-Title': 'world-gen',
    },
  });
}

function buildVisionPrompt(manifest: CompiledSceneManifest, originalPrompt: string): string {
  const moduleCount = manifest.modules.length;
  const propCount = manifest.props.length;
  const budget = manifest.budget;

  return `You are K2, a visual scene critic for a 3D world engine. You are analyzing a rendered screenshot of a generated 3D scene.

ORIGINAL USER PROMPT: "${originalPrompt}"

SCENE MANIFEST METADATA:
- World family: ${manifest.world_family}
- Modules: ${moduleCount}
- Props: ${propCount}
- Budget: ${budget.total_points}/${budget.max_budget_points} points

Your task: Look at the screenshot and evaluate this scene critically.

Answer these specific questions:
1. Does the visual output match the user's stated prompt? What's present, what's missing?
2. Are there any visible layout or spatial problems (e.g., objects overlapping, floating, misplaced)?
3. Does the lighting and atmosphere feel appropriate for the described world?
4. What concrete improvements would make this scene better match the prompt?

Respond with a JSON object in this exact format (no markdown, no code fences):
{
  "feedback": "<2-4 sentence overall visual analysis>",
  "issues": ["<specific issue 1>", "<specific issue 2>"]
}

Keep issues to the most important 1-3 actionable items. If the scene looks good, issues can be an empty array.`;
}

function parseFeedbackResponse(raw: string): { feedback: string; issues: string[] } {
  const cleaned = raw.replace(/```(?:json)?\n?/g, '').trim();

  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    // Model returned non-JSON — treat full response as feedback text
    return {
      feedback: raw.slice(0, 600),
      issues: [],
    };
  }

  if (typeof parsed !== 'object' || parsed === null) {
    return { feedback: 'Visual analysis returned an unexpected format.', issues: [] };
  }

  const obj = parsed as Record<string, unknown>;
  const feedback = typeof obj.feedback === 'string' ? obj.feedback : 'No feedback text returned.';
  const issues = Array.isArray(obj.issues)
    ? obj.issues.filter((x): x is string => typeof x === 'string')
    : [];

  return { feedback, issues };
}

export async function POST(request: NextRequest): Promise<NextResponse<FeedbackResponse>> {
  // Parse body
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, feedback: 'Invalid JSON body.', issues: [] }, { status: 400 });
  }

  if (typeof body !== 'object' || body === null) {
    return NextResponse.json({ ok: false, feedback: 'Request body must be a JSON object.', issues: [] }, { status: 400 });
  }

  const { screenshot_base64, manifest, original_prompt } = body as Partial<FeedbackRequestBody>;

  if (typeof original_prompt !== 'string' || original_prompt.trim() === '') {
    return NextResponse.json({ ok: false, feedback: 'Missing original_prompt.', issues: [] }, { status: 400 });
  }

  if (typeof manifest !== 'object' || manifest === null) {
    return NextResponse.json({ ok: false, feedback: 'Missing manifest.', issues: [] }, { status: 400 });
  }

  // Build message content — screenshot is optional (server-side calls omit it)
  type ContentPart =
    | { type: 'text'; text: string }
    | { type: 'image_url'; image_url: { url: string } };

  const contentParts: ContentPart[] = [];
  if (typeof screenshot_base64 === 'string' && screenshot_base64.length > 0) {
    contentParts.push({
      type: 'image_url',
      image_url: { url: `data:image/png;base64,${screenshot_base64}` },
    });
  }
  contentParts.push({ type: 'text', text: buildVisionPrompt(manifest, original_prompt.trim()) });

  // Call K2 vision model
  try {
    const client = getClient();

    const completion = await client.chat.completions.create({
      model: VISION_MODEL,
      messages: [{ role: 'user', content: contentParts }],
      temperature: 0.3,
      max_tokens: 500,
    });

    const raw = completion.choices[0]?.message?.content ?? '';
    const { feedback, issues } = parseFeedbackResponse(raw);

    return NextResponse.json({ ok: true, feedback, issues });
  } catch (err) {
    // Graceful degradation — never crash the UI
    const message = err instanceof Error ? err.message : String(err);
    console.error('[scene-feedback] Vision model call failed:', message);
    return NextResponse.json({ ok: false, feedback: 'Visual critique unavailable', issues: [] });
  }
}
