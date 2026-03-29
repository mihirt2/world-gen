import { z } from "zod";

const finiteNumber = z.number().finite();
const PrimitiveValueSchema = z.union([z.string(), finiteNumber, z.boolean()]);
const VisualParamValueSchema = PrimitiveValueSchema;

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

export const VisualNodeStyleSchema = z.object({
  base_color: z.string().min(1).optional(),
  accent_color: z.string().min(1).optional(),
  emissive_color: z.string().min(1).optional(),
  emissive_intensity: finiteNumber.nonnegative().optional(),
});

export const ModuleVisualOverrideSchema = z.object({
  node_id: z.string().min(1),
  size: Vector3Schema.optional(),
  rotation: Vector3Schema.optional(),
  surface_id: z.string().min(1).optional(),
  scatter_layers: z.array(z.object({
    kind: z.string().min(1),
    density: z.number().int().nonnegative(),
    zone: z.string().min(1),
    seed_offset: z.number().int().optional(),
  })).optional(),
  style: VisualNodeStyleSchema.optional(),
  params: z.record(z.string(), VisualParamValueSchema).default({}),
});

export const PropVisualOverrideSchema = z.object({
  node_id: z.string().min(1),
  world_position: Vector3Schema.optional(),
  anchor_offset: Vector3Schema.optional(),
  rotation: Vector3Schema.optional(),
  scale: Vector3Schema.optional(),
  style: VisualNodeStyleSchema.optional(),
  params: z.record(z.string(), VisualParamValueSchema).default({}),
});

export const LightVisualOverrideSchema = z.object({
  node_id: z.string().min(1),
  position: Vector3Schema.optional(),
  color: z.string().min(1).optional(),
  intensity: finiteNumber.nonnegative().optional(),
  distance: finiteNumber.positive().optional(),
});

export const AtmosphereOverrideSchema = z.object({
  skybox: z.string().min(1).optional(),
  lighting: z.string().min(1).optional(),
  fog_density: finiteNumber.min(0).max(1).optional(),
  ambient_audio: z.string().min(1).optional(),
});

export const VisualOverridesSchema = z.object({
  module_overrides: z.array(ModuleVisualOverrideSchema).default([]),
  prop_overrides: z.array(PropVisualOverrideSchema).default([]),
  light_overrides: z.array(LightVisualOverrideSchema).default([]),
  atmosphere_override: AtmosphereOverrideSchema.nullable().optional().default(null),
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
  visual_overrides: VisualOverridesSchema.default({
    module_overrides: [],
    prop_overrides: [],
    light_overrides: [],
    atmosphere_override: null,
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
const ConnectorTypeValues = ["path"] as const;
const AnchorKindValues = [
  "prop",
  "character_spawn",
  "interaction",
  "focal",
  "look_target",
] as const;
const WorldThemeIdValues = ["forest", "castle", "neon", "academy"] as const;
const ModuleTemplateIdValues = [
  "path_segment",
  "clearing",
  "vista_platform",
  "courtyard",
  "corridor",
  "tower",
  "library",
  "plaza",
  "alley",
  "rooftop",
  "garden",
  "market",
  "subway",
  "ruins",
  "hollow",
  "vault_room",
  "lounge",
  "observatory",
  "stairs",
  "archway",
  "bridge",
  "platform_round",
  "room",
  "chamber",
] as const;
const PropTemplateIdValues = [
  "lantern",
  "torch",
  "stool",
  "statue",
  "sign",
  "holoboard",
  "obelisk",
  "mushroom",
  "tome",
  "crystal",
  "fountain",
  "vendor_stall",
  "crystal_orb",
  "barrel",
  "bench",
  "crate",
  "chest",
  "pillar",
  "brazier",
  "rack",
  "campfire",
  "pedestal",
  "antenna",
  "vent",
  "basket",
  "root_cluster",
  "vine",
  "booth",
  "bar_counter",
  "kiosk",
  "shelf",
  "tree",
  "rock_cluster",
  "bush",
  "banner",
  "table_round",
  "table_long",
  "chair",
  "couch",
  "bed",
  "wardrobe",
  "window_frame",
  "door_frame",
  "rug",
  "cauldron",
  "potion_bottle",
  "desk",
  "fireplace",
  "streetlamp",
  "telescope",
  "globe",
  "portal_frame",
  "dumpster",
  "vending_machine",
] as const;
const SurfaceMaterialIdValues = [
  "forest_ground",
  "dirt_path",
  "castle_stone",
  "academy_stone",
  "neon_asphalt",
  "garden_ground",
  "ruins_stone",
  "library_floor",
  "subway_platform",
] as const;
const ScatterKindValues = [
  "trees",
  "rocks",
  "mushrooms",
  "crates",
  "bookshelves",
  "neon_panels",
  "herbs",
  "benches",
] as const;
const ScatterZoneValues = ["center", "edge", "corners", "perimeter"] as const;
const RenderOpeningSideValues = ["north", "south", "east", "west"] as const;
const RuntimeSocketRoleValues = [
  "prop_attach",
  "npc_spawn",
  "interaction_focus",
  "look_at",
  "patrol",
] as const;
const WalkableSurfaceKindValues = [
  "path",
  "platform",
  "interior",
  "garden",
  "plaza",
] as const;
const TraceTerminationReasonValues = [
  "compiled",
  "planner_timeout",
  "tool_error",
  "model_stopped",
  "invalid_tool_call",
  "validation_unresolved",
] as const;
const VisualControlValueTypeValues = ["number", "vector3", "color", "boolean", "string"] as const;
const VisualControlTargetKindValues = ["module", "prop", "light", "atmosphere"] as const;

export const ConnectorTypeSchema = z.enum(ConnectorTypeValues);
export const AnchorKindSchema = z.enum(AnchorKindValues);
export const WorldThemeIdSchema = z.enum(WorldThemeIdValues);
export const ModuleTemplateIdSchema = z.enum(ModuleTemplateIdValues);
export const PropTemplateIdSchema = z.enum(PropTemplateIdValues);
export const SurfaceMaterialIdSchema = z.enum(SurfaceMaterialIdValues);
export const ScatterKindSchema = z.enum(ScatterKindValues);
export const ScatterZoneSchema = z.enum(ScatterZoneValues);
export const RenderOpeningSideSchema = z.enum(RenderOpeningSideValues);
export const RuntimeSocketRoleSchema = z.enum(RuntimeSocketRoleValues);
export const WalkableSurfaceKindSchema = z.enum(WalkableSurfaceKindValues);
export const TraceTerminationReasonSchema = z.enum(TraceTerminationReasonValues);
export const VisualControlValueTypeSchema = z.enum(VisualControlValueTypeValues);
export const VisualControlTargetKindSchema = z.enum(VisualControlTargetKindValues);

export const SupportedVisualControlSchema = z.object({
  key: z.string().min(1),
  label: z.string().min(1),
  description: z.string().min(1),
  target_kind: VisualControlTargetKindSchema,
  value_type: VisualControlValueTypeSchema,
  min: finiteNumber.optional(),
  max: finiteNumber.optional(),
  step: finiteNumber.positive().optional(),
  options: z.array(z.string().min(1)).optional(),
});

export const RenderScatterLayerSchema = z.object({
  kind: ScatterKindSchema,
  density: z.number().int().nonnegative(),
  zone: ScatterZoneSchema,
  seed_offset: z.number().int().optional(),
});

export const RenderPlanThemeSchema = z.object({
  world_family: z.string().min(1),
  palette_id: WorldThemeIdSchema,
  lighting_preset_id: z.string().min(1),
  environment_preset_id: z.string().min(1),
  ground_preset_id: SurfaceMaterialIdSchema,
});

export const RenderModuleNodeSchema = z.object({
  node_id: z.string().min(1),
  kind: z.literal("module_recipe"),
  source_module_instance_id: z.string().min(1),
  source_module_id: z.string().min(1),
  template_id: ModuleTemplateIdSchema,
  theme_variant: WorldThemeIdSchema,
  surface_id: SurfaceMaterialIdSchema,
  transform: TransformSchema,
  size: Vector3Schema,
  opening_sides: z.array(RenderOpeningSideSchema),
  params: z.record(z.string(), PrimitiveValueSchema),
  scatter_layers: z.array(RenderScatterLayerSchema).default([]),
  style: VisualNodeStyleSchema.optional(),
});

export const RenderPropNodeSchema = z.object({
  node_id: z.string().min(1),
  kind: z.literal("prop_recipe"),
  source_prop_id: z.string().min(1),
  source_anchor_ref: z.string().min(1),
  template_id: PropTemplateIdSchema,
  theme_variant: WorldThemeIdSchema,
  world_position: Vector3Schema,
  anchor_offset: Vector3Schema.optional(),
  rotation: Vector3Schema.optional(),
  scale: Vector3Schema.optional(),
  params: z.record(z.string(), PrimitiveValueSchema),
  style: VisualNodeStyleSchema.optional(),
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
  role: RuntimeSocketRoleSchema,
  module_instance_id: z.string().min(1),
  world_position: Vector3Schema,
  tags: z.array(z.string()),
  source_anchor_id: z.string().min(1).optional(),
});

export const WalkableFootprintSchema = z.object({
  module_instance_id: z.string().min(1),
  surface_kind: WalkableSurfaceKindSchema,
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
  seer_model: z.string().min(1).optional(),
  iteration_count: z.number().int().nonnegative().default(0),
  termination_reason: TraceTerminationReasonSchema.default("compiled"),
  stage_latencies_ms: z.record(z.string(), finiteNumber).default({}),
  seer_views_captured: z.number().int().nonnegative().default(0),
  visual_revision_applied: z.boolean().default(false),
});

export const ResolvedConnectorSchema = z.object({
  id: z.string().min(1),
  type: ConnectorTypeSchema,
  world_position: Vector3Schema,
});

export const ResolvedAnchorSchema = z.object({
  id: z.string().min(1),
  kind: AnchorKindSchema,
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
  anchor_offset: Vector3Schema.optional(),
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
export type VisualNodeStyle = z.infer<typeof VisualNodeStyleSchema>;
export type ModuleVisualOverride = z.infer<typeof ModuleVisualOverrideSchema>;
export type PropVisualOverride = z.infer<typeof PropVisualOverrideSchema>;
export type LightVisualOverride = z.infer<typeof LightVisualOverrideSchema>;
export type AtmosphereOverride = z.infer<typeof AtmosphereOverrideSchema>;
export type VisualOverrides = z.infer<typeof VisualOverridesSchema>;
export type ConnectorType = z.infer<typeof ConnectorTypeSchema>;
export type AnchorKind = z.infer<typeof AnchorKindSchema>;
export type WorldThemeId = z.infer<typeof WorldThemeIdSchema>;
export type ModuleTemplateId = z.infer<typeof ModuleTemplateIdSchema>;
export type PropTemplateId = z.infer<typeof PropTemplateIdSchema>;
export type SurfaceMaterialId = z.infer<typeof SurfaceMaterialIdSchema>;
export type ScatterKind = z.infer<typeof ScatterKindSchema>;
export type ScatterZone = z.infer<typeof ScatterZoneSchema>;
export type RenderOpeningSide = z.infer<typeof RenderOpeningSideSchema>;
export type RuntimeSocketRole = z.infer<typeof RuntimeSocketRoleSchema>;
export type WalkableSurfaceKind = z.infer<typeof WalkableSurfaceKindSchema>;
export type TraceTerminationReason = z.infer<typeof TraceTerminationReasonSchema>;
export type VisualControlValueType = z.infer<typeof VisualControlValueTypeSchema>;
export type VisualControlTargetKind = z.infer<typeof VisualControlTargetKindSchema>;
export type SupportedVisualControl = z.infer<typeof SupportedVisualControlSchema>;
export type RenderScatterLayer = z.infer<typeof RenderScatterLayerSchema>;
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
