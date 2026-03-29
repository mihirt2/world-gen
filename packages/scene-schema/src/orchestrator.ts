import { z } from "zod";

import {
  BudgetReportSchema,
  CompiledSceneManifestSchema,
  LayoutConnectionSchema,
  LayoutModuleSchema,
  SceneSpecDraftSchema,
  SupportedVisualControlSchema,
  ValidationIssueSchema,
  Vector3Schema,
  VisualOverridesSchema,
} from "./core";

const scoreSchema = z.number().min(0).max(1);

export const PlanningComplexitySchema = z.enum(["low", "medium", "high"]);
export const PlanningProviderSchema = z.enum(["stub", "k2_think", "openrouter"]);

export const PromptIntentSchema = z.object({
  prompt: z.string().min(1),
  world_family_hint: z.string().min(1).optional(),
  environment_tags: z.array(z.string()).default([]),
  mood_tags: z.array(z.string()).default([]),
  object_motifs: z.array(z.string()).default([]),
  interaction_tone: z.string().min(1).optional(),
  complexity: PlanningComplexitySchema.default("medium"),
});

export const SceneQualityRubricSchema = z.object({
  prompt_alignment: scoreSchema,
  mood_alignment: scoreSchema,
  spatial_legibility: scoreSchema,
  prop_balance: scoreSchema,
  performance_budget: scoreSchema,
  interaction_readiness: scoreSchema,
  overall_score: scoreSchema,
});

export const CritiqueReportSchema = z.object({
  summary: z.string().min(1),
  blocking_issues: z.array(z.string()).default([]),
  suggested_revisions: z.array(z.string()).default([]),
  rubric: SceneQualityRubricSchema,
});

export const VisualViewCaptureSchema = z.object({
  view_id: z.string().min(1),
  yaw_deg: z.number().finite(),
  pitch_deg: z.number().finite(),
  distance: z.number().positive(),
  image_base64: z.string().min(1),
});

export const VisualNodeSummarySchema = z.object({
  node_id: z.string().min(1),
  kind: z.enum(["module_recipe", "prop_recipe", "light"]),
  template_id: z.string().min(1).optional(),
  theme_variant: z.string().min(1).optional(),
  current_values: z.record(z.string(), z.unknown()).default({}),
  supported_controls: z.array(SupportedVisualControlSchema).default([]),
});

export const VisualViewFindingSchema = z.object({
  view_id: z.string().min(1),
  summary: z.string().min(1),
  issues: z.array(z.string()).default([]),
});

export const VisualSeerReportSchema = z.object({
  summary: z.string().min(1),
  overall_score: scoreSchema,
  should_revise: z.boolean().default(false),
  confidence: scoreSchema.default(0.5),
  blocking_visual_issues: z.array(z.string()).default([]),
  recommended_revisions: z.array(z.string()).default([]),
  view_findings: z.array(VisualViewFindingSchema).default([]),
  visual_override_patch: VisualOverridesSchema.default({
    module_overrides: [],
    prop_overrides: [],
    light_overrides: [],
    atmosphere_override: null,
  }),
});

export const VisualFeedbackRequestSchema = z.object({
  original_prompt: z.string().min(1),
  manifest: CompiledSceneManifestSchema,
  draft: SceneSpecDraftSchema.optional(),
  screenshots: z.array(VisualViewCaptureSchema).min(1),
  render_node_summaries: z.array(VisualNodeSummarySchema).default([]),
});

export const VisualFeedbackResponseSchema = z.object({
  ok: z.boolean(),
  feedback: z.string().min(1),
  issues: z.array(z.string()).default([]),
  seer_report: VisualSeerReportSchema.optional(),
  images_analyzed: z.number().int().nonnegative().default(0),
});

export const VisualRevisionRequestSchema = z.object({
  prompt: z.string().min(1),
  draft: SceneSpecDraftSchema,
  manifest: CompiledSceneManifestSchema,
  seer_report: VisualSeerReportSchema,
  max_iterations: z.number().int().positive().max(2).default(1),
  provider: PlanningProviderSchema.default("openrouter"),
});

export const ModuleCatalogSummarySchema = z.object({
  module_id: z.string().min(1),
  world_family: z.string().min(1),
  tags: z.array(z.string()),
  budget_points: z.number().int().nonnegative(),
  connector_ids: z.array(z.string()),
  anchor_ids: z.array(z.string()),
});

export const PropCatalogSummarySchema = z.object({
  prop_id: z.string().min(1),
  valid_anchor_kinds: z.array(z.string().min(1)),
  required_tags: z.array(z.string()),
  budget_points: z.number().int().nonnegative(),
});

export const GetModuleDetailsToolArgumentsSchema = z.object({
  module_id: z.string().min(1),
});

export const GetPropDetailsToolArgumentsSchema = z.object({
  prop_id: z.string().min(1),
});

export const GetVisualControlsToolArgumentsSchema = z.object({
  target_kind: z.enum(["module", "prop", "light", "atmosphere"]),
  module_id: z.string().min(1).optional(),
  prop_id: z.string().min(1).optional(),
});

export const AutoLayoutSceneToolArgumentsSchema = z.object({
  modules: z
    .array(
      z.object({
        module_id: z.string().min(1),
        instance_id: z.string().min(1),
      }),
    )
    .min(1),
  root_position: Vector3Schema.default([0, 0, 0]),
});

export const SuggestPropPlacementsToolArgumentsSchema = z.object({
  draft: SceneSpecDraftSchema,
});

export const InspectSceneToolArgumentsSchema = z.object({
  draft: SceneSpecDraftSchema,
});

export const ListModulesToolArgumentsSchema = z.object({
  world_family: z.string().min(1).optional(),
  required_tags: z.array(z.string()).default([]),
});

export const ListPropsToolArgumentsSchema = z.object({
  valid_anchor_kind: z.enum(["prop"]).optional(),
  required_tags: z.array(z.string()).default([]),
});

export const ValidateSceneToolArgumentsSchema = z.object({
  draft: SceneSpecDraftSchema,
});

export const CompileSceneToolArgumentsSchema = z.object({
  draft: SceneSpecDraftSchema,
});

export const ModuleDetailsSchema = z.object({
  module_id: z.string(),
  world_family: z.string(),
  tags: z.array(z.string()),
  budget_points: z.number().int().nonnegative(),
  connectors: z.array(
    z.object({
      id: z.string(),
      type: z.string(),
      local_position: Vector3Schema,
    }),
  ),
  anchors: z.array(
    z.object({
      id: z.string(),
      kind: z.string(),
      local_position: Vector3Schema,
      tags: z.array(z.string()),
    }),
  ),
});

export const PropDetailsSchema = z.object({
  prop_id: z.string(),
  valid_anchor_kinds: z.array(z.string()),
  required_tags: z.array(z.string()),
  budget_points: z.number().int().nonnegative(),
  size: Vector3Schema,
});

export const VisualControlsResultSchema = z.object({
  controls: z.array(SupportedVisualControlSchema),
});

export const SuggestedPlacementSchema = z.object({
  prop_id: z.string(),
  anchor_ref: z.string(),
  module_id: z.string(),
  anchor_tags: z.array(z.string()),
  budget_points: z.number().int().nonnegative(),
});

export const ModuleOverlapSchema = z.object({
  a: z.string(),
  b: z.string(),
  overlap_x: z.number().nonnegative(),
  overlap_z: z.number().nonnegative(),
});

export const ConnectorGapSchema = z.object({
  from: z.string(),
  to: z.string(),
  distance: z.number().nonnegative(),
});

export const AutoLayoutSceneToolResultSchema = z.object({
  tool_name: z.literal("auto_layout_scene"),
  ok: z.literal(true),
  modules: z.array(LayoutModuleSchema),
  connections: z.array(LayoutConnectionSchema),
});

export const SuggestPropPlacementsToolResultSchema = z.object({
  tool_name: z.literal("suggest_prop_placements"),
  ok: z.literal(true),
  placements: z.array(SuggestedPlacementSchema),
});

export const InspectSceneToolResultSchema = z.object({
  tool_name: z.literal("inspect_scene"),
  ok: z.literal(true),
  issues: z.array(ValidationIssueSchema),
  budget: BudgetReportSchema.optional(),
  overlaps: z.array(ModuleOverlapSchema).default([]),
  connector_gaps: z.array(ConnectorGapSchema).default([]),
  unoccupied_anchor_refs: z.array(z.string()).default([]),
});

export const GetVisualControlsToolResultSchema = z.object({
  tool_name: z.literal("get_visual_controls"),
  ok: z.literal(true),
  controls: z.array(SupportedVisualControlSchema),
});

export const ScenePlanningToolCallSchema = z.discriminatedUnion("tool_name", [
  z.object({
    tool_name: z.literal("list_modules"),
    arguments: ListModulesToolArgumentsSchema,
  }),
  z.object({
    tool_name: z.literal("get_module_details"),
    arguments: GetModuleDetailsToolArgumentsSchema,
  }),
  z.object({
    tool_name: z.literal("list_props"),
    arguments: ListPropsToolArgumentsSchema,
  }),
  z.object({
    tool_name: z.literal("get_prop_details"),
    arguments: GetPropDetailsToolArgumentsSchema,
  }),
  z.object({
    tool_name: z.literal("auto_layout_scene"),
    arguments: AutoLayoutSceneToolArgumentsSchema,
  }),
  z.object({
    tool_name: z.literal("suggest_prop_placements"),
    arguments: SuggestPropPlacementsToolArgumentsSchema,
  }),
  z.object({
    tool_name: z.literal("inspect_scene"),
    arguments: InspectSceneToolArgumentsSchema,
  }),
  z.object({
    tool_name: z.literal("validate_scene"),
    arguments: ValidateSceneToolArgumentsSchema,
  }),
  z.object({
    tool_name: z.literal("compile_scene"),
    arguments: CompileSceneToolArgumentsSchema,
  }),
  z.object({
  tool_name: z.literal("get_visual_controls"),
  arguments: GetVisualControlsToolArgumentsSchema,
}),
]);

export const ScenePlanningToolResultSchema = z.discriminatedUnion("tool_name", [
  z.object({
    tool_name: z.literal("list_modules"),
    ok: z.literal(true),
    modules: z.array(ModuleCatalogSummarySchema),
  }),
  z.object({
    tool_name: z.literal("get_module_details"),
    ok: z.literal(true),
    module: ModuleDetailsSchema,
  }),
  z.object({
    tool_name: z.literal("list_props"),
    ok: z.literal(true),
    props: z.array(PropCatalogSummarySchema),
  }),
  z.object({
    tool_name: z.literal("get_prop_details"),
    ok: z.literal(true),
    prop: PropDetailsSchema,
  }),
  AutoLayoutSceneToolResultSchema,
  SuggestPropPlacementsToolResultSchema,
  InspectSceneToolResultSchema,
  GetVisualControlsToolResultSchema,
  z.object({
    tool_name: z.literal("validate_scene"),
    ok: z.boolean(),
    issues: z.array(ValidationIssueSchema),
    budget: BudgetReportSchema.optional(),
  }),
  z.object({
    tool_name: z.literal("compile_scene"),
    ok: z.boolean(),
    issues: z.array(ValidationIssueSchema),
    manifest: CompiledSceneManifestSchema.optional(),
  }),
]);

export const DirectorTurnSchema = z.object({
  intent: PromptIntentSchema,
  draft: SceneSpecDraftSchema,
  tool_calls: z.array(ScenePlanningToolCallSchema).default([]),
  notes: z.string().min(1).optional(),
});

export const PlanningRequestSchema = z.object({
  prompt: z.string().min(1),
  world_family_hint: z.string().min(1).optional(),
  max_iterations: z.number().int().positive().max(4).default(3),
  budget_cap: z.number().int().positive().optional(),
  provider: PlanningProviderSchema.default("stub"),
});

export const PlanningResponseSchema = z.object({
  provider: PlanningProviderSchema,
  director_turn: DirectorTurnSchema,
  tool_results: z.array(ScenePlanningToolResultSchema).default([]),
  validation_issues: z.array(ValidationIssueSchema).default([]),
  critique: CritiqueReportSchema.optional(),
});

export type PlanningComplexity = z.infer<typeof PlanningComplexitySchema>;
export type PlanningProvider = z.infer<typeof PlanningProviderSchema>;
export type PromptIntent = z.infer<typeof PromptIntentSchema>;
export type SceneQualityRubric = z.infer<typeof SceneQualityRubricSchema>;
export type CritiqueReport = z.infer<typeof CritiqueReportSchema>;
export type VisualViewCapture = z.infer<typeof VisualViewCaptureSchema>;
export type VisualNodeSummary = z.infer<typeof VisualNodeSummarySchema>;
export type VisualViewFinding = z.infer<typeof VisualViewFindingSchema>;
export type VisualSeerReport = z.infer<typeof VisualSeerReportSchema>;
export type VisualFeedbackRequest = z.infer<typeof VisualFeedbackRequestSchema>;
export type VisualFeedbackResponse = z.infer<typeof VisualFeedbackResponseSchema>;
export type VisualRevisionRequest = z.infer<typeof VisualRevisionRequestSchema>;
export type ModuleCatalogSummary = z.infer<typeof ModuleCatalogSummarySchema>;
export type PropCatalogSummary = z.infer<typeof PropCatalogSummarySchema>;
export type GetModuleDetailsToolArguments = z.infer<typeof GetModuleDetailsToolArgumentsSchema>;
export type GetPropDetailsToolArguments = z.infer<typeof GetPropDetailsToolArgumentsSchema>;
export type AutoLayoutSceneToolArguments = z.infer<typeof AutoLayoutSceneToolArgumentsSchema>;
export type SuggestPropPlacementsToolArguments = z.infer<
  typeof SuggestPropPlacementsToolArgumentsSchema
>;
export type InspectSceneToolArguments = z.infer<typeof InspectSceneToolArgumentsSchema>;
export type ListModulesToolArguments = z.infer<typeof ListModulesToolArgumentsSchema>;
export type ListPropsToolArguments = z.infer<typeof ListPropsToolArgumentsSchema>;
export type ValidateSceneToolArguments = z.infer<typeof ValidateSceneToolArgumentsSchema>;
export type CompileSceneToolArguments = z.infer<typeof CompileSceneToolArgumentsSchema>;
export type ModuleDetails = z.infer<typeof ModuleDetailsSchema>;
export type PropDetails = z.infer<typeof PropDetailsSchema>;
export type SuggestedPlacement = z.infer<typeof SuggestedPlacementSchema>;
export type ModuleOverlap = z.infer<typeof ModuleOverlapSchema>;
export type ConnectorGap = z.infer<typeof ConnectorGapSchema>;
export type ScenePlanningToolCall = z.infer<typeof ScenePlanningToolCallSchema>;
export type ScenePlanningToolResult = z.infer<typeof ScenePlanningToolResultSchema>;
export type GetVisualControlsToolArguments = z.infer<typeof GetVisualControlsToolArgumentsSchema>;
export type DirectorTurn = z.infer<typeof DirectorTurnSchema>;
export type PlanningRequest = z.infer<typeof PlanningRequestSchema>;
export type PlanningResponse = z.infer<typeof PlanningResponseSchema>;

export function parsePromptIntent(input: unknown): PromptIntent {
  return PromptIntentSchema.parse(input);
}

export function parsePlanningRequest(input: unknown): PlanningRequest {
  return PlanningRequestSchema.parse(input);
}

export function parsePlanningResponse(input: unknown): PlanningResponse {
  return PlanningResponseSchema.parse(input);
}

export function parseVisualFeedbackRequest(input: unknown): VisualFeedbackRequest {
  return VisualFeedbackRequestSchema.parse(input);
}

export function parseVisualRevisionRequest(input: unknown): VisualRevisionRequest {
  return VisualRevisionRequestSchema.parse(input);
}
