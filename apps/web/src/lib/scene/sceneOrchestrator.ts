import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { compileScene } from '@world-gen/world-engine';
import { defaultSceneRegistry } from '@world-gen/asset-registry';
import type { SceneSpecDraft, CompiledSceneManifest } from '@world-gen/scene-schema';
import { getArchetypeIds } from '@/lib/character/archetypes';
import { generateSceneDraft, type DirectorContext } from './directorModel';
import { validateDraft, validateDraftSimple } from './sceneValidator';
import { getCritique } from './criticModel';
import { reviseSceneDraft } from './refinementLoop';
import type { CritiqueReport } from './sceneTypes';
import { normalizeSceneDraft } from './draftNormalizer';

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

function truncateForFileSegment(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48) || 'scene';
}

async function writeFailureDebugDump(
  kind: string,
  draft: SceneSpecDraft | undefined,
  detail: unknown,
): Promise<void> {
  try {
    const baseDir = path.join(process.cwd(), '.scene-debug');
    await mkdir(baseDir, { recursive: true });
    const sceneId = truncateForFileSegment(draft?.scene_id ?? 'unknown-scene');
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const filePath = path.join(baseDir, `${timestamp}-${sceneId}-${kind}.json`);
    await writeFile(
      filePath,
      JSON.stringify(
        {
          kind,
          saved_at: new Date().toISOString(),
          scene_id: draft?.scene_id ?? null,
          world_family: draft?.world_family ?? null,
          draft,
          detail,
        },
        null,
        2,
      ),
      'utf8',
    );
    console.error('[scene-orchestrator] wrote failure debug dump', { filePath, kind });
  } catch (error) {
    console.error('[scene-orchestrator] failed to write debug dump', {
      kind,
      error: error instanceof Error ? error.message : String(error),
    });
  }
}

// ─── Build DirectorContext from the real asset registry ───────────────────────

function buildDirectorContext(userPrompt: string, worldFamily?: string): DirectorContext {
  const worldFamilies = [...new Set(defaultSceneRegistry.modules.map((m) => m.world_family))];
  const availableModules = defaultSceneRegistry.modules.map((m) => m.module_id);
  const availableProps = defaultSceneRegistry.props.map((p) => p.prop_id);
  const availableArchetypes = getArchetypeIds();

  return {
    userPrompt,
    worldFamily,
    worldFamilies,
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

function validationIssuesToCritique(
  draft: SceneSpecDraft,
  issues: ReturnType<typeof validateDraftSimple>['issues']
): CritiqueReport {
  const hardFailures = issues
    .filter((issue) => issue.severity === 'error')
    .map((issue) => `[${issue.code}] ${issue.message}`);

  const softSuggestions = issues
    .filter((issue) => issue.severity !== 'error')
    .map((issue) => `[${issue.code}] ${issue.message}`);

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
    hard_failures: hardFailures,
    soft_suggestions: softSuggestions,
    approved: false,
    revision_instructions: [
      'Fix the deterministic validation errors exactly.',
      'Use one valid world_family shared by every module.',
      'Use only real connection endpoints from declared module instance_ids.',
      'Use only real prop anchor_ref values in instance_id.anchor_id form.',
      hardFailures.length > 0 ? `Validation failures: ${hardFailures.join('; ')}` : '',
    ]
      .filter(Boolean)
      .join(' '),
  };
}

// ─── Main orchestrator ────────────────────────────────────────────────────────

/**
 * Runs the full pipeline:
 *   Director → Validator → (Critic → Refiner)* → Compiler
 *
 * Implements the loop described in spec section 18.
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
    draft = normalizeSceneDraft(await generateSceneDraft(ctx));
    emit('validating', { draft, phase: 'initial_draft' });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    emit('failed', { error: message });
    return { ok: false, iterations: 0, error: `Director failed: ${message}` };
  }

  // ── Step 2: Deterministic validation ─────────────────────────────────────
  emit('validating', { draft });

  let initialValidation = validateDraftSimple(draft);
  if (!initialValidation.valid) {
    let repairedDraft = draft;

    for (let attempt = 0; attempt < 2 && !initialValidation.valid; attempt += 1) {
      const repairCritique = validationIssuesToCritique(repairedDraft, initialValidation.issues);
      emit('refining', {
        critique: repairCritique,
        iteration: attempt + 1,
        phase: 'validation_repair',
      });

      try {
        const revised = normalizeSceneDraft(await reviseSceneDraft(repairedDraft, repairCritique));
        repairedDraft = revised;
        emit('validating', {
          draft: revised,
          iteration: attempt + 1,
          phase: 'validation_repair_result',
        });
        initialValidation = validateDraftSimple(revised);
      } catch {
        break;
      }
    }

    draft = repairedDraft;
  }

  if (!initialValidation.valid) {
    await writeFailureDebugDump('validation_failed', draft, initialValidation.issues);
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
      revised = normalizeSceneDraft(await reviseSceneDraft(draft, critique));
      emit('refining', { critique, iteration: iterations, draft: revised, phase: 'revision_result' });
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
    await writeFailureDebugDump('compile_failed', draft, compileResult.issues);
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
