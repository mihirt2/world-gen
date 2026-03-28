/**
 * @deprecated Legacy TypeScript critic path.
 * Keep only for debugging and archived TS orchestration flows; production uses the Python orchestrator.
 */
import OpenAI from 'openai';
import type { SceneSpecDraft } from '@world-gen/scene-schema';
import type { ValidationResult, CritiqueReport, SceneQualityRubric } from './sceneTypes';

// ─── OpenRouter client (OpenAI-compatible) ────────────────────────────────────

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

const CRITIC_MODEL =
  process.env.OPENROUTER_CRITIC_MODEL ??
  process.env.OPENROUTER_ACTOR_MODEL ??
  'nousresearch/hermes-3-llama-3.1-405b';

const APPROVAL_THRESHOLD = 0.65;

// ─── Default fallback rubric ──────────────────────────────────────────────────

function defaultRubric(): SceneQualityRubric {
  return {
    prompt_alignment: 0,
    mood_alignment: 0,
    spatial_legibility: 0,
    npc_accessibility: 0,
    prop_balance: 0,
    performance_budget: 0,
    interaction_readiness: 0,
    overall_score: 0,
  };
}

// ─── Parse and validate CritiqueReport JSON from raw model output ─────────────

function parseCritiqueReport(raw: string, sceneId: string): CritiqueReport {
  // Strip markdown code fences if the model wraps in ```json ... ```
  const cleaned = raw.replace(/```(?:json)?\n?/g, '').trim();

  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    return {
      scene_id: sceneId,
      rubric: defaultRubric(),
      hard_failures: ['Critic model returned non-JSON output.'],
      soft_suggestions: [],
      approved: false,
      revision_instructions: `Parse error — raw model output: ${raw.slice(0, 400)}`,
    };
  }

  if (typeof parsed !== 'object' || parsed === null) {
    return {
      scene_id: sceneId,
      rubric: defaultRubric(),
      hard_failures: ['Critic model returned null or non-object JSON.'],
      soft_suggestions: [],
      approved: false,
      revision_instructions: 'The critic returned an unexpected null or primitive value.',
    };
  }

  const obj = parsed as Record<string, unknown>;

  // ── Rubric ──────────────────────────────────────────────────────────────
  const rawRubric =
    typeof obj.rubric === 'object' && obj.rubric !== null
      ? (obj.rubric as Record<string, unknown>)
      : {};

  function clampScore(value: unknown): number {
    if (typeof value !== 'number' || isNaN(value)) return 0;
    return Math.max(0, Math.min(1, value));
  }

  const rubric: SceneQualityRubric = {
    prompt_alignment: clampScore(rawRubric.prompt_alignment),
    mood_alignment: clampScore(rawRubric.mood_alignment),
    spatial_legibility: clampScore(rawRubric.spatial_legibility),
    npc_accessibility: clampScore(rawRubric.npc_accessibility),
    prop_balance: clampScore(rawRubric.prop_balance),
    performance_budget: clampScore(rawRubric.performance_budget),
    interaction_readiness: clampScore(rawRubric.interaction_readiness),
    overall_score: clampScore(rawRubric.overall_score),
  };

  // ── Arrays ───────────────────────────────────────────────────────────────
  const hard_failures = Array.isArray(obj.hard_failures)
    ? obj.hard_failures.filter((x): x is string => typeof x === 'string')
    : [];

  const soft_suggestions = Array.isArray(obj.soft_suggestions)
    ? obj.soft_suggestions.filter((x): x is string => typeof x === 'string')
    : [];

  // ── Approval ─────────────────────────────────────────────────────────────
  const approved =
    hard_failures.length === 0 && rubric.overall_score >= APPROVAL_THRESHOLD;

  const revision_instructions =
    typeof obj.revision_instructions === 'string'
      ? obj.revision_instructions
      : hard_failures.length > 0
        ? `Address the following hard failures: ${hard_failures.join('; ')}`
        : 'No specific revisions required.';

  return {
    scene_id: sceneId,
    rubric,
    hard_failures,
    soft_suggestions,
    approved,
    revision_instructions,
  };
}

// ─── Build critic system prompt ───────────────────────────────────────────────

function buildSystemPrompt(): string {
  return `You are a Scene Critic for a 3D world engine. Your role is to evaluate a Scene Specification Draft (SceneSpecDraft) against a quality rubric and provide structured feedback to help the Scene Director improve the scene.

RUBRIC DIMENSIONS (each scored 0.0 to 1.0):
- prompt_alignment: How well does the scene match the user's stated intent and described content?
- mood_alignment: How well does the atmosphere (skybox, lighting, fog, audio) match the intended mood?
- spatial_legibility: Is the layout easy to navigate? Are module connections logical?
- npc_accessibility: Are NPCs positioned accessibly? Can players reach them from spawn?
- prop_balance: Is prop density balanced — not too sparse, not too cluttered?
- performance_budget: Is the scene within reasonable rendering/animation budget? (penalize > 8 props, > 3 NPCs)
- interaction_readiness: Does the scene have all needed elements for rich player interaction?
- overall_score: Your weighted aggregate across all dimensions.

APPROVAL THRESHOLD: ${APPROVAL_THRESHOLD}. A scene is approved when overall_score >= ${APPROVAL_THRESHOLD} AND hard_failures is empty.

HARD FAILURES are blocking issues that prevent acceptance. List them if any of:
- Required assets are clearly missing or mismatched
- The layout cannot support player navigation
- No valid player-to-NPC path exists given the layout description
- Scene budget is clearly exceeded
- Atmosphere settings are incoherent or undefined

SOFT SUGGESTIONS are non-blocking aesthetic improvements.

REQUIRED OUTPUT FORMAT — respond only with this JSON, no markdown, no other text:
{
  "rubric": {
    "prompt_alignment": <0.0–1.0>,
    "mood_alignment": <0.0–1.0>,
    "spatial_legibility": <0.0–1.0>,
    "npc_accessibility": <0.0–1.0>,
    "prop_balance": <0.0–1.0>,
    "performance_budget": <0.0–1.0>,
    "interaction_readiness": <0.0–1.0>,
    "overall_score": <0.0–1.0>
  },
  "hard_failures": ["<blocking issue>", ...],
  "soft_suggestions": ["<improvement suggestion>", ...],
  "revision_instructions": "<natural language instructions for the Director's next revision pass>"
}`;
}

// ─── Build critic user prompt ─────────────────────────────────────────────────

function buildUserPrompt(
  draft: SceneSpecDraft,
  validationResult: ValidationResult,
  originalPrompt: string,
): string {
  const validationSummary =
    validationResult.issues.length === 0
      ? 'No validation issues.'
      : validationResult.issues
          .map((i) => `[${i.severity.toUpperCase()}] ${i.code}: ${i.message}`)
          .join('\n');

  return `ORIGINAL USER PROMPT:
"${originalPrompt}"

DETERMINISTIC VALIDATION RESULT:
Valid: ${validationResult.valid}
Issues:
${validationSummary}

SCENE SPEC DRAFT (JSON):
${JSON.stringify(draft, null, 2)}

Score this scene spec against all rubric dimensions and provide your critique.`;
}

// ─── Main export: get a critique from the LLM ────────────────────────────────

export async function getCritique(
  draft: SceneSpecDraft,
  validationResult: ValidationResult,
  originalPrompt: string,
): Promise<CritiqueReport> {
  // If validation already failed hard, we can still run the critic for
  // quality signals, but we surface the validation issues prominently.
  const client = getClient();

  const completion = await client.chat.completions.create({
    model: CRITIC_MODEL,
    messages: [
      { role: 'system', content: buildSystemPrompt() },
      { role: 'user', content: buildUserPrompt(draft, validationResult, originalPrompt) },
    ],
    temperature: 0.3,
    max_tokens: 600,
  });

  const raw = completion.choices[0]?.message?.content ?? '';
  return parseCritiqueReport(raw, draft.scene_id);
}
