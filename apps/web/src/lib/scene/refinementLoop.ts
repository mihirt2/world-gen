import OpenAI from 'openai';
import { defaultSceneRegistry } from '@world-gen/asset-registry';
import { SceneSpecDraftSchema } from '@world-gen/scene-schema';
import { validateDraftSimple } from './sceneValidator';
import { getCritique } from './criticModel';
import type { SceneSpecDraft } from '@world-gen/scene-schema';
import type { CritiqueReport, ValidationResult } from './sceneTypes';
import { normalizeSceneDraft } from './draftNormalizer';
import {
  createLoggedChatCompletion,
  createSceneLlmClient,
  resolveSceneModel,
} from '@/lib/llm/client';

// ─── OpenRouter client (OpenAI-compatible) ────────────────────────────────────

function getClient(): OpenAI {
  return createSceneLlmClient();
}

const DIRECTOR_MODEL = resolveSceneModel(
  process.env.OPENROUTER_DIRECTOR_MODEL,
  process.env.OPENROUTER_ACTOR_MODEL,
  'nousresearch/hermes-3-llama-3.1-405b'
);

// ─── Loop configuration ───────────────────────────────────────────────────────

export interface RefinementLoopConfig {
  /** Maximum number of planning iterations before accepting whatever we have. Default: 3 */
  maxIterations: number;
  /** Overall score threshold for approval. Default: 0.65 */
  approvalThreshold: number;
  /**
   * Optional callback invoked at the end of each iteration, before deciding
   * whether to continue. Useful for logging or UI progress updates.
   */
  onIteration?: (
    iteration: number,
    draft: SceneSpecDraft,
    critique: CritiqueReport,
    validation: ValidationResult,
  ) => void;
}

const DEFAULT_CONFIG: RefinementLoopConfig = {
  maxIterations: 3,
  approvalThreshold: 0.65,
};

function buildDraftRepairReference(draft: SceneSpecDraft): string {
  return draft.layout.modules
    .map((moduleRef) => {
      const module = defaultSceneRegistry.modulesById.get(moduleRef.module_id);
      if (!module) {
        return `- ${moduleRef.instance_id} -> ${moduleRef.module_id}: missing from registry`;
      }

      const connectors = module.connectors.map((connector) => connector.id).join(', ');
      const anchors = module.anchors
        .map((anchor) => `${moduleRef.instance_id}.${anchor.id} (${anchor.tags.join(', ')})`)
        .join(', ');

      return [
        `- instance ${moduleRef.instance_id} uses module ${module.module_id} [world_family=${module.world_family}]`,
        `  connectors: ${connectors || 'none'}`,
        `  anchors: ${anchors || 'none'}`,
      ].join('\n');
    })
    .join('\n');
}

// ─── Director-driven revision helper ─────────────────────────────────────────

/**
 * Calls the Director LLM to revise the scene draft based on critique feedback.
 * Returns a new SceneSpecDraft. Falls back to the original draft on parse error.
 */
export async function reviseSceneDraft(
  draft: SceneSpecDraft,
  critique: CritiqueReport,
): Promise<SceneSpecDraft> {
  getClient();
  const repairReference = buildDraftRepairReference(draft);

  const systemPrompt = `You are a scene director for a 3D world engine. Your job is to revise a Scene Specification Draft (SceneSpecDraft) based on critique feedback.

Rules:
- Return ONLY valid JSON matching the SceneSpecDraft schema — no markdown, no extra text.
- Do not change the scene_id.
- Apply only the changes described in the revision instructions.
- Keep every field present; do not drop optional fields.
- Use only real connector ids and anchor ids listed in the module reference below.
- Do not reuse the same anchor_ref for multiple props.
- Do not overlap modules in world space.

SceneSpecDraft schema fields:
scene_id, dsl_version ("0.1"), world_family, layout (modules[], connections[]), atmosphere (skybox, lighting, fog_density, ambient_audio), props[], ui (subtitle_mode, talk_prompt, world_journal, debug_panel), constraints (max_props, max_budget_points, interaction_radius)`;

  const userPrompt = `CRITIQUE REVISION INSTRUCTIONS:
${critique.revision_instructions}

HARD FAILURES TO FIX:
${critique.hard_failures.length > 0 ? critique.hard_failures.map((f) => `- ${f}`).join('\n') : 'None.'}

SOFT SUGGESTIONS TO CONSIDER:
${critique.soft_suggestions.length > 0 ? critique.soft_suggestions.map((s) => `- ${s}`).join('\n') : 'None.'}

MODULE REFERENCE FOR CURRENT DRAFT:
${repairReference}

CURRENT SCENE SPEC (JSON):
${JSON.stringify(draft, null, 2)}

Return the revised SceneSpecDraft as JSON.`;

  const completion = await createLoggedChatCompletion('scene', 'scene-director-revision', {
    model: DIRECTOR_MODEL,
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt },
    ],
    temperature: 0.5,
    max_tokens: 1200,
  });

  const raw = completion.choices[0]?.message?.content ?? '';
  const cleaned = raw.replace(/```(?:json)?\n?/g, '').trim();

  let revised: unknown;
  try {
    revised = JSON.parse(cleaned);
  } catch {
    // If the model returns non-parseable output, return the original draft
    // so the loop can still terminate gracefully.
    return draft;
  }

  if (typeof revised !== 'object' || revised === null) {
    return draft;
  }

  // Merge: ensure scene_id and dsl_version are preserved even if the model forgot them
  const merged = revised as Record<string, unknown>;
  if (!merged.scene_id) {
    merged.scene_id = draft.scene_id;
  }
  if (!merged.dsl_version) {
    merged.dsl_version = draft.dsl_version;
  }

  const parseResult = SceneSpecDraftSchema.safeParse(merged);
  return parseResult.success ? normalizeSceneDraft(parseResult.data) : draft;
}

// ─── Main refinement loop (spec section 18) ──────────────────────────────────

/**
 * Runs the Director → Validator → Critic → Director revision loop.
 *
 * Algorithm:
 *  1. Validate the current draft deterministically.
 *  2. If hard validation errors exist, return immediately (no LLM call).
 *  3. Call the Critic LLM to score and suggest improvements.
 *  4. If approved or max iterations reached, return.
 *  5. Otherwise, call the Director LLM to revise, then loop.
 */
export async function runRefinementLoop(
  initialDraft: SceneSpecDraft,
  originalPrompt: string,
  config?: Partial<RefinementLoopConfig>,
): Promise<{ finalDraft: SceneSpecDraft; critique: CritiqueReport; iterations: number }> {
  const cfg: RefinementLoopConfig = { ...DEFAULT_CONFIG, ...config };

  let draft = initialDraft;
  let iteration = 0;

  // Produce a safe fallback critique for early-exit cases where validation fails
  // before any LLM call is made.
  function hardValidationFailureCritique(validation: ValidationResult): CritiqueReport {
    const errorMessages = validation.issues
      .filter((i) => i.severity === 'error')
      .map((i) => `[${i.code}] ${i.message}`);

    return {
      scene_id: draft.scene_id,
      rubric: {
        prompt_alignment: 0,
        mood_alignment: 0,
        spatial_legibility: 0,
        npc_accessibility: 0,
        prop_balance: 0,
        performance_budget: 0,
        interaction_readiness: 0,
        overall_score: 0,
      },
      hard_failures: errorMessages,
      soft_suggestions: [],
      approved: false,
      revision_instructions: `Fix the following hard validation errors before resubmitting: ${errorMessages.join('; ')}`,
    };
  }

  // Initial validation check — exit immediately on hard errors
  const initialValidation = validateDraftSimple(draft);
  if (!initialValidation.valid) {
    return {
      finalDraft: draft,
      critique: hardValidationFailureCritique(initialValidation),
      iterations: 0,
    };
  }

  let lastCritique: CritiqueReport | null = null;

  while (iteration < cfg.maxIterations) {
    iteration += 1;

    // Step 1: Validate current draft
    const validation = validateDraftSimple(draft);

    // Step 2: Hard validation errors → exit loop
    if (!validation.valid) {
      const failureCritique = hardValidationFailureCritique(validation);
      cfg.onIteration?.(iteration, draft, failureCritique, validation);
      return { finalDraft: draft, critique: failureCritique, iterations: iteration };
    }

    // Step 3: Ask the Critic LLM to score and suggest improvements
    const critique = await getCritique(draft, validation, originalPrompt);
    lastCritique = critique;

    cfg.onIteration?.(iteration, draft, critique, validation);

    // Step 4: If approved or last iteration, stop
    if (critique.approved || iteration >= cfg.maxIterations) {
      return { finalDraft: draft, critique, iterations: iteration };
    }

    // Step 5: Ask the Director LLM to revise the draft
    draft = await reviseSceneDraft(draft, critique);
  }

  // Safety net: if the loop exits without an explicit return (shouldn't happen),
  // return whatever we last had.
  const finalValidation = validateDraftSimple(draft);
  const finalCritique =
    lastCritique ??
    (finalValidation.valid
      ? await getCritique(draft, finalValidation, originalPrompt)
      : hardValidationFailureCritique(finalValidation));

  return { finalDraft: draft, critique: finalCritique, iterations: iteration };
}
