/**
 * @deprecated Legacy TypeScript orchestration wrapper.
 * The production MVP path is /create -> /api/orchestrate -> services/orchestrator.
 */
import { compileScene } from '@world-gen/world-engine';
import { defaultSceneRegistry } from '@world-gen/asset-registry';
import type { SceneSpecDraft, CompiledSceneManifest } from '@world-gen/scene-schema';
import { generateSceneDraft, type DirectorContext } from './directorModel';
import { validateDraft, validateDraftSimple } from './sceneValidator';
import { getCritique } from './criticModel';
import { reviseSceneDraft } from './refinementLoop';
import type { CritiqueReport } from './sceneTypes';

// ─── Orchestrator types ───────────────────────────────────────────────────────

export type OrchestratorStage =
  | 'generating'
  | 'validating'
  | 'critiquing'
  | 'refining'
  | 'compiling'
  | 'done'
  | 'failed';

export interface OrchestratorConfig {
  /** Maximum Critic → Director revision cycles. Default: 3 */
  maxRefinementIterations: number;
  /** overall_score threshold for Critic approval. Default: 0.65 */
  approvalThreshold: number;
  /** Optional progress callback invoked on each stage transition. */
  onProgress?: (stage: OrchestratorStage, data: unknown) => void;
}

export interface OrchestratorResult {
  ok: boolean;
  manifest?: CompiledSceneManifest;
  draft?: SceneSpecDraft;
  critique?: CritiqueReport;
  iterations: number;
  error?: string;
}

const DEFAULT_CONFIG: OrchestratorConfig = {
  maxRefinementIterations: 3,
  approvalThreshold: 0.65,
};

// ─── Build DirectorContext from the real asset registry ───────────────────────

function buildDirectorContext(userPrompt: string, worldFamily?: string): DirectorContext {
  const availableModules = defaultSceneRegistry.modules.map((m) => m.module_id);
  const availableProps = defaultSceneRegistry.props.map((p) => p.prop_id);

  // Character archetypes are a web-layer concept. Provide the known defaults.
  const availableArchetypes = [
    'young_supportive_wizard',
    'ancient_scholar',
    'forest_guardian',
    'wandering_merchant',
  ];

  return {
    userPrompt,
    worldFamily,
    availableModules,
    availableProps,
    availableArchetypes,
    constraints: {
      maxProps: 8,
      maxModules: 4,
      maxNpcs: 3,
    },
  };
}

// ─── Main orchestrator ────────────────────────────────────────────────────────

/**
 * LEGACY ONLY.
 * Runs the older TS-only pipeline:
 *   Director -> Validator -> (Critic -> Refiner)* -> Compiler
 *
 * Production routing now lives in the Python orchestrator.
 */
export async function orchestrateScene(
  userPrompt: string,
  config?: Partial<OrchestratorConfig>,
): Promise<OrchestratorResult> {
  const cfg: OrchestratorConfig = { ...DEFAULT_CONFIG, ...config };
  const emit = (stage: OrchestratorStage, data: unknown = null) =>
    cfg.onProgress?.(stage, data);

  // ── Step 1: Generate initial scene draft via the Director ─────────────────
  emit('generating', { userPrompt });

  let draft: SceneSpecDraft;
  try {
    const ctx = buildDirectorContext(userPrompt);
    draft = await generateSceneDraft(ctx);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    emit('failed', { error: message });
    return { ok: false, iterations: 0, error: `Director failed: ${message}` };
  }

  // ── Step 2: Deterministic validation ─────────────────────────────────────
  emit('validating', { draft });

  const initialValidation = validateDraftSimple(draft);
  if (!initialValidation.valid) {
    const errorList = initialValidation.issues
      .filter((i) => i.severity === 'error')
      .map((i) => `[${i.code}] ${i.message}`)
      .join('; ');
    emit('failed', { issues: initialValidation.issues });
    return {
      ok: false,
      draft,
      iterations: 0,
      error: `Scene failed validation: ${errorList}`,
    };
  }

  // ── Steps 3–4: Critic → Refiner loop ─────────────────────────────────────
  let iterations = 0;
  let lastCritique: CritiqueReport | undefined;

  for (let i = 0; i < cfg.maxRefinementIterations; i++) {
    iterations = i + 1;

    // 3a. Critique the current draft
    emit('critiquing', { draft, iteration: iterations });

    let critique: CritiqueReport;
    try {
      const validation = validateDraftSimple(draft);
      critique = await getCritique(draft, validation, userPrompt);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      emit('failed', { error: message });
      return {
        ok: false,
        draft,
        iterations,
        error: `Critic model failed on iteration ${iterations}: ${message}`,
      };
    }

    lastCritique = critique;

    // 3b. If approved, break out of the loop
    if (critique.approved) {
      break;
    }

    // 3c. If this is the last allowed iteration, stop without refining further
    if (i >= cfg.maxRefinementIterations - 1) {
      break;
    }

    // 3d. Refine — ask the Director LLM to revise based on the critique
    emit('refining', { critique, iteration: iterations });

    let revised: SceneSpecDraft;
    try {
      revised = await reviseSceneDraft(draft, critique);
    } catch (err) {
      // Revision failure is non-fatal — keep the current draft and stop looping
      break;
    }

    // Re-validate the revised draft before accepting it
    const revisedValidation = validateDraft(revised);
    if (revisedValidation.ok) {
      draft = revised;
    }
    // If re-validation fails, keep the last known-good draft and stop
    else {
      break;
    }
  }

  // ── Step 5: Compile the final draft ──────────────────────────────────────
  emit('compiling', { draft });

  const compileResult = compileScene(draft, defaultSceneRegistry);

  if (!compileResult.ok) {
    const errorList = compileResult.issues
      .filter((i) => i.severity === 'error')
      .map((i) => `[${i.code}] ${i.message}`)
      .join('; ');
    emit('failed', { issues: compileResult.issues });
    return {
      ok: false,
      draft,
      critique: lastCritique,
      iterations,
      error: `Compilation failed: ${errorList}`,
    };
  }

  emit('done', { manifest: compileResult.manifest });

  return {
    ok: true,
    manifest: compileResult.manifest,
    draft,
    critique: lastCritique,
    iterations,
  };
}
