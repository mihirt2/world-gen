// ─── Re-exports from canonical packages ───────────────────────────────────────
// These types come from @world-gen/scene-schema and are the authoritative
// definitions shared across the monorepo.

export type {
  SceneSpecDraft,
  ValidationIssue,
  CompiledSceneManifest,
  SceneUI,
  SceneConstraints,
  Atmosphere,
  LayoutModule,
  LayoutConnection,
  PropRequest,
  Vector3,
  Transform,
  ResolvedModule,
  ResolvedAnchor,
  BudgetReport,
} from '@world-gen/scene-schema';

export {
  SceneSpecDraftSchema,
  CompiledSceneManifestSchema,
} from '@world-gen/scene-schema';

// ─── Web-layer extensions (not in @world-gen/scene-schema) ───────────────────

/**
 * A character spawn request — web-layer concept layered on top of SceneSpecDraft.
 * The canonical schema does not include characters since the character service
 * is a separate subsystem (spec section 12).
 */
export interface SceneCharacter {
  character_archetype: string;
  spawn_anchor: string;
  behavior_profile: string;
  conversation_profile: string;
}

/**
 * Quality evaluation rubric (spec section 9).
 * Used by the Critic model; not part of the core scene DSL schema.
 */
export interface SceneQualityRubric {
  /** How well does the scene match the user's stated intent? 0–1 */
  prompt_alignment: number;
  /** How well does the atmosphere match the intended mood? 0–1 */
  mood_alignment: number;
  /** Is the layout easy to navigate and understand spatially? 0–1 */
  spatial_legibility: number;
  /** Are NPCs reachable and well-positioned for interaction? 0–1 */
  npc_accessibility: number;
  /** Is prop density balanced — not too sparse, not too cluttered? 0–1 */
  prop_balance: number;
  /** Is the scene within triangle/draw/animation budget? 0–1 */
  performance_budget: number;
  /** Does the scene have everything needed to support player interaction? 0–1 */
  interaction_readiness: number;
  /** Weighted aggregate of all dimensions. 0–1 */
  overall_score: number;
}

/**
 * Thin wrapper around the world-engine's SceneValidationResult used in the
 * web layer. Mirrors the shape of ValidationResult from the old local validator
 * so that criticModel.ts and the API route don't need to change their call sites.
 */
export interface ValidationResult {
  /** False if any issue has severity === 'error'. */
  valid: boolean;
  issues: import('@world-gen/scene-schema').ValidationIssue[];
}

/**
 * Critique report produced by the Critic LLM (spec section 8.3).
 */
export interface CritiqueReport {
  scene_id: string;
  rubric: SceneQualityRubric;
  /** Blocking issues that prevent the scene from being accepted. */
  hard_failures: string[];
  /** Aesthetic or quality suggestions for the Director to consider. */
  soft_suggestions: string[];
  /** True if overall_score >= threshold and hard_failures is empty. */
  approved: boolean;
  /** Natural language instructions for the Director's next revision pass. */
  revision_instructions: string;
}
