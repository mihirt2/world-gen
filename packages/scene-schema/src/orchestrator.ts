import { z } from "zod";

import {
  AtmosphereSchema,
  BudgetReportSchema,
  CompiledSceneManifestSchema,
  ConstraintsSchema,
  LayoutConnectionSchema,
  LayoutModuleSchema,
  PropRequestSchema,
  SceneSpecDraftSchema,
  SupportedVisualControlSchema,
  UISchema,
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

export const ReasonerReviewSchema = z.object({
  summary: z.string().min(1),
  satisfied: z.boolean().default(false),
  confidence: scoreSchema.default(0.5),
  blocking_issues: z.array(z.string()).default([]),
  next_actions: z.array(z.string()).default([]),
});

export const VisualReviewHistoryEntrySchema = z.object({
  pass_index: z.number().int().positive(),
  seer_summary: z.string().min(1),
  seer_should_revise: z.boolean().default(false),
  seer_blocking_issues: z.array(z.string()).default([]),
  reasoner_summary: z.string().min(1).nullable().optional(),
  reasoner_satisfied: z.boolean().nullable().optional(),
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
  pass_index: z.number().int().positive().default(1),
  review_history: z.array(VisualReviewHistoryEntrySchema).default([]),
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
  pass_index: z.number().int().positive().default(1),
  review_history: z.array(VisualReviewHistoryEntrySchema).default([]),
  iterate_with_builder: z.boolean().default(false),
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

const DraftPatchSectionsSchema = z.object({
  modules: z.array(LayoutModuleSchema),
  connections: z.array(LayoutConnectionSchema),
  props: z.array(PropRequestSchema),
  atmosphere: AtmosphereSchema,
  ui: UISchema,
  constraints: ConstraintsSchema,
  visual_overrides: VisualOverridesSchema,
});

export const ApplyDraftPatchToolArgumentsSchema = DraftPatchSectionsSchema.partial().extend({
  draft: SceneSpecDraftSchema.optional(),
}).refine(
  (value) => Object.keys(value).filter((key) => key !== "draft").length > 0,
  {
    message: "apply_draft_patch requires at least one draft section to replace.",
  },
);

export const ApplyPropPlacementsToolArgumentsSchema = z.object({
  draft: SceneSpecDraftSchema.optional(),
  placements: z.array(PropRequestSchema).default([]),
  mode: z.enum(["append", "replace"]).default("append"),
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

const ListModulesToolCallSchema = z.object({
  tool_name: z.literal("list_modules"),
  arguments: ListModulesToolArgumentsSchema,
});

const GetModuleDetailsToolCallSchema = z.object({
  tool_name: z.literal("get_module_details"),
  arguments: GetModuleDetailsToolArgumentsSchema,
});

const ListPropsToolCallSchema = z.object({
  tool_name: z.literal("list_props"),
  arguments: ListPropsToolArgumentsSchema,
});

const GetPropDetailsToolCallSchema = z.object({
  tool_name: z.literal("get_prop_details"),
  arguments: GetPropDetailsToolArgumentsSchema,
});

const AutoLayoutSceneToolCallSchema = z.object({
  tool_name: z.literal("auto_layout_scene"),
  arguments: AutoLayoutSceneToolArgumentsSchema,
});

const SuggestPropPlacementsToolCallSchema = z.object({
  tool_name: z.literal("suggest_prop_placements"),
  arguments: SuggestPropPlacementsToolArgumentsSchema,
});

const ApplyDraftPatchToolCallSchema = z.object({
  tool_name: z.literal("apply_draft_patch"),
  arguments: ApplyDraftPatchToolArgumentsSchema,
});

const ApplyPropPlacementsToolCallSchema = z.object({
  tool_name: z.literal("apply_prop_placements"),
  arguments: ApplyPropPlacementsToolArgumentsSchema,
});

const InspectSceneToolCallSchema = z.object({
  tool_name: z.literal("inspect_scene"),
  arguments: InspectSceneToolArgumentsSchema,
});

const ValidateSceneToolCallSchema = z.object({
  tool_name: z.literal("validate_scene"),
  arguments: ValidateSceneToolArgumentsSchema,
});

const CompileSceneToolCallSchema = z.object({
  tool_name: z.literal("compile_scene"),
  arguments: CompileSceneToolArgumentsSchema,
});

const GetVisualControlsToolCallSchema = z.object({
  tool_name: z.literal("get_visual_controls"),
  arguments: GetVisualControlsToolArgumentsSchema,
});

const bridgeToolCallSchemas = [
  ListModulesToolCallSchema,
  GetModuleDetailsToolCallSchema,
  ListPropsToolCallSchema,
  GetPropDetailsToolCallSchema,
  AutoLayoutSceneToolCallSchema,
  SuggestPropPlacementsToolCallSchema,
  InspectSceneToolCallSchema,
  ValidateSceneToolCallSchema,
  CompileSceneToolCallSchema,
  GetVisualControlsToolCallSchema,
] as const;

export const BridgeToolCallSchema = z.discriminatedUnion("tool_name", bridgeToolCallSchemas);

export const PlannerToolCallSchema = z.discriminatedUnion("tool_name", [
  ...bridgeToolCallSchemas,
  ApplyDraftPatchToolCallSchema,
  ApplyPropPlacementsToolCallSchema,
]);

const ListModulesToolResultSchema = z.object({
  tool_name: z.literal("list_modules"),
  ok: z.literal(true),
  modules: z.array(ModuleCatalogSummarySchema),
});

const GetModuleDetailsToolResultSchema = z.object({
  tool_name: z.literal("get_module_details"),
  ok: z.literal(true),
  module: ModuleDetailsSchema,
});

const ListPropsToolResultSchema = z.object({
  tool_name: z.literal("list_props"),
  ok: z.literal(true),
  props: z.array(PropCatalogSummarySchema),
});

const GetPropDetailsToolResultSchema = z.object({
  tool_name: z.literal("get_prop_details"),
  ok: z.literal(true),
  prop: PropDetailsSchema,
});

const ValidateSceneToolResultSchema = z.object({
  tool_name: z.literal("validate_scene"),
  ok: z.boolean(),
  issues: z.array(ValidationIssueSchema),
  budget: BudgetReportSchema.optional(),
});

const CompileSceneToolResultSchema = z.object({
  tool_name: z.literal("compile_scene"),
  ok: z.boolean(),
  issues: z.array(ValidationIssueSchema),
  manifest: CompiledSceneManifestSchema.optional(),
});

const ApplyDraftPatchToolResultSchema = z.object({
  tool_name: z.literal("apply_draft_patch"),
  ok: z.boolean(),
  changed_fields: z.array(z.enum([
    "modules",
    "connections",
    "props",
    "atmosphere",
    "ui",
    "constraints",
    "visual_overrides",
  ])).default([]),
  draft: SceneSpecDraftSchema.optional(),
  error: z.string().min(1).optional(),
});

const ApplyPropPlacementsToolResultSchema = z.object({
  tool_name: z.literal("apply_prop_placements"),
  ok: z.boolean(),
  accepted: z.array(PropRequestSchema).default([]),
  rejected: z.array(z.record(z.string(), z.unknown())).default([]),
  prop_count: z.number().int().nonnegative().optional(),
  budget_used_props: z.number().int().nonnegative().optional(),
  draft: SceneSpecDraftSchema.optional(),
  error: z.string().min(1).optional(),
});

const bridgeToolResultSchemas = [
  ListModulesToolResultSchema,
  GetModuleDetailsToolResultSchema,
  ListPropsToolResultSchema,
  GetPropDetailsToolResultSchema,
  AutoLayoutSceneToolResultSchema,
  SuggestPropPlacementsToolResultSchema,
  InspectSceneToolResultSchema,
  GetVisualControlsToolResultSchema,
  ValidateSceneToolResultSchema,
  CompileSceneToolResultSchema,
] as const;

export const BridgeToolResultSchema = z.discriminatedUnion("tool_name", bridgeToolResultSchemas);

function wrapPlannerToolResult<
  TToolName extends string,
  TPayload extends z.ZodTypeAny,
>(
  toolName: TToolName,
  payload: TPayload,
) {
  return z.object({
    tool_name: z.literal(toolName),
    ok: z.boolean(),
    payload,
  });
}

export const PlannerToolResultSchema = z.discriminatedUnion("tool_name", [
  wrapPlannerToolResult("list_modules", ListModulesToolResultSchema),
  wrapPlannerToolResult("get_module_details", GetModuleDetailsToolResultSchema),
  wrapPlannerToolResult("list_props", ListPropsToolResultSchema),
  wrapPlannerToolResult("get_prop_details", GetPropDetailsToolResultSchema),
  wrapPlannerToolResult("auto_layout_scene", AutoLayoutSceneToolResultSchema),
  wrapPlannerToolResult(
    "suggest_prop_placements",
    SuggestPropPlacementsToolResultSchema,
  ),
  wrapPlannerToolResult("inspect_scene", InspectSceneToolResultSchema),
  wrapPlannerToolResult("validate_scene", ValidateSceneToolResultSchema),
  wrapPlannerToolResult("compile_scene", CompileSceneToolResultSchema),
  wrapPlannerToolResult("get_visual_controls", GetVisualControlsToolResultSchema),
  wrapPlannerToolResult("apply_draft_patch", ApplyDraftPatchToolResultSchema.omit({
    tool_name: true,
  })),
  wrapPlannerToolResult(
    "apply_prop_placements",
    ApplyPropPlacementsToolResultSchema.omit({
      tool_name: true,
    }),
  ),
]);

export const DirectorTurnSchema = z.object({
  intent: PromptIntentSchema,
  draft: SceneSpecDraftSchema,
  tool_calls: z.array(PlannerToolCallSchema).default([]),
  notes: z.string().min(1).optional(),
});

export const PlanningRequestSchema = z.object({
  prompt: z.string().min(1),
  world_family_hint: z.string().min(1).optional(),
  budget_cap: z.number().int().positive().optional(),
  provider: PlanningProviderSchema.default("stub"),
});

export const PlannerTraceSchema = z.object({
  request_id: z.string().min(1),
  director_model: z.string().min(1).nullable().optional(),
  refiner_model: z.string().min(1).nullable().optional(),
  seer_model: z.string().min(1).nullable().optional(),
  preflight_actions: z.array(z.string()).default([]),
  iteration_count: z.number().int().nonnegative().default(0),
  termination_reason: z.string().min(1).default("model_stopped"),
  stage_latencies_ms: z.record(z.string(), z.number().finite()).default({}),
  k2_thinking: z.string().min(1).nullable().optional(),
  seer_views_captured: z.number().int().nonnegative().default(0),
  visual_revision_applied: z.boolean().default(false),
});

export const PlanningResponseSchema = z.object({
  provider: PlanningProviderSchema,
  director_turn: DirectorTurnSchema,
  tool_results: z.array(PlannerToolResultSchema).default([]),
  validation_issues: z.array(ValidationIssueSchema).default([]),
  planner_trace: PlannerTraceSchema.nullable().optional(),
  critique: CritiqueReportSchema.optional(),
  reasoner_review: ReasonerReviewSchema.nullable().optional(),
  feedback_critique: z.string().min(1).nullable().optional(),
  compiled_manifest: CompiledSceneManifestSchema.optional(),
});

export type PlanningComplexity = z.infer<typeof PlanningComplexitySchema>;
export type PlanningProvider = z.infer<typeof PlanningProviderSchema>;
export type PromptIntent = z.infer<typeof PromptIntentSchema>;
export type SceneQualityRubric = z.infer<typeof SceneQualityRubricSchema>;
export type CritiqueReport = z.infer<typeof CritiqueReportSchema>;
export type VisualViewCapture = z.infer<typeof VisualViewCaptureSchema>;
export type VisualNodeSummary = z.infer<typeof VisualNodeSummarySchema>;
export type VisualViewFinding = z.infer<typeof VisualViewFindingSchema>;
export type ReasonerReview = z.infer<typeof ReasonerReviewSchema>;
export type VisualReviewHistoryEntry = z.infer<typeof VisualReviewHistoryEntrySchema>;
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
export type ApplyDraftPatchToolArguments = z.infer<typeof ApplyDraftPatchToolArgumentsSchema>;
export type ApplyPropPlacementsToolArguments = z.infer<
  typeof ApplyPropPlacementsToolArgumentsSchema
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
export type BridgeToolCall = z.infer<typeof BridgeToolCallSchema>;
export type BridgeToolResult = z.infer<typeof BridgeToolResultSchema>;
export type PlannerToolCall = z.infer<typeof PlannerToolCallSchema>;
export type PlannerToolResult = z.infer<typeof PlannerToolResultSchema>;
export type ScenePlanningToolCall = PlannerToolCall;
export type ScenePlanningToolResult = PlannerToolResult;
export type GetVisualControlsToolArguments = z.infer<typeof GetVisualControlsToolArgumentsSchema>;
export type DirectorTurn = z.infer<typeof DirectorTurnSchema>;
export type PlanningRequest = z.infer<typeof PlanningRequestSchema>;
export type PlannerTrace = z.infer<typeof PlannerTraceSchema>;
export type PlanningResponse = z.infer<typeof PlanningResponseSchema>;

export const ScenePlanningToolCallSchema = PlannerToolCallSchema;
export const ScenePlanningToolResultSchema = PlannerToolResultSchema;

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
