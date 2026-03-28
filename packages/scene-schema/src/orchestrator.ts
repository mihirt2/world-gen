import { z } from "zod";

import {
  BudgetReportSchema,
  CompiledSceneManifestSchema,
  SceneSpecDraftSchema,
  ValidationIssueSchema,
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

export const ScenePlanningToolCallSchema = z.discriminatedUnion("tool_name", [
  z.object({
    tool_name: z.literal("list_modules"),
    arguments: ListModulesToolArgumentsSchema,
  }),
  z.object({
    tool_name: z.literal("list_props"),
    arguments: ListPropsToolArgumentsSchema,
  }),
  z.object({
    tool_name: z.literal("validate_scene"),
    arguments: ValidateSceneToolArgumentsSchema,
  }),
  z.object({
    tool_name: z.literal("compile_scene"),
    arguments: CompileSceneToolArgumentsSchema,
  }),
]);

export const ScenePlanningToolResultSchema = z.discriminatedUnion("tool_name", [
  z.object({
    tool_name: z.literal("list_modules"),
    ok: z.literal(true),
    modules: z.array(ModuleCatalogSummarySchema),
  }),
  z.object({
    tool_name: z.literal("list_props"),
    ok: z.literal(true),
    props: z.array(PropCatalogSummarySchema),
  }),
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
export type ModuleCatalogSummary = z.infer<typeof ModuleCatalogSummarySchema>;
export type PropCatalogSummary = z.infer<typeof PropCatalogSummarySchema>;
export type ListModulesToolArguments = z.infer<typeof ListModulesToolArgumentsSchema>;
export type ListPropsToolArguments = z.infer<typeof ListPropsToolArgumentsSchema>;
export type ValidateSceneToolArguments = z.infer<typeof ValidateSceneToolArgumentsSchema>;
export type CompileSceneToolArguments = z.infer<typeof CompileSceneToolArgumentsSchema>;
export type ScenePlanningToolCall = z.infer<typeof ScenePlanningToolCallSchema>;
export type ScenePlanningToolResult = z.infer<typeof ScenePlanningToolResultSchema>;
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
