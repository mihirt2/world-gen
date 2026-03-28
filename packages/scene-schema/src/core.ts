import { z } from "zod";

const finiteNumber = z.number().finite();

export const Vector3Schema = z.tuple([finiteNumber, finiteNumber, finiteNumber]);

export const TransformSchema = z.object({
  position: Vector3Schema,
  rotation: Vector3Schema.default([0, 0, 0]),
  scale: Vector3Schema.default([1, 1, 1]),
});

export const LayoutModuleSchema = z.object({
  module_id: z.string().min(1),
  instance_id: z.string().min(1),
  transform: TransformSchema,
});

export const LayoutConnectionSchema = z.object({
  from: z.string().min(3),
  to: z.string().min(3),
});

export const AtmosphereSchema = z.object({
  skybox: z.string().min(1),
  lighting: z.string().min(1),
  fog_density: finiteNumber.min(0).max(1),
  ambient_audio: z.string().min(1),
});

export const PropRequestSchema = z.object({
  prop_id: z.string().min(1),
  anchor_ref: z.string().min(3),
});

export const UISchema = z.object({
  subtitle_mode: z.enum(["bottom_center", "bottom_left", "hidden"]).default("bottom_center"),
  talk_prompt: z.boolean().default(true),
  world_journal: z.boolean().default(true),
  debug_panel: z.boolean().default(true),
});

export const ConstraintsSchema = z.object({
  max_props: z.number().int().positive().default(8),
  max_budget_points: z.number().int().positive().default(30),
  interaction_radius: finiteNumber.positive().default(3),
});

export const SceneSpecDraftSchema = z.object({
  scene_id: z.string().min(1),
  dsl_version: z.literal("0.1"),
  world_family: z.string().min(1),
  layout: z.object({
    modules: z.array(LayoutModuleSchema).min(1),
    connections: z.array(LayoutConnectionSchema).default([]),
  }),
  atmosphere: AtmosphereSchema,
  props: z.array(PropRequestSchema).default([]),
  ui: UISchema.default({
    subtitle_mode: "bottom_center",
    talk_prompt: true,
    world_journal: true,
    debug_panel: true,
  }),
  constraints: ConstraintsSchema.default({
    max_props: 8,
    max_budget_points: 30,
    interaction_radius: 3,
  }),
});

export const ValidationIssueSchema = z.object({
  code: z.string().min(1),
  message: z.string().min(1),
  severity: z.enum(["error", "warning"]).default("error"),
  path: z.array(z.string()).default([]),
  suggestion: z.string().optional(),
});

export const BudgetReportSchema = z.object({
  module_points: z.number().int().nonnegative(),
  prop_points: z.number().int().nonnegative(),
  total_points: z.number().int().nonnegative(),
  max_budget_points: z.number().int().positive(),
});

const PrimitiveValueSchema = z.union([z.string(), finiteNumber, z.boolean()]);

export const RenderPlanThemeSchema = z.object({
  world_family: z.string().min(1),
  palette_id: z.string().min(1),
  lighting_preset_id: z.string().min(1),
  environment_preset_id: z.string().min(1),
  ground_preset_id: z.string().min(1),
});

export const RenderModuleNodeSchema = z.object({
  node_id: z.string().min(1),
  kind: z.literal("module_recipe"),
  source_module_instance_id: z.string().min(1),
  source_module_id: z.string().min(1),
  template_id: z.string().min(1),
  theme_variant: z.string().min(1),
  surface_id: z.string().min(1),
  transform: TransformSchema,
  size: Vector3Schema,
  opening_sides: z.array(z.enum(["north", "south", "east", "west"])),
  params: z.record(z.string(), PrimitiveValueSchema),
});

export const RenderPropNodeSchema = z.object({
  node_id: z.string().min(1),
  kind: z.literal("prop_recipe"),
  source_prop_id: z.string().min(1),
  source_anchor_ref: z.string().min(1),
  template_id: z.string().min(1),
  theme_variant: z.string().min(1),
  world_position: Vector3Schema,
  anchor_offset: Vector3Schema.optional(),
  params: z.record(z.string(), PrimitiveValueSchema),
});

export const RenderLightNodeSchema = z.object({
  node_id: z.string().min(1),
  kind: z.literal("light"),
  light_type: z.enum(["ambient", "directional", "point"]),
  position: Vector3Schema.optional(),
  color: z.string().min(1),
  intensity: finiteNumber.nonnegative(),
  distance: finiteNumber.positive().optional(),
});

export const RenderNodeSchema = z.discriminatedUnion("kind", [
  RenderModuleNodeSchema,
  RenderPropNodeSchema,
  RenderLightNodeSchema,
]);

export const RenderPlanSchema = z.object({
  version: z.literal("0.1"),
  theme: RenderPlanThemeSchema,
  nodes: z.array(RenderNodeSchema),
});

export const RuntimeSocketSchema = z.object({
  socket_id: z.string().min(1),
  role: z.enum([
    "prop_attach",
    "npc_spawn",
    "interaction_focus",
    "look_at",
    "patrol",
  ]),
  module_instance_id: z.string().min(1),
  world_position: Vector3Schema,
  tags: z.array(z.string()),
  source_anchor_id: z.string().min(1).optional(),
});

export const WalkableFootprintSchema = z.object({
  module_instance_id: z.string().min(1),
  surface_kind: z.string().min(1),
  transform: TransformSchema,
  size: Vector3Schema,
});

export const RuntimeSurfacesSchema = z.object({
  walkable_footprints: z.array(WalkableFootprintSchema),
  sockets: z.array(RuntimeSocketSchema),
});

export const SceneTraceSchema = z.object({
  request_id: z.string().min(1).default("local-compile"),
  snapshot_id: z.string().min(1).default("registry-live"),
  director_model: z.string().min(1).optional(),
  refiner_model: z.string().min(1).optional(),
  iteration_count: z.number().int().nonnegative().default(0),
  termination_reason: z.string().min(1).default("compiled"),
  stage_latencies_ms: z.record(z.string(), finiteNumber).default({}),
});

export const ResolvedConnectorSchema = z.object({
  id: z.string().min(1),
  type: z.string().min(1),
  world_position: Vector3Schema,
});

export const ResolvedAnchorSchema = z.object({
  id: z.string().min(1),
  kind: z.string().min(1),
  tags: z.array(z.string()),
  world_position: Vector3Schema,
});

export const ResolvedModuleSchema = z.object({
  instance_id: z.string().min(1),
  module_id: z.string().min(1),
  tags: z.array(z.string()),
  color: z.string().min(1),
  transform: TransformSchema,
  size: Vector3Schema,
  connectors: z.array(ResolvedConnectorSchema),
  anchors: z.array(ResolvedAnchorSchema),
});

export const ResolvedConnectionSchema = z.object({
  from: z.object({
    module_instance_id: z.string().min(1),
    connector_id: z.string().min(1),
    world_position: Vector3Schema,
  }),
  to: z.object({
    module_instance_id: z.string().min(1),
    connector_id: z.string().min(1),
    world_position: Vector3Schema,
  }),
});

export const ResolvedPropSchema = z.object({
  prop_id: z.string().min(1),
  anchor_ref: z.string().min(1),
  attached_module_instance_id: z.string().min(1),
  world_position: Vector3Schema,
  size: Vector3Schema,
  color: z.string().min(1),
});

export const CompiledSceneManifestSchema = z.object({
  scene_id: z.string().min(1),
  dsl_version: z.literal("0.1"),
  world_family: z.string().min(1),
  modules: z.array(ResolvedModuleSchema),
  connections: z.array(ResolvedConnectionSchema),
  props: z.array(ResolvedPropSchema),
  atmosphere: AtmosphereSchema,
  ui: UISchema,
  constraints: ConstraintsSchema,
  budget: BudgetReportSchema,
  render_plan: RenderPlanSchema,
  runtime_surfaces: RuntimeSurfacesSchema,
  trace: SceneTraceSchema,
});

export type Vector3 = z.infer<typeof Vector3Schema>;
export type Transform = z.infer<typeof TransformSchema>;
export type LayoutModule = z.infer<typeof LayoutModuleSchema>;
export type LayoutConnection = z.infer<typeof LayoutConnectionSchema>;
export type Atmosphere = z.infer<typeof AtmosphereSchema>;
export type PropRequest = z.infer<typeof PropRequestSchema>;
export type SceneUI = z.infer<typeof UISchema>;
export type SceneConstraints = z.infer<typeof ConstraintsSchema>;
export type SceneSpecDraft = z.infer<typeof SceneSpecDraftSchema>;
export type ValidationIssue = z.infer<typeof ValidationIssueSchema>;
export type BudgetReport = z.infer<typeof BudgetReportSchema>;
export type RenderPlanTheme = z.infer<typeof RenderPlanThemeSchema>;
export type RenderModuleNode = z.infer<typeof RenderModuleNodeSchema>;
export type RenderPropNode = z.infer<typeof RenderPropNodeSchema>;
export type RenderLightNode = z.infer<typeof RenderLightNodeSchema>;
export type RenderNode = z.infer<typeof RenderNodeSchema>;
export type RenderPlan = z.infer<typeof RenderPlanSchema>;
export type RuntimeSocket = z.infer<typeof RuntimeSocketSchema>;
export type WalkableFootprint = z.infer<typeof WalkableFootprintSchema>;
export type RuntimeSurfaces = z.infer<typeof RuntimeSurfacesSchema>;
export type SceneTrace = z.infer<typeof SceneTraceSchema>;
export type ResolvedConnector = z.infer<typeof ResolvedConnectorSchema>;
export type ResolvedAnchor = z.infer<typeof ResolvedAnchorSchema>;
export type ResolvedModule = z.infer<typeof ResolvedModuleSchema>;
export type ResolvedConnection = z.infer<typeof ResolvedConnectionSchema>;
export type ResolvedProp = z.infer<typeof ResolvedPropSchema>;
export type CompiledSceneManifest = z.infer<typeof CompiledSceneManifestSchema>;

export function parseSceneSpecDraft(input: unknown): SceneSpecDraft {
  return SceneSpecDraftSchema.parse(input);
}

export function parseCompiledSceneManifest(input: unknown): CompiledSceneManifest {
  return CompiledSceneManifestSchema.parse(input);
}
