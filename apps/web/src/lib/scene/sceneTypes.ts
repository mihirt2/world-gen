// ─── Scene DSL Types (spec section 6) ────────────────────────────────────────

export interface SceneModuleInstance {
  module_id: string;
  instance_id: string;
  transform: {
    position: [number, number, number];
    rotation: [number, number, number];
    scale: [number, number, number];
  };
}

// "m1.exit_north" → "m2.entry_south"
export interface SceneConnection {
  from: string;
  to: string;
}

export interface SceneProp {
  prop_id: string;
  anchor_ref: string;
}

export interface SceneCharacter {
  character_archetype: string;
  spawn_anchor: string;
  behavior_profile: string;
  conversation_profile: string;
}

export interface SceneAtmosphere {
  skybox: string;
  lighting: string;
  fog_density: number;
  ambient_audio: string;
}

export interface SceneUI {
  subtitle_mode: string;
  talk_prompt: boolean;
  world_journal: boolean;
}

export interface SceneConstraints {
  max_active_npcs: number;
  interaction_radius: number;
}

export interface SceneSpecDraft {
  scene_id: string;
  world_family: string;
  layout: {
    modules: SceneModuleInstance[];
    connections: SceneConnection[];
  };
  atmosphere: SceneAtmosphere;
  props: SceneProp[];
  characters: SceneCharacter[];
  ui: SceneUI;
  constraints: SceneConstraints;
  /** The original user prompt that generated this draft. */
  prompt_intent?: string;
}

// ─── Scene Quality Rubric (spec section 9) ───────────────────────────────────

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

// ─── Validation Result (deterministic validator, spec section 8.4) ───────────

export type ValidationSeverity = 'error' | 'warning';

export interface ValidationIssue {
  severity: ValidationSeverity;
  /** Machine-readable error code. */
  code: string;
  /** Human-readable explanation. */
  message: string;
  /** Optional dot-path to the offending field in the SceneSpecDraft. */
  field?: string;
}

export interface ValidationResult {
  /** False if any issue has severity === 'error'. */
  valid: boolean;
  issues: ValidationIssue[];
}

// ─── Critique Report (Critic LLM, spec section 8.3) ─────────────────────────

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
