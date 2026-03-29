import type { SupportedVisualControl, Vector3 } from "@world-gen/scene-schema";

export const CONNECTOR_TYPES = ["path"] as const;
export type ConnectorType = (typeof CONNECTOR_TYPES)[number];

export const ANCHOR_KINDS = [
  "prop",
  "character_spawn",
  "interaction",
  "focal",
  "look_target",
] as const;
export type AnchorKind = (typeof ANCHOR_KINDS)[number];

export const WORLD_THEME_IDS = ["forest", "castle", "neon", "academy"] as const;
export type WorldThemeId = (typeof WORLD_THEME_IDS)[number];

export const MODULE_TEMPLATE_IDS = [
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
export type ModuleTemplateId = (typeof MODULE_TEMPLATE_IDS)[number];

export const PROP_TEMPLATE_IDS = [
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
export type PropTemplateId = (typeof PROP_TEMPLATE_IDS)[number];

export const SURFACE_MATERIAL_IDS = [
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
export type SurfaceMaterialId = (typeof SURFACE_MATERIAL_IDS)[number];

export const SCATTER_KINDS = [
  "trees",
  "rocks",
  "mushrooms",
  "crates",
  "bookshelves",
  "neon_panels",
  "herbs",
  "benches",
] as const;
export type ScatterKind = (typeof SCATTER_KINDS)[number];

export const SCATTER_ZONES = ["center", "edge", "corners", "perimeter"] as const;
export type ScatterZone = (typeof SCATTER_ZONES)[number];

export const RUNTIME_SOCKET_ROLES = [
  "prop_attach",
  "npc_spawn",
  "interaction_focus",
  "look_at",
  "patrol",
] as const;
export type RuntimeSocketRole = (typeof RUNTIME_SOCKET_ROLES)[number];

export const WALKABLE_SURFACE_KINDS = [
  "path",
  "platform",
  "interior",
  "garden",
  "plaza",
] as const;
export type WalkableSurfaceKind = (typeof WALKABLE_SURFACE_KINDS)[number];

export interface ScatterLayerSpec {
  kind: ScatterKind;
  density: number;
  zone: ScatterZone;
  seed_offset?: number;
}

export interface VisualControlSpec extends SupportedVisualControl {}

export interface EmbeddedLightSpec {
  kind: "torch" | "lantern" | "neon" | "magic";
  anchor_ids?: string[];
  local_positions?: Vector3[];
  intensity?: number;
}

export interface ModuleRenderRecipe {
  template_id: ModuleTemplateId;
  theme_variant: WorldThemeId;
  surface_id: SurfaceMaterialId;
  atmosphere_preset_id: string;
  params: Record<string, string | number | boolean>;
  scatter_layers?: ScatterLayerSpec[];
  embedded_lights?: EmbeddedLightSpec[];
  supported_visual_controls?: VisualControlSpec[];
}

export interface PropRenderRecipe {
  template_id: PropTemplateId;
  theme_variant: WorldThemeId;
  params: Record<string, string | number | boolean>;
  emissive?: boolean;
  animated?: boolean;
  anchor_offset?: Vector3;
  supported_visual_controls?: VisualControlSpec[];
}

export interface RuntimeSocketDefinition {
  id: string;
  role: RuntimeSocketRole;
  local_position: Vector3;
  tags: string[];
  source_anchor_id?: string;
}

export interface ModuleRuntimeProfile {
  walkable_surface_kind: WalkableSurfaceKind;
  socket_defs: RuntimeSocketDefinition[];
}

export interface PropRuntimeProfile {
  interaction_tags: string[];
}

export interface ModuleConnectorDefinition {
  id: string;
  type: ConnectorType;
  local_position: Vector3;
}

export interface ModuleAnchorDefinition {
  id: string;
  kind: AnchorKind;
  local_position: Vector3;
  tags: string[];
}

export interface ModuleCatalogEntry {
  module_id: string;
  world_family: string;
  size: Vector3;
  color: string;
  tags: string[];
  budget_points: number;
  connectors: ModuleConnectorDefinition[];
  anchors: ModuleAnchorDefinition[];
  render_recipe: ModuleRenderRecipe;
  runtime_profile: ModuleRuntimeProfile;
}

export interface PropCatalogEntry {
  prop_id: string;
  valid_anchor_kinds: AnchorKind[];
  required_tags: string[];
  size: Vector3;
  color: string;
  budget_points: number;
  render_recipe: PropRenderRecipe;
  runtime_profile: PropRuntimeProfile;
}

export interface SceneRegistry {
  modules: ModuleCatalogEntry[];
  props: PropCatalogEntry[];
  modulesById: Map<string, ModuleCatalogEntry>;
  propsById: Map<string, PropCatalogEntry>;
}

const baseModuleCatalog: Array<
  Omit<ModuleCatalogEntry, "render_recipe" | "runtime_profile">
> = [
  {
    module_id: "forest_path_A",
    world_family: "magical_forest",
    size: [12, 4, 12],
    color: "#345f4a",
    tags: ["forest", "path", "night_friendly"],
    budget_points: 5,
    connectors: [
      { id: "entry_south", type: "path", local_position: [0, 0, 6] },
      { id: "exit_north", type: "path", local_position: [0, 0, -6] },
    ],
    anchors: [
      {
        id: "anchor_lantern_02",
        kind: "prop",
        local_position: [4, 2, -1],
        tags: ["hanging", "path_edge"],
      },
      {
        id: "anchor_crate_01",
        kind: "prop",
        local_position: [-3, 0, 2],
        tags: ["ground", "path_edge"],
      },
    ],
  },
  {
    module_id: "forest_clearing_B",
    world_family: "magical_forest",
    size: [18, 4, 18],
    color: "#4e7c61",
    tags: ["forest", "conversation", "open_space"],
    budget_points: 7,
    connectors: [
      { id: "entry_south", type: "path", local_position: [0, 0, 9] },
      { id: "exit_north", type: "path", local_position: [0, 0, -9] },
      { id: "entry_west", type: "path", local_position: [-9, 0, 0] },
    ],
    anchors: [
      {
        id: "anchor_lantern_01",
        kind: "prop",
        local_position: [-4, 2, -2],
        tags: ["hanging", "visible"],
      },
      {
        id: "anchor_stool_01",
        kind: "prop",
        local_position: [2, 0, 1],
        tags: ["ground", "conversation"],
      },
      {
        id: "anchor_focus_01",
        kind: "prop",
        local_position: [0, 0, -1],
        tags: ["ground", "focal"],
      },
    ],
  },
  {
    module_id: "forest_overlook_C",
    world_family: "magical_forest",
    size: [14, 5, 14],
    color: "#5a8f75",
    tags: ["forest", "vista", "elevated"],
    budget_points: 6,
    connectors: [
      { id: "entry_south", type: "path", local_position: [0, 0, 7] },
      { id: "exit_east", type: "path", local_position: [7, 0, 0] },
    ],
    anchors: [
      {
        id: "anchor_signal_01",
        kind: "prop",
        local_position: [-2, 2, 0],
        tags: ["hanging", "focal"],
      },
      {
        id: "anchor_bench_01",
        kind: "prop",
        local_position: [2, 0, -2],
        tags: ["ground", "vista"],
      },
    ],
  },
  {
    module_id: "forest_grove_D",
    world_family: "magical_forest",
    size: [16, 4, 16],
    color: "#3d6b4f",
    tags: ["forest", "dense", "magical", "night_friendly"],
    budget_points: 7,
    connectors: [
      { id: "entry_south", type: "path", local_position: [0, 0, 8] },
      { id: "exit_north", type: "path", local_position: [0, 0, -8] },
      { id: "exit_west", type: "path", local_position: [-8, 0, 0] },
    ],
    anchors: [
      {
        id: "anchor_mushroom_01",
        kind: "prop",
        local_position: [3, 0, -1],
        tags: ["ground", "focal", "magical"],
      },
      {
        id: "anchor_lantern_03",
        kind: "prop",
        local_position: [-4, 2, 2],
        tags: ["hanging", "path_edge"],
      },
    ],
  },
  {
    module_id: "forest_ruins_E",
    world_family: "magical_forest",
    size: [14, 5, 14],
    color: "#4a6955",
    tags: ["forest", "ruins", "ancient", "magical"],
    budget_points: 8,
    connectors: [
      { id: "entry_south", type: "path", local_position: [0, 0, 7] },
      { id: "exit_east", type: "path", local_position: [7, 0, 0] },
    ],
    anchors: [
      {
        id: "anchor_obelisk_01",
        kind: "prop",
        local_position: [0, 0, -2],
        tags: ["ground", "focal", "stone"],
      },
      {
        id: "anchor_torch_04",
        kind: "prop",
        local_position: [5, 3, 1],
        tags: ["hanging", "wall", "lit"],
      },
    ],
  },
  // enchanted_castle world family
  {
    module_id: "castle_courtyard_A",
    world_family: "enchanted_castle",
    size: [20, 5, 20],
    color: "#8b7355",
    tags: ["castle", "outdoor", "courtyard", "stone", "medieval", "conversation", "open_space"],
    budget_points: 7,
    connectors: [
      { id: "entry_south", type: "path", local_position: [0, 0, 10] },
      { id: "exit_north", type: "path", local_position: [0, 0, -10] },
      { id: "exit_east", type: "path", local_position: [10, 0, 0] },
    ],
    anchors: [
      {
        id: "anchor_torch_01",
        kind: "prop",
        local_position: [5, 3, 0],
        tags: ["hanging", "wall", "lit"],
      },
      {
        id: "anchor_statue_01",
        kind: "prop",
        local_position: [-4, 0, -3],
        tags: ["ground", "focal", "stone"],
      },
      {
        id: "anchor_bench_01",
        kind: "prop",
        local_position: [2, 0, 4],
        tags: ["ground", "conversation"],
      },
    ],
  },
  {
    module_id: "castle_hallway_B",
    world_family: "enchanted_castle",
    size: [8, 6, 20],
    color: "#7a6b5a",
    tags: ["castle", "indoor", "hallway", "stone", "medieval", "corridor"],
    budget_points: 5,
    connectors: [
      { id: "entry_south", type: "path", local_position: [0, 0, 10] },
      { id: "exit_north", type: "path", local_position: [0, 0, -10] },
    ],
    anchors: [
      {
        id: "anchor_torch_02",
        kind: "prop",
        local_position: [3, 3, 3],
        tags: ["hanging", "wall", "lit"],
      },
      {
        id: "anchor_torch_03",
        kind: "prop",
        local_position: [-3, 3, -3],
        tags: ["hanging", "wall", "lit"],
      },
    ],
  },
  {
    module_id: "castle_tower_C",
    world_family: "enchanted_castle",
    size: [12, 8, 12],
    color: "#6d5e4f",
    tags: ["castle", "outdoor", "tower", "stone", "medieval", "vista", "elevated"],
    budget_points: 6,
    connectors: [
      { id: "entry_south", type: "path", local_position: [0, 0, 6] },
      { id: "exit_west", type: "path", local_position: [-6, 0, 0] },
    ],
    anchors: [
      {
        id: "anchor_beacon_01",
        kind: "prop",
        local_position: [0, 4, 0],
        tags: ["hanging", "focal", "elevated"],
      },
      {
        id: "anchor_crate_02",
        kind: "prop",
        local_position: [3, 0, -2],
        tags: ["ground", "path_edge"],
      },
    ],
  },
  {
    module_id: "castle_library_D",
    world_family: "enchanted_castle",
    size: [12, 6, 14],
    color: "#7a6548",
    tags: ["castle", "indoor", "library", "stone", "medieval", "study"],
    budget_points: 8,
    connectors: [
      { id: "entry_south", type: "path", local_position: [0, 0, 7] },
      { id: "exit_north", type: "path", local_position: [0, 0, -7] },
    ],
    anchors: [
      {
        id: "anchor_shelf_01",
        kind: "prop",
        local_position: [-4, 0, -2],
        tags: ["ground", "focal", "indoor"],
      },
      {
        id: "anchor_candle_01",
        kind: "prop",
        local_position: [2, 3, 1],
        tags: ["hanging", "wall", "lit"],
      },
    ],
  },
  {
    module_id: "castle_garden_E",
    world_family: "enchanted_castle",
    size: [18, 4, 18],
    color: "#6b7a55",
    tags: ["castle", "outdoor", "garden", "medieval", "open_space"],
    budget_points: 6,
    connectors: [
      { id: "entry_south", type: "path", local_position: [0, 0, 9] },
      { id: "exit_west", type: "path", local_position: [-9, 0, 0] },
    ],
    anchors: [
      {
        id: "anchor_fountain_01",
        kind: "prop",
        local_position: [0, 0, -2],
        tags: ["ground", "focal", "water"],
      },
      {
        id: "anchor_bench_03",
        kind: "prop",
        local_position: [4, 0, 3],
        tags: ["ground", "conversation"],
      },
    ],
  },
  // neon_city world family
  {
    module_id: "city_plaza_A",
    world_family: "neon_city",
    size: [24, 4, 24],
    color: "#1a1a2e",
    tags: ["urban", "neon", "night", "scifi", "plaza", "open_space", "conversation"],
    budget_points: 8,
    connectors: [
      { id: "entry_south", type: "path", local_position: [0, 0, 12] },
      { id: "exit_north", type: "path", local_position: [0, 0, -12] },
      { id: "exit_east", type: "path", local_position: [12, 0, 0] },
    ],
    anchors: [
      {
        id: "anchor_sign_01",
        kind: "prop",
        local_position: [6, 3, -2],
        tags: ["hanging", "neon", "focal"],
      },
      {
        id: "anchor_bench_02",
        kind: "prop",
        local_position: [-4, 0, 3],
        tags: ["ground", "conversation"],
      },
      {
        id: "anchor_kiosk_01",
        kind: "prop",
        local_position: [2, 0, -4],
        tags: ["ground", "focal"],
      },
    ],
  },
  {
    module_id: "city_alley_B",
    world_family: "neon_city",
    size: [8, 5, 18],
    color: "#0d0d1a",
    tags: ["urban", "neon", "night", "scifi", "alley", "narrow", "path"],
    budget_points: 5,
    connectors: [
      { id: "entry_south", type: "path", local_position: [0, 0, 9] },
      { id: "exit_north", type: "path", local_position: [0, 0, -9] },
    ],
    anchors: [
      {
        id: "anchor_sign_02",
        kind: "prop",
        local_position: [3, 2, 2],
        tags: ["hanging", "neon", "wall"],
      },
      {
        id: "anchor_sign_03",
        kind: "prop",
        local_position: [-3, 2, -2],
        tags: ["hanging", "neon", "wall"],
      },
    ],
  },
  {
    module_id: "city_rooftop_C",
    world_family: "neon_city",
    size: [16, 3, 16],
    color: "#121228",
    tags: ["urban", "neon", "night", "scifi", "rooftop", "elevated", "vista"],
    budget_points: 6,
    connectors: [
      { id: "entry_south", type: "path", local_position: [0, 0, 8] },
      { id: "exit_west", type: "path", local_position: [-8, 0, 0] },
    ],
    anchors: [
      {
        id: "anchor_antenna_01",
        kind: "prop",
        local_position: [0, 2, -3],
        tags: ["hanging", "focal", "elevated"],
      },
      {
        id: "anchor_vent_01",
        kind: "prop",
        local_position: [4, 0, 3],
        tags: ["ground", "industrial"],
      },
    ],
  },
  {
    module_id: "city_market_D",
    world_family: "neon_city",
    size: [20, 4, 20],
    color: "#1a1a35",
    tags: ["urban", "neon", "night", "scifi", "market", "open_space", "conversation"],
    budget_points: 8,
    connectors: [
      { id: "entry_south", type: "path", local_position: [0, 0, 10] },
      { id: "exit_north", type: "path", local_position: [0, 0, -10] },
      { id: "exit_west", type: "path", local_position: [-10, 0, 0] },
    ],
    anchors: [
      {
        id: "anchor_sign_04",
        kind: "prop",
        local_position: [6, 3, -1],
        tags: ["hanging", "neon", "focal"],
      },
      {
        id: "anchor_vendor_01",
        kind: "prop",
        local_position: [-3, 0, 2],
        tags: ["ground", "conversation"],
      },
    ],
  },
  {
    module_id: "city_subway_E",
    world_family: "neon_city",
    size: [12, 5, 20],
    color: "#0a0a20",
    tags: ["urban", "neon", "night", "scifi", "underground", "path", "transit"],
    budget_points: 7,
    connectors: [
      { id: "entry_south", type: "path", local_position: [0, 0, 10] },
      { id: "exit_north", type: "path", local_position: [0, 0, -10] },
    ],
    anchors: [
      {
        id: "anchor_sign_05",
        kind: "prop",
        local_position: [4, 2, 3],
        tags: ["hanging", "neon", "wall"],
      },
      {
        id: "anchor_sign_06",
        kind: "prop",
        local_position: [-4, 2, -3],
        tags: ["hanging", "neon", "wall"],
      },
    ],
  },
  // wizard_academy world family
  {
    module_id: "academy_courtyard_A",
    world_family: "wizard_academy",
    size: [22, 5, 22],
    color: "#4a4a6e",
    tags: ["wizard", "academy", "outdoor", "stone", "magical", "conversation", "open_space"],
    budget_points: 8,
    connectors: [
      { id: "entry_south", type: "path", local_position: [0, 0, 11] },
      { id: "exit_north", type: "path", local_position: [0, 0, -11] },
      { id: "exit_east", type: "path", local_position: [11, 0, 0] },
    ],
    anchors: [
      {
        id: "anchor_crystal_01",
        kind: "prop",
        local_position: [0, 0, -3],
        tags: ["ground", "focal", "magical"],
      },
      {
        id: "anchor_bench_04",
        kind: "prop",
        local_position: [5, 0, 4],
        tags: ["ground", "conversation"],
      },
      {
        id: "anchor_lantern_04",
        kind: "prop",
        local_position: [-6, 3, 0],
        tags: ["hanging", "visible"],
      },
    ],
  },
  {
    module_id: "academy_hallway_B",
    world_family: "wizard_academy",
    size: [8, 7, 22],
    color: "#3d3d5c",
    tags: ["wizard", "academy", "indoor", "stone", "magical", "corridor", "hallway"],
    budget_points: 6,
    connectors: [
      { id: "entry_south", type: "path", local_position: [0, 0, 11] },
      { id: "exit_north", type: "path", local_position: [0, 0, -11] },
    ],
    anchors: [
      {
        id: "anchor_torch_05",
        kind: "prop",
        local_position: [3, 3, 4],
        tags: ["hanging", "wall", "lit"],
      },
      {
        id: "anchor_torch_06",
        kind: "prop",
        local_position: [-3, 3, -4],
        tags: ["hanging", "wall", "lit"],
      },
    ],
  },
  {
    module_id: "academy_library_C",
    world_family: "wizard_academy",
    size: [16, 8, 16],
    color: "#35355a",
    tags: ["wizard", "academy", "indoor", "library", "magical", "study"],
    budget_points: 9,
    connectors: [
      { id: "entry_south", type: "path", local_position: [0, 0, 8] },
      { id: "exit_west", type: "path", local_position: [-8, 0, 0] },
    ],
    anchors: [
      {
        id: "anchor_tome_01",
        kind: "prop",
        local_position: [-4, 0, -2],
        tags: ["ground", "focal", "magical"],
      },
      {
        id: "anchor_crystal_02",
        kind: "prop",
        local_position: [4, 4, 0],
        tags: ["hanging", "focal", "elevated"],
      },
    ],
  },
  {
    module_id: "academy_tower_D",
    world_family: "wizard_academy",
    size: [10, 12, 10],
    color: "#2e2e50",
    tags: ["wizard", "academy", "outdoor", "tower", "magical", "elevated", "vista"],
    budget_points: 7,
    connectors: [
      { id: "entry_south", type: "path", local_position: [0, 0, 5] },
      { id: "exit_east", type: "path", local_position: [5, 0, 0] },
    ],
    anchors: [
      {
        id: "anchor_beacon_02",
        kind: "prop",
        local_position: [0, 6, 0],
        tags: ["hanging", "focal", "elevated"],
      },
      {
        id: "anchor_crystal_03",
        kind: "prop",
        local_position: [2, 0, -2],
        tags: ["ground", "focal", "magical"],
      },
    ],
  },
  {
    module_id: "academy_garden_E",
    world_family: "wizard_academy",
    size: [16, 4, 16],
    color: "#3a4a5a",
    tags: ["wizard", "academy", "outdoor", "garden", "magical", "open_space"],
    budget_points: 5,
    connectors: [
      { id: "entry_south", type: "path", local_position: [0, 0, 8] },
      { id: "exit_west", type: "path", local_position: [-8, 0, 0] },
    ],
    anchors: [
      {
        id: "anchor_herb_01",
        kind: "prop",
        local_position: [3, 0, -1],
        tags: ["ground", "focal", "magical"],
      },
      {
        id: "anchor_stone_01",
        kind: "prop",
        local_position: [-3, 0, 2],
        tags: ["ground", "path_edge", "stone"],
      },
    ],
  },
  // ── Additional modules ──────────────────────────────────────────────────
  {
    module_id: "forest_hollow_F",
    world_family: "magical_forest",
    size: [14, 4, 14],
    color: "#3a6b4f",
    tags: ["forest", "dense", "magical", "cozy", "night_friendly", "conversation"],
    budget_points: 7,
    connectors: [
      { id: "entry_south", type: "path", local_position: [0, 0, 7] },
      { id: "exit_north", type: "path", local_position: [0, 0, -7] },
    ],
    anchors: [
      {
        id: "anchor_root_01",
        kind: "prop",
        local_position: [0, 0, 0],
        tags: ["ground", "focal", "magical"],
      },
      {
        id: "anchor_mushroom_02",
        kind: "prop",
        local_position: [3, 0, 2],
        tags: ["ground", "magical"],
      },
      {
        id: "anchor_vine_01",
        kind: "prop",
        local_position: [-2, 2, -1],
        tags: ["hanging"],
      },
      {
        id: "anchor_hollow_seat",
        kind: "prop",
        local_position: [2, 0, -2],
        tags: ["ground", "conversation"],
      },
    ],
  },
  {
    module_id: "castle_vault_F",
    world_family: "enchanted_castle",
    size: [16, 5, 16],
    color: "#5c5048",
    tags: ["castle", "indoor", "underground", "stone", "medieval", "study"],
    budget_points: 9,
    connectors: [
      { id: "entry_south", type: "path", local_position: [0, 0, 8] },
      { id: "exit_east", type: "path", local_position: [8, 0, 0] },
    ],
    anchors: [
      {
        id: "anchor_chest_01",
        kind: "prop",
        local_position: [-4, 0, -3],
        tags: ["ground"],
      },
      {
        id: "anchor_torch_07",
        kind: "prop",
        local_position: [6, 2, -5],
        tags: ["hanging", "wall", "lit"],
      },
      {
        id: "anchor_pedestal_01",
        kind: "prop",
        local_position: [0, 0, -2],
        tags: ["ground", "focal", "stone"],
      },
      {
        id: "anchor_rack_01",
        kind: "prop",
        local_position: [4, 0, 3],
        tags: ["ground", "focal"],
      },
    ],
  },
  {
    module_id: "neon_lounge_F",
    world_family: "neon_city",
    size: [16, 4, 16],
    color: "#1a0a2e",
    tags: ["urban", "neon", "night", "scifi", "indoor", "conversation", "open_space"],
    budget_points: 8,
    connectors: [
      { id: "entry_south", type: "path", local_position: [0, 0, 8] },
      { id: "exit_north", type: "path", local_position: [0, 0, -8] },
    ],
    anchors: [
      {
        id: "anchor_bar_01",
        kind: "prop",
        local_position: [0, 0, 2],
        tags: ["ground", "conversation"],
      },
      {
        id: "anchor_ceiling_light",
        kind: "prop",
        local_position: [0, 3, 0],
        tags: ["hanging", "neon", "focal"],
      },
      {
        id: "anchor_booth_01",
        kind: "prop",
        local_position: [-4, 0, -3],
        tags: ["ground", "conversation"],
      },
      {
        id: "anchor_display_01",
        kind: "prop",
        local_position: [5, 0, 0],
        tags: ["ground", "focal"],
      },
    ],
  },
  {
    module_id: "academy_observatory_F",
    world_family: "wizard_academy",
    size: [14, 6, 14],
    color: "#1e2444",
    tags: ["wizard", "academy", "outdoor", "magical", "elevated", "vista", "study"],
    budget_points: 9,
    connectors: [
      { id: "entry_south", type: "path", local_position: [0, 0, 7] },
      { id: "exit_west", type: "path", local_position: [-7, 0, 0] },
    ],
    anchors: [
      {
        id: "anchor_star_map",
        kind: "prop",
        local_position: [0, 0, 0],
        tags: ["ground", "focal", "magical"],
      },
      {
        id: "anchor_skylight_01",
        kind: "prop",
        local_position: [0, 4, 2],
        tags: ["hanging", "focal", "elevated"],
      },
      {
        id: "anchor_scope_01",
        kind: "prop",
        local_position: [3, 0, -3],
        tags: ["ground", "focal"],
      },
      {
        id: "anchor_tome_02",
        kind: "prop",
        local_position: [-3, 0, 2],
        tags: ["ground", "focal", "magical"],
      },
    ],
  },
    // ── Additional environment modules v2 ───────────────────────────────────
  {
    module_id: "forest_bridge_G",
    world_family: "magical_forest",
    size: [18, 4, 8],
    color: "#496a56",
    tags: ["forest", "path", "vista", "conversation"],
    budget_points: 6,
    connectors: [
      { id: "entry_south", type: "path", local_position: [0, 0, 4] },
      { id: "exit_north", type: "path", local_position: [0, 0, -4] },
    ],
    anchors: [
      {
        id: "anchor_lantern_05",
        kind: "prop",
        local_position: [6, 2.5, 0],
        tags: ["hanging", "path_edge"],
      },
      {
        id: "anchor_tree_01",
        kind: "prop",
        local_position: [-6, 0, -1],
        tags: ["ground", "path_edge"],
      },
      {
        id: "anchor_campfire_01",
        kind: "prop",
        local_position: [0, 0, 0],
        tags: ["ground", "conversation"],
      },
      {
        id: "anchor_root_02",
        kind: "prop",
        local_position: [3, 0, -2],
        tags: ["ground", "focal", "magical"],
      },
    ],
  },
  {
    module_id: "forest_shrine_H",
    world_family: "magical_forest",
    size: [16, 6, 16],
    color: "#405d4a",
    tags: ["forest", "ruins", "magical", "focal", "conversation"],
    budget_points: 8,
    connectors: [
      { id: "entry_south", type: "path", local_position: [0, 0, 8] },
      { id: "exit_east", type: "path", local_position: [8, 0, 0] },
    ],
    anchors: [
      {
        id: "anchor_obelisk_02",
        kind: "prop",
        local_position: [0, 0, -2],
        tags: ["ground", "focal", "magical", "stone"],
      },
      {
        id: "anchor_vine_02",
        kind: "prop",
        local_position: [-4, 3, 3],
        tags: ["hanging"],
      },
      {
        id: "anchor_bench_05",
        kind: "prop",
        local_position: [3, 0, 3],
        tags: ["ground", "conversation"],
      },
      {
        id: "anchor_rock_01",
        kind: "prop",
        local_position: [-3, 0, -3],
        tags: ["ground", "path_edge", "stone"],
      },
    ],
  },
  {
    module_id: "castle_gatehouse_G",
    world_family: "enchanted_castle",
    size: [14, 7, 10],
    color: "#6c6156",
    tags: ["castle", "outdoor", "stone", "medieval", "path"],
    budget_points: 6,
    connectors: [
      { id: "entry_south", type: "path", local_position: [0, 0, 5] },
      { id: "exit_north", type: "path", local_position: [0, 0, -5] },
      { id: "exit_east", type: "path", local_position: [7, 0, 0] },
    ],
    anchors: [
      {
        id: "anchor_banner_gate",
        kind: "prop",
        local_position: [0, 4, -3],
        tags: ["hanging", "wall"],
      },
      {
        id: "anchor_brazier_gate",
        kind: "prop",
        local_position: [4, 3, 0],
        tags: ["hanging", "lit", "wall"],
      },
      {
        id: "anchor_guard_crate",
        kind: "prop",
        local_position: [3, 0, 2],
        tags: ["ground", "path_edge"],
      },
      {
        id: "anchor_door_01",
        kind: "prop",
        local_position: [-4, 2, 0],
        tags: ["hanging", "wall"],
      },
    ],
  },
  {
    module_id: "castle_throne_H",
    world_family: "enchanted_castle",
    size: [18, 7, 16],
    color: "#5e554d",
    tags: ["castle", "indoor", "medieval", "focal", "conversation"],
    budget_points: 9,
    connectors: [
      { id: "entry_south", type: "path", local_position: [0, 0, 8] },
      { id: "exit_north", type: "path", local_position: [0, 0, -8] },
    ],
    anchors: [
      {
        id: "anchor_banner_02",
        kind: "prop",
        local_position: [0, 4, -7],
        tags: ["hanging", "wall"],
      },
      {
        id: "anchor_hearth_01",
        kind: "prop",
        local_position: [0, 0, -5],
        tags: ["ground", "focal", "stone"],
      },
      {
        id: "anchor_throne_seat",
        kind: "prop",
        local_position: [0, 0, -2],
        tags: ["ground", "conversation", "indoor"],
      },
      {
        id: "anchor_window_02",
        kind: "prop",
        local_position: [6, 3, 0],
        tags: ["hanging", "wall", "focal"],
      },
    ],
  },
  {
    module_id: "city_arcade_G",
    world_family: "neon_city",
    size: [18, 5, 16],
    color: "#17172a",
    tags: ["urban", "neon", "night", "scifi", "indoor", "conversation", "open_space"],
    budget_points: 8,
    connectors: [
      { id: "entry_south", type: "path", local_position: [0, 0, 8] },
      { id: "exit_north", type: "path", local_position: [0, 0, -8] },
      { id: "exit_west", type: "path", local_position: [-9, 0, 0] },
    ],
    anchors: [
      {
        id: "anchor_sign_07",
        kind: "prop",
        local_position: [6, 3, -4],
        tags: ["hanging", "neon", "wall"],
      },
      {
        id: "anchor_booth_02",
        kind: "prop",
        local_position: [-5, 0, 3],
        tags: ["ground", "conversation"],
      },
      {
        id: "anchor_vend_01",
        kind: "prop",
        local_position: [4, 0, 2],
        tags: ["ground", "focal", "neon"],
      },
      {
        id: "anchor_terminal_01",
        kind: "prop",
        local_position: [0, 0, -3],
        tags: ["ground", "focal", "neon"],
      },
    ],
  },
  {
    module_id: "city_fire_escape_H",
    world_family: "neon_city",
    size: [8, 6, 18],
    color: "#202033",
    tags: ["urban", "neon", "night", "scifi", "elevated", "path"],
    budget_points: 6,
    connectors: [
      { id: "entry_south", type: "path", local_position: [0, 0, 9] },
      { id: "exit_north", type: "path", local_position: [0, 0, -9] },
    ],
    anchors: [
      {
        id: "anchor_sign_08",
        kind: "prop",
        local_position: [3, 3, -4],
        tags: ["hanging", "neon", "wall"],
      },
      {
        id: "anchor_antenna_02",
        kind: "prop",
        local_position: [2, 4, 2],
        tags: ["hanging", "focal", "elevated"],
      },
      {
        id: "anchor_vent_02",
        kind: "prop",
        local_position: [-2, 0, 3],
        tags: ["ground", "industrial"],
      },
      {
        id: "anchor_cone_01",
        kind: "prop",
        local_position: [0, 0, -2],
        tags: ["ground", "path_edge"],
      },
    ],
  },
  {
    module_id: "academy_duel_ring_G",
    world_family: "wizard_academy",
    size: [14, 2, 14],
    color: "#404a6a",
    tags: ["wizard", "academy", "magical", "open_space", "conversation"],
    budget_points: 6,
    connectors: [
      { id: "entry_south", type: "path", local_position: [0, 0, 7] },
      { id: "exit_east", type: "path", local_position: [7, 0, 0] },
    ],
    anchors: [
      {
        id: "anchor_crystal_04",
        kind: "prop",
        local_position: [0, 0, 0],
        tags: ["ground", "focal", "magical"],
      },
      {
        id: "anchor_bench_06",
        kind: "prop",
        local_position: [4, 0, 3],
        tags: ["ground", "conversation"],
      },
      {
        id: "anchor_portal_01",
        kind: "prop",
        local_position: [-4, 0, -3],
        tags: ["ground", "focal", "magical"],
      },
      {
        id: "anchor_orb_01",
        kind: "prop",
        local_position: [0, 3, 0],
        tags: ["hanging", "focal", "elevated", "magical"],
      },
    ],
  },
  {
    module_id: "academy_study_H",
    world_family: "wizard_academy",
    size: [16, 5, 14],
    color: "#363d58",
    tags: ["wizard", "academy", "indoor", "study", "magical"],
    budget_points: 8,
    connectors: [
      { id: "entry_south", type: "path", local_position: [0, 0, 7] },
      { id: "exit_north", type: "path", local_position: [0, 0, -7] },
    ],
    anchors: [
      {
        id: "anchor_desk_01",
        kind: "prop",
        local_position: [-4, 0, -2],
        tags: ["ground", "focal", "indoor"],
      },
      {
        id: "anchor_rug_01",
        kind: "prop",
        local_position: [0, 0, 0],
        tags: ["ground", "focal", "indoor"],
      },
      {
        id: "anchor_banner_03",
        kind: "prop",
        local_position: [6, 3, 0],
        tags: ["hanging", "wall"],
      },
      {
        id: "anchor_scope_02",
        kind: "prop",
        local_position: [4, 0, 3],
        tags: ["ground", "focal", "elevated"],
      },
      {
        id: "anchor_shelf_02",
        kind: "prop",
        local_position: [-6, 0, 2],
        tags: ["ground", "focal", "magical"],
      },
    ],
  },
    {
    module_id: "forest_crossroads_I",
    world_family: "magical_forest",
    size: [20, 4, 20],
    color: "#446a52",
    tags: ["forest", "path", "open_space", "conversation", "night_friendly"],
    budget_points: 8,
    connectors: [
      { id: "entry_south", type: "path", local_position: [0, 0, 10] },
      { id: "exit_north", type: "path", local_position: [0, 0, -10] },
      { id: "entry_west", type: "path", local_position: [-10, 0, 0] },
      { id: "exit_east", type: "path", local_position: [10, 0, 0] },
    ],
    anchors: [
      {
        id: "anchor_signpost_01",
        kind: "prop",
        local_position: [4, 0, 3],
        tags: ["ground", "focal", "path_edge"],
      },
      {
        id: "anchor_lantern_06",
        kind: "prop",
        local_position: [-5, 2, -2],
        tags: ["hanging", "path_edge"],
      },
      {
        id: "anchor_bench_07",
        kind: "prop",
        local_position: [0, 0, -3],
        tags: ["ground", "conversation"],
      },
      {
        id: "anchor_rock_02",
        kind: "prop",
        local_position: [-3, 0, 4],
        tags: ["ground", "path_edge", "stone"],
      },
    ],
  },
  {
    module_id: "forest_camp_J",
    world_family: "magical_forest",
    size: [18, 4, 18],
    color: "#50745d",
    tags: ["forest", "cozy", "conversation", "path", "open_space"],
    budget_points: 7,
    connectors: [
      { id: "entry_south", type: "path", local_position: [0, 0, 9] },
      { id: "exit_north", type: "path", local_position: [0, 0, -9] },
      { id: "exit_east", type: "path", local_position: [9, 0, 0] },
    ],
    anchors: [
      {
        id: "anchor_firepit_01",
        kind: "prop",
        local_position: [0, 0, 0],
        tags: ["ground", "conversation", "focal"],
      },
      {
        id: "anchor_supply_01",
        kind: "prop",
        local_position: [4, 0, 2],
        tags: ["ground", "path_edge"],
      },
      {
        id: "anchor_lantern_07",
        kind: "prop",
        local_position: [-4, 2, -2],
        tags: ["hanging", "path_edge"],
      },
      {
        id: "anchor_stool_02",
        kind: "prop",
        local_position: [2, 0, -3],
        tags: ["ground", "conversation"],
      },
    ],
  },
  {
    module_id: "castle_great_hall_I",
    world_family: "enchanted_castle",
    size: [24, 8, 20],
    color: "#6a5d52",
    tags: ["castle", "indoor", "hall", "medieval", "conversation", "focal"],
    budget_points: 10,
    connectors: [
      { id: "entry_south", type: "path", local_position: [0, 0, 10] },
      { id: "exit_north", type: "path", local_position: [0, 0, -10] },
      { id: "exit_east", type: "path", local_position: [12, 0, 0] },
    ],
    anchors: [
      {
        id: "anchor_banner_04",
        kind: "prop",
        local_position: [0, 4, -8],
        tags: ["hanging", "wall"],
      },
      {
        id: "anchor_hearth_02",
        kind: "prop",
        local_position: [0, 0, -5],
        tags: ["ground", "focal", "stone"],
      },
      {
        id: "anchor_table_01",
        kind: "prop",
        local_position: [0, 0, 2],
        tags: ["ground", "conversation", "indoor"],
      },
      {
        id: "anchor_gate_01",
        kind: "prop",
        local_position: [8, 3, 0],
        tags: ["hanging", "wall"],
      },
    ],
  },
  {
    module_id: "city_intersection_I",
    world_family: "neon_city",
    size: [22, 4, 22],
    color: "#17172b",
    tags: ["urban", "neon", "night", "path", "plaza", "open_space"],
    budget_points: 9,
    connectors: [
      { id: "entry_south", type: "path", local_position: [0, 0, 11] },
      { id: "exit_north", type: "path", local_position: [0, 0, -11] },
      { id: "entry_west", type: "path", local_position: [-11, 0, 0] },
      { id: "exit_east", type: "path", local_position: [11, 0, 0] },
    ],
    anchors: [
      {
        id: "anchor_wayfinding_01",
        kind: "prop",
        local_position: [4, 0, -3],
        tags: ["ground", "focal", "neon"],
      },
      {
        id: "anchor_kiosk_02",
        kind: "prop",
        local_position: [-4, 0, 2],
        tags: ["ground", "focal", "neon"],
      },
      {
        id: "anchor_bench_08",
        kind: "prop",
        local_position: [0, 0, 4],
        tags: ["ground", "conversation"],
      },
      {
        id: "anchor_lamp_01",
        kind: "prop",
        local_position: [-6, 0, -5],
        tags: ["ground", "path_edge"],
      },
    ],
  },
  {
    module_id: "city_shop_interior_J",
    world_family: "neon_city",
    size: [16, 5, 14],
    color: "#1d1d34",
    tags: ["urban", "neon", "night", "indoor", "shop", "conversation"],
    budget_points: 8,
    connectors: [
      { id: "entry_south", type: "path", local_position: [0, 0, 7] },
      { id: "exit_north", type: "path", local_position: [0, 0, -7] },
    ],
    anchors: [
      {
        id: "anchor_counter_01",
        kind: "prop",
        local_position: [0, 0, 2],
        tags: ["ground", "conversation", "indoor"],
      },
      {
        id: "anchor_shelf_03",
        kind: "prop",
        local_position: [-5, 0, -2],
        tags: ["ground", "focal", "indoor"],
      },
      {
        id: "anchor_sign_shop",
        kind: "prop",
        local_position: [5, 3, -1],
        tags: ["hanging", "neon", "wall"],
      },
      {
        id: "anchor_terminal_02",
        kind: "prop",
        local_position: [4, 0, 3],
        tags: ["ground", "focal", "neon"],
      },
    ],
  },
  {
    module_id: "academy_classroom_I",
    world_family: "wizard_academy",
    size: [18, 6, 16],
    color: "#38425e",
    tags: ["wizard", "academy", "indoor", "study", "conversation", "magical"],
    budget_points: 9,
    connectors: [
      { id: "entry_south", type: "path", local_position: [0, 0, 8] },
      { id: "exit_north", type: "path", local_position: [0, 0, -8] },
    ],
    anchors: [
      {
        id: "anchor_desk_02",
        kind: "prop",
        local_position: [-4, 0, -2],
        tags: ["ground", "focal", "indoor"],
      },
      {
        id: "anchor_bench_09",
        kind: "prop",
        local_position: [2, 0, 2],
        tags: ["ground", "conversation", "indoor"],
      },
      {
        id: "anchor_shelf_04",
        kind: "prop",
        local_position: [5, 0, -1],
        tags: ["ground", "focal", "magical"],
      },
      {
        id: "anchor_orb_02",
        kind: "prop",
        local_position: [0, 3, 0],
        tags: ["hanging", "focal", "elevated", "magical"],
      },
    ],
  },
];

const basePropCatalog: Array<
  Omit<PropCatalogEntry, "render_recipe" | "runtime_profile">
> = [
  {
    prop_id: "lantern_hanging",
    valid_anchor_kinds: ["prop"],
    required_tags: ["hanging"],
    size: [1, 2, 1],
    color: "#ffd86b",
    budget_points: 1,
  },
  {
    prop_id: "camp_stool",
    valid_anchor_kinds: ["prop"],
    required_tags: ["ground"],
    size: [1, 1, 1],
    color: "#8b5a3c",
    budget_points: 1,
  },
  {
    prop_id: "rune_obelisk",
    valid_anchor_kinds: ["prop"],
    required_tags: ["focal"],
    size: [2, 4, 2],
    color: "#86d9ff",
    budget_points: 3,
  },
  {
    prop_id: "wall_torch",
    valid_anchor_kinds: ["prop"],
    required_tags: ["hanging", "wall"],
    size: [0.5, 1, 0.5],
    color: "#ff6600",
    budget_points: 1,
  },
  {
    prop_id: "knight_statue",
    valid_anchor_kinds: ["prop"],
    required_tags: ["ground", "stone"],
    size: [2, 4, 2],
    color: "#a09080",
    budget_points: 2,
  },
  {
    prop_id: "neon_sign",
    valid_anchor_kinds: ["prop"],
    required_tags: ["hanging", "neon"],
    size: [3, 1.5, 0.3],
    color: "#ff00ff",
    budget_points: 2,
  },
  {
    prop_id: "holoboard",
    valid_anchor_kinds: ["prop"],
    required_tags: ["focal"],
    size: [4, 2, 0.2],
    color: "#00ffff",
    budget_points: 2,
  },
  {
    prop_id: "glowing_mushroom",
    valid_anchor_kinds: ["prop"],
    required_tags: ["ground", "magical"],
    size: [1, 1.5, 1],
    color: "#9b59b6",
    budget_points: 1,
  },
  {
    prop_id: "ancient_tome",
    valid_anchor_kinds: ["prop"],
    required_tags: ["ground", "focal"],
    size: [1, 0.3, 1.5],
    color: "#c8a96e",
    budget_points: 2,
  },
  {
    prop_id: "magic_crystal",
    valid_anchor_kinds: ["prop"],
    required_tags: ["focal", "magical"],
    size: [1, 2, 1],
    color: "#88ffcc",
    budget_points: 2,
  },
  {
    prop_id: "stone_fountain",
    valid_anchor_kinds: ["prop"],
    required_tags: ["ground", "focal"],
    size: [3, 2, 3],
    color: "#a0a090",
    budget_points: 3,
  },
  {
    prop_id: "vendor_stall",
    valid_anchor_kinds: ["prop"],
    required_tags: ["ground", "conversation"],
    size: [3, 2, 2],
    color: "#ff6b35",
    budget_points: 2,
  },
  {
    prop_id: "crystal_orb",
    valid_anchor_kinds: ["prop"],
    required_tags: ["focal", "elevated"],
    size: [1, 1, 1],
    color: "#cc88ff",
    budget_points: 2,
  },
  // ── Additional props ────────────────────────────────────────────────────
  {
    prop_id: "wooden_barrel",
    valid_anchor_kinds: ["prop"],
    required_tags: ["ground"],
    size: [1, 1.2, 1],
    color: "#7c5c3a",
    budget_points: 1,
  },
  {
    prop_id: "wooden_bench",
    valid_anchor_kinds: ["prop"],
    required_tags: ["ground", "conversation"],
    size: [2, 1, 0.6],
    color: "#8b6340",
    budget_points: 1,
  },
  {
    prop_id: "campfire",
    valid_anchor_kinds: ["prop"],
    required_tags: ["ground"],
    size: [1.5, 1, 1.5],
    color: "#ff4500",
    budget_points: 2,
  },
  {
    prop_id: "crystal_lamp",
    valid_anchor_kinds: ["prop"],
    required_tags: ["hanging"],
    size: [0.8, 1.5, 0.8],
    color: "#aaeeff",
    budget_points: 1,
  },
  {
    prop_id: "scroll_rack",
    valid_anchor_kinds: ["prop"],
    required_tags: ["ground", "focal"],
    size: [1.5, 2, 0.5],
    color: "#d4b483",
    budget_points: 2,
  },
  {
    prop_id: "stone_pillar",
    valid_anchor_kinds: ["prop"],
    required_tags: ["ground"],
    size: [1.2, 4, 1.2],
    color: "#888880",
    budget_points: 2,
  },
  {
    prop_id: "arcane_pedestal",
    valid_anchor_kinds: ["prop"],
    required_tags: ["focal", "magical"],
    size: [1.2, 1.5, 1.2],
    color: "#9b59ff",
    budget_points: 2,
  },
  {
    prop_id: "iron_brazier",
    valid_anchor_kinds: ["prop"],
    required_tags: ["hanging", "lit"],
    size: [0.8, 1.2, 0.8],
    color: "#cc4400",
    budget_points: 1,
  },
  {
    prop_id: "herb_basket",
    valid_anchor_kinds: ["prop"],
    required_tags: ["ground", "magical"],
    size: [0.8, 0.6, 0.8],
    color: "#55aa44",
    budget_points: 1,
  },
  {
    prop_id: "treasure_chest",
    valid_anchor_kinds: ["prop"],
    required_tags: ["ground"],
    size: [1.2, 0.8, 0.8],
    color: "#d4a017",
    budget_points: 2,
  },
  {
    prop_id: "hanging_lantern_crystal",
    valid_anchor_kinds: ["prop"],
    required_tags: ["hanging", "focal"],
    size: [1, 1.8, 1],
    color: "#88ddff",
    budget_points: 1,
  },
  {
    prop_id: "supply_crate",
    valid_anchor_kinds: ["prop"],
    required_tags: ["ground"],
    size: [1.2, 1, 1.2],
    color: "#8b7355",
    budget_points: 1,
  },
    // ── Massive prop expansion v2 ────────────────────────────────────────────
  {
    prop_id: "pine_tree",
    valid_anchor_kinds: ["prop"],
    required_tags: ["ground", "path_edge"],
    size: [2.8, 6, 2.8],
    color: "#3e7047",
    budget_points: 3,
  },
  {
    prop_id: "rock_cluster_mossy",
    valid_anchor_kinds: ["prop"],
    required_tags: ["ground", "path_edge"],
    size: [2.4, 1.6, 2.4],
    color: "#70756e",
    budget_points: 2,
  },
  {
    prop_id: "bush_shrub",
    valid_anchor_kinds: ["prop"],
    required_tags: ["ground"],
    size: [2, 1.4, 2],
    color: "#4c8a55",
    budget_points: 1,
  },
  {
    prop_id: "castle_banner",
    valid_anchor_kinds: ["prop"],
    required_tags: ["hanging", "wall"],
    size: [1.5, 2.8, 0.15],
    color: "#8b1e2d",
    budget_points: 1,
  },
  {
    prop_id: "round_table_oak",
    valid_anchor_kinds: ["prop"],
    required_tags: ["ground", "conversation"],
    size: [2, 1.1, 2],
    color: "#7a5638",
    budget_points: 2,
  },
  {
    prop_id: "long_table_feast",
    valid_anchor_kinds: ["prop"],
    required_tags: ["ground", "conversation"],
    size: [3.8, 1.2, 1.6],
    color: "#6f4f34",
    budget_points: 3,
  },
  {
    prop_id: "wooden_chair",
    valid_anchor_kinds: ["prop"],
    required_tags: ["ground", "conversation"],
    size: [0.9, 1.2, 0.9],
    color: "#7f5b3c",
    budget_points: 1,
  },
  {
    prop_id: "velvet_couch",
    valid_anchor_kinds: ["prop"],
    required_tags: ["ground", "conversation"],
    size: [2.6, 1.4, 1.1],
    color: "#5e2a5f",
    budget_points: 3,
  },
  {
    prop_id: "canopy_bed",
    valid_anchor_kinds: ["prop"],
    required_tags: ["ground", "indoor"],
    size: [3.2, 2.6, 2.2],
    color: "#684b6b",
    budget_points: 4,
  },
  {
    prop_id: "oak_wardrobe",
    valid_anchor_kinds: ["prop"],
    required_tags: ["ground", "indoor"],
    size: [1.8, 3, 0.9],
    color: "#6f5133",
    budget_points: 3,
  },
  {
    prop_id: "arched_window",
    valid_anchor_kinds: ["prop"],
    required_tags: ["hanging", "wall"],
    size: [1.8, 2.6, 0.2],
    color: "#88a8c8",
    budget_points: 1,
  },
  {
    prop_id: "stone_doorframe",
    valid_anchor_kinds: ["prop"],
    required_tags: ["hanging", "wall"],
    size: [2.2, 3.2, 0.5],
    color: "#8c857d",
    budget_points: 2,
  },
  {
    prop_id: "woven_rug",
    valid_anchor_kinds: ["prop"],
    required_tags: ["ground", "focal", "indoor"],
    size: [3.2, 0.05, 2.2],
    color: "#9a3f5a",
    budget_points: 1,
  },
  {
    prop_id: "iron_cauldron",
    valid_anchor_kinds: ["prop"],
    required_tags: ["ground", "magical"],
    size: [1.3, 1.4, 1.3],
    color: "#3a3a46",
    budget_points: 2,
  },
  {
    prop_id: "blue_potion_bottle",
    valid_anchor_kinds: ["prop"],
    required_tags: ["ground", "focal", "magical"],
    size: [0.6, 1, 0.6],
    color: "#5fb8ff",
    budget_points: 1,
  },
  {
    prop_id: "writing_desk",
    valid_anchor_kinds: ["prop"],
    required_tags: ["ground", "focal", "indoor"],
    size: [2.4, 1.3, 1.2],
    color: "#7b5738",
    budget_points: 2,
  },
  {
    prop_id: "stone_fireplace",
    valid_anchor_kinds: ["prop"],
    required_tags: ["ground", "focal", "stone"],
    size: [3.2, 2.8, 0.9],
    color: "#7d7670",
    budget_points: 4,
  },
  {
    prop_id: "street_lamp",
    valid_anchor_kinds: ["prop"],
    required_tags: ["ground", "path_edge"],
    size: [1.2, 4.6, 1.2],
    color: "#ffd36a",
    budget_points: 2,
  },
  {
    prop_id: "brass_telescope",
    valid_anchor_kinds: ["prop"],
    required_tags: ["ground", "focal", "elevated"],
    size: [2.2, 1.8, 1.2],
    color: "#c5a05b",
    budget_points: 2,
  },
  {
    prop_id: "scholar_globe",
    valid_anchor_kinds: ["prop"],
    required_tags: ["ground", "focal"],
    size: [1.2, 1.8, 1.2],
    color: "#4e78a0",
    budget_points: 1,
  },
  {
    prop_id: "arcane_portal",
    valid_anchor_kinds: ["prop"],
    required_tags: ["focal", "magical"],
    size: [3.2, 4.2, 0.8],
    color: "#8f6bff",
    budget_points: 5,
  },
  {
    prop_id: "alley_dumpster",
    valid_anchor_kinds: ["prop"],
    required_tags: ["ground"],
    size: [2.4, 1.8, 1.4],
    color: "#4e6658",
    budget_points: 2,
  },
  {
    prop_id: "neon_vending_machine",
    valid_anchor_kinds: ["prop"],
    required_tags: ["ground", "focal", "neon"],
    size: [1.4, 2.8, 1.1],
    color: "#ff4bd2",
    budget_points: 3,
  },
  {
    prop_id: "market_booth_neon",
    valid_anchor_kinds: ["prop"],
    required_tags: ["ground", "conversation"],
    size: [2.6, 2.2, 1.6],
    color: "#ef4d8d",
    budget_points: 2,
  },
  {
    prop_id: "tavern_bar_counter",
    valid_anchor_kinds: ["prop"],
    required_tags: ["ground", "conversation"],
    size: [3.6, 1.4, 1.2],
    color: "#6e4630",
    budget_points: 3,
  },
  {
    prop_id: "library_bookshelf",
    valid_anchor_kinds: ["prop"],
    required_tags: ["ground", "focal", "indoor"],
    size: [2.4, 3.2, 0.8],
    color: "#735638",
    budget_points: 2,
  },
  {
    prop_id: "academy_potion_shelf",
    valid_anchor_kinds: ["prop"],
    required_tags: ["ground", "focal", "magical"],
    size: [2.2, 3, 0.8],
    color: "#5d4d82",
    budget_points: 2,
  },
  {
    prop_id: "gnarled_root_cluster",
    valid_anchor_kinds: ["prop"],
    required_tags: ["ground", "magical"],
    size: [2.4, 1.6, 2.4],
    color: "#5a412c",
    budget_points: 2,
  },
  {
    prop_id: "hanging_vine_bundle",
    valid_anchor_kinds: ["prop"],
    required_tags: ["hanging"],
    size: [0.4, 3.8, 0.4],
    color: "#4f8f5c",
    budget_points: 1,
  },
  {
    prop_id: "roof_antenna_tall",
    valid_anchor_kinds: ["prop"],
    required_tags: ["hanging", "focal", "elevated"],
    size: [1.4, 3.6, 1.4],
    color: "#7a8498",
    budget_points: 2,
  },
  {
    prop_id: "subway_vent_large",
    valid_anchor_kinds: ["prop"],
    required_tags: ["ground", "industrial"],
    size: [2.2, 1.1, 1.6],
    color: "#6e7480",
    budget_points: 1,
  },
  {
    prop_id: "neon_kiosk_terminal",
    valid_anchor_kinds: ["prop"],
    required_tags: ["ground", "focal", "neon"],
    size: [1.8, 2.2, 1.4],
    color: "#42d7ff",
    budget_points: 2,
  },
    {
    prop_id: "wooden_signpost",
    valid_anchor_kinds: ["prop"],
    required_tags: ["ground", "path_edge"],
    size: [1.2, 2.2, 0.2],
    color: "#7a5a38",
    budget_points: 1,
  },
  {
    prop_id: "camp_supply_stack",
    valid_anchor_kinds: ["prop"],
    required_tags: ["ground", "path_edge"],
    size: [1.4, 1.2, 1.2],
    color: "#8a6b48",
    budget_points: 1,
  },
  {
    prop_id: "great_hall_table",
    valid_anchor_kinds: ["prop"],
    required_tags: ["ground", "conversation", "indoor"],
    size: [4.2, 1.2, 1.6],
    color: "#6e4a31",
    budget_points: 3,
  },
  {
    prop_id: "iron_gate_frame",
    valid_anchor_kinds: ["prop"],
    required_tags: ["hanging", "wall"],
    size: [2.4, 3.4, 0.4],
    color: "#6b7078",
    budget_points: 2,
  },
  {
    prop_id: "plaza_wayfinding_sign",
    valid_anchor_kinds: ["prop"],
    required_tags: ["ground", "focal", "neon"],
    size: [2.2, 2.8, 0.3],
    color: "#4ad9ff",
    budget_points: 2,
  },
  {
    prop_id: "shop_counter_neon",
    valid_anchor_kinds: ["prop"],
    required_tags: ["ground", "conversation", "indoor"],
    size: [3.8, 1.4, 1.2],
    color: "#ff4ca8",
    budget_points: 3,
  },
  {
    prop_id: "classroom_study_desk",
    valid_anchor_kinds: ["prop"],
    required_tags: ["ground", "focal", "indoor"],
    size: [2.4, 1.3, 1.2],
    color: "#7a593c",
    budget_points: 2,
  },
  {
    prop_id: "tall_archive_shelf",
    valid_anchor_kinds: ["prop"],
    required_tags: ["ground", "focal", "magical"],
    size: [2.4, 3.4, 0.8],
    color: "#5d4e80",
    budget_points: 2,
  },
];

const moduleRenderRecipes: Record<string, ModuleRenderRecipe> = {
  forest_path_A: {
    template_id: "path_segment",
    theme_variant: "forest",
    surface_id: "dirt_path",
    atmosphere_preset_id: "forest_moonlit",
    params: { width: 12, depth: 12, path_width: 2.5, variant: "forest_path" },
    scatter_layers: [
      { kind: "trees", density: 10, zone: "edge" },
      { kind: "rocks", density: 7, zone: "perimeter" },
    ],
  },
  forest_clearing_B: {
    template_id: "clearing",
    theme_variant: "forest",
    surface_id: "forest_ground",
    atmosphere_preset_id: "forest_moonlit",
    params: { radius: 9, variant: "forest_clearing" },
    scatter_layers: [
      { kind: "trees", density: 18, zone: "perimeter" },
      { kind: "rocks", density: 5, zone: "edge" },
    ],
  },
  forest_overlook_C: {
    template_id: "vista_platform",
    theme_variant: "forest",
    surface_id: "ruins_stone",
    atmosphere_preset_id: "forest_moonlit",
    params: { width: 10, depth: 8, elevated: true, variant: "forest_overlook" },
  },
  forest_grove_D: {
    template_id: "clearing",
    theme_variant: "forest",
    surface_id: "forest_ground",
    atmosphere_preset_id: "forest_moonlit",
    params: { radius: 8, variant: "forest_grove" },
    scatter_layers: [
      { kind: "trees", density: 22, zone: "perimeter" },
      { kind: "mushrooms", density: 3, zone: "center" },
    ],
  },
  forest_ruins_E: {
    template_id: "ruins",
    theme_variant: "forest",
    surface_id: "ruins_stone",
    atmosphere_preset_id: "forest_moonlit",
    params: { width: 14, depth: 14, variant: "forest_ruins" },
  },
  castle_courtyard_A: {
    template_id: "courtyard",
    theme_variant: "castle",
    surface_id: "castle_stone",
    atmosphere_preset_id: "castle_torchlit",
    params: { width: 20, depth: 20, variant: "castle_courtyard" },
  },
  castle_hallway_B: {
    template_id: "corridor",
    theme_variant: "castle",
    surface_id: "castle_stone",
    atmosphere_preset_id: "castle_torchlit",
    params: { width: 8, depth: 20, variant: "castle_hallway" },
    embedded_lights: [{ kind: "torch", anchor_ids: ["anchor_torch_02", "anchor_torch_03"], intensity: 1.2 }],
  },
  castle_tower_C: {
    template_id: "tower",
    theme_variant: "castle",
    surface_id: "castle_stone",
    atmosphere_preset_id: "castle_torchlit",
    params: { radius: 6, height: 8, variant: "castle_tower" },
  },
  castle_library_D: {
    template_id: "library",
    theme_variant: "castle",
    surface_id: "library_floor",
    atmosphere_preset_id: "castle_torchlit",
    params: { width: 12, depth: 14, variant: "castle_library" },
    scatter_layers: [{ kind: "bookshelves", density: 3, zone: "perimeter" }],
  },
  castle_garden_E: {
    template_id: "garden",
    theme_variant: "castle",
    surface_id: "garden_ground",
    atmosphere_preset_id: "castle_torchlit",
    params: { width: 18, depth: 18, variant: "castle_garden" },
    scatter_layers: [{ kind: "benches", density: 1, zone: "edge" }],
  },
  city_plaza_A: {
    template_id: "plaza",
    theme_variant: "neon",
    surface_id: "neon_asphalt",
    atmosphere_preset_id: "neon_midnight",
    params: { width: 14, depth: 14, variant: "city_plaza" },
    scatter_layers: [{ kind: "neon_panels", density: 3, zone: "edge" }],
  },
  city_alley_B: {
    template_id: "alley",
    theme_variant: "neon",
    surface_id: "neon_asphalt",
    atmosphere_preset_id: "neon_midnight",
    params: { width: 4, depth: 14, variant: "city_alley" },
    embedded_lights: [{ kind: "neon", local_positions: [[0, 6, -3]], intensity: 1.5 }],
  },
  city_rooftop_C: {
    template_id: "rooftop",
    theme_variant: "neon",
    surface_id: "neon_asphalt",
    atmosphere_preset_id: "neon_midnight",
    params: { width: 14, depth: 14, elevated: true, variant: "city_rooftop" },
  },
  city_market_D: {
    template_id: "market",
    theme_variant: "neon",
    surface_id: "neon_asphalt",
    atmosphere_preset_id: "neon_midnight",
    params: { width: 14, depth: 14, variant: "city_market" },
    scatter_layers: [{ kind: "neon_panels", density: 4, zone: "perimeter" }],
  },
  city_subway_E: {
    template_id: "subway",
    theme_variant: "neon",
    surface_id: "subway_platform",
    atmosphere_preset_id: "neon_midnight",
    params: { width: 12, depth: 16, variant: "city_subway" },
  },
  academy_courtyard_A: {
    template_id: "courtyard",
    theme_variant: "academy",
    surface_id: "academy_stone",
    atmosphere_preset_id: "academy_arcane",
    params: { width: 22, depth: 22, variant: "academy_courtyard" },
  },
  academy_hallway_B: {
    template_id: "corridor",
    theme_variant: "academy",
    surface_id: "academy_stone",
    atmosphere_preset_id: "academy_arcane",
    params: { width: 7, depth: 22, variant: "academy_hallway" },
    embedded_lights: [{ kind: "torch", anchor_ids: ["anchor_torch_05", "anchor_torch_06"], intensity: 0.8 }],
  },
  academy_library_C: {
    template_id: "library",
    theme_variant: "academy",
    surface_id: "library_floor",
    atmosphere_preset_id: "academy_arcane",
    params: { width: 16, depth: 16, variant: "academy_library" },
    scatter_layers: [{ kind: "bookshelves", density: 3, zone: "perimeter" }],
  },
  academy_tower_D: {
    template_id: "tower",
    theme_variant: "academy",
    surface_id: "academy_stone",
    atmosphere_preset_id: "academy_arcane",
    params: { radius: 5, height: 12, variant: "academy_tower" },
  },
  academy_garden_E: {
    template_id: "garden",
    theme_variant: "academy",
    surface_id: "garden_ground",
    atmosphere_preset_id: "academy_arcane",
    params: { width: 16, depth: 16, variant: "academy_garden" },
    scatter_layers: [{ kind: "herbs", density: 4, zone: "corners" }],
  },
  // ── Additional module render recipes ────────────────────────────────────
forest_hollow_F: {
  template_id: "hollow",
  theme_variant: "forest",
  surface_id: "forest_ground",
  atmosphere_preset_id: "forest_moonlit",
  params: { radius: 7, variant: "forest_hollow" },
  scatter_layers: [
    { kind: "trees", density: 25, zone: "perimeter" },
    { kind: "mushrooms", density: 5, zone: "edge" },
  ],
},

castle_vault_F: {
  template_id: "vault_room",
  theme_variant: "castle",
  surface_id: "castle_stone",
  atmosphere_preset_id: "castle_torchlit",
  params: { width: 16, depth: 16, variant: "castle_vault" },
  embedded_lights: [{ kind: "torch", anchor_ids: ["anchor_torch_07"], intensity: 0.9 }],
},

neon_lounge_F: {
  template_id: "lounge",
  theme_variant: "neon",
  surface_id: "neon_asphalt",
  atmosphere_preset_id: "neon_midnight",
  params: { width: 16, depth: 16, variant: "neon_lounge" },
  scatter_layers: [{ kind: "neon_panels", density: 5, zone: "perimeter" }],
  embedded_lights: [{ kind: "neon", local_positions: [[0, 3, 0]], intensity: 2.0 }],
},

academy_observatory_F: {
  template_id: "observatory",
  theme_variant: "academy",
  surface_id: "academy_stone",
  atmosphere_preset_id: "academy_arcane",
  params: { radius: 7, height: 14, variant: "academy_observatory" },
},
  forest_bridge_G: {
    template_id: "bridge",
    theme_variant: "forest",
    surface_id: "dirt_path",
    atmosphere_preset_id: "forest_moonlit",
    params: { width: 18, depth: 8, variant: "forest_bridge" },
    scatter_layers: [
      { kind: "trees", density: 8, zone: "edge" },
      { kind: "rocks", density: 4, zone: "perimeter" },
    ],
  },

  forest_shrine_H: {
    template_id: "chamber",
    theme_variant: "forest",
    surface_id: "ruins_stone",
    atmosphere_preset_id: "forest_moonlit",
    params: { width: 16, depth: 16, variant: "forest_shrine" },
    embedded_lights: [{ kind: "magic", anchor_ids: ["anchor_obelisk_02"], intensity: 1.1 }],
  },

  castle_gatehouse_G: {
    template_id: "archway",
    theme_variant: "castle",
    surface_id: "castle_stone",
    atmosphere_preset_id: "castle_torchlit",
    params: { width: 14, depth: 10, variant: "castle_gatehouse" },
    embedded_lights: [{ kind: "torch", anchor_ids: ["anchor_brazier_gate"], intensity: 1.0 }],
  },

  castle_throne_H: {
    template_id: "room",
    theme_variant: "castle",
    surface_id: "castle_stone",
    atmosphere_preset_id: "castle_torchlit",
    params: { width: 18, depth: 16, variant: "castle_throne" },
  },

  city_arcade_G: {
    template_id: "room",
    theme_variant: "neon",
    surface_id: "neon_asphalt",
    atmosphere_preset_id: "neon_midnight",
    params: { width: 18, depth: 16, variant: "city_arcade" },
    embedded_lights: [{ kind: "neon", anchor_ids: ["anchor_sign_07"], intensity: 1.8 }],
  },

  city_fire_escape_H: {
    template_id: "stairs",
    theme_variant: "neon",
    surface_id: "neon_asphalt",
    atmosphere_preset_id: "neon_midnight",
    params: { width: 8, depth: 18, variant: "city_fire_escape" },
  },

  academy_duel_ring_G: {
    template_id: "platform_round",
    theme_variant: "academy",
    surface_id: "academy_stone",
    atmosphere_preset_id: "academy_arcane",
    params: { radius: 7, variant: "academy_duel_ring" },
    embedded_lights: [{ kind: "magic", anchor_ids: ["anchor_orb_01"], intensity: 1.2 }],
  },

  academy_study_H: {
    template_id: "room",
    theme_variant: "academy",
    surface_id: "library_floor",
    atmosphere_preset_id: "academy_arcane",
    params: { width: 16, depth: 14, variant: "academy_study" },
    scatter_layers: [{ kind: "bookshelves", density: 2, zone: "perimeter" }],
  },
    forest_crossroads_I: {
    template_id: "clearing",
    theme_variant: "forest",
    surface_id: "forest_ground",
    atmosphere_preset_id: "forest_moonlit",
    params: { radius: 10, variant: "forest_crossroads" },
    scatter_layers: [
      { kind: "trees", density: 16, zone: "perimeter" },
      { kind: "rocks", density: 6, zone: "edge" },
    ],
  },

  forest_camp_J: {
    template_id: "clearing",
    theme_variant: "forest",
    surface_id: "forest_ground",
    atmosphere_preset_id: "forest_moonlit",
    params: { radius: 9, variant: "forest_camp" },
    scatter_layers: [
      { kind: "trees", density: 12, zone: "perimeter" },
      { kind: "mushrooms", density: 4, zone: "edge" },
    ],
  },

  castle_great_hall_I: {
    template_id: "room",
    theme_variant: "castle",
    surface_id: "castle_stone",
    atmosphere_preset_id: "castle_torchlit",
    params: { width: 24, depth: 20, variant: "castle_great_hall" },
  },

  city_intersection_I: {
    template_id: "plaza",
    theme_variant: "neon",
    surface_id: "neon_asphalt",
    atmosphere_preset_id: "neon_midnight",
    params: { width: 22, depth: 22, variant: "city_intersection" },
    scatter_layers: [{ kind: "neon_panels", density: 5, zone: "edge" }],
  },

  city_shop_interior_J: {
    template_id: "room",
    theme_variant: "neon",
    surface_id: "neon_asphalt",
    atmosphere_preset_id: "neon_midnight",
    params: { width: 16, depth: 14, variant: "city_shop_interior" },
    embedded_lights: [{ kind: "neon", anchor_ids: ["anchor_sign_shop"], intensity: 1.6 }],
  },

  academy_classroom_I: {
    template_id: "room",
    theme_variant: "academy",
    surface_id: "library_floor",
    atmosphere_preset_id: "academy_arcane",
    params: { width: 18, depth: 16, variant: "academy_classroom" },
    scatter_layers: [{ kind: "bookshelves", density: 2, zone: "perimeter" }],
  },
};

const propRenderRecipes: Record<string, PropRenderRecipe> = {
  lantern_hanging: {
    template_id: "lantern",
    theme_variant: "forest",
    params: { variant: "hanging_lantern" },
    emissive: true,
    animated: true,
  },
  camp_stool: {
    template_id: "stool",
    theme_variant: "forest",
    params: { variant: "camp_stool" },
  },
  rune_obelisk: {
    template_id: "obelisk",
    theme_variant: "forest",
    params: { variant: "rune_obelisk" },
    emissive: true,
    animated: true,
  },
  wall_torch: {
    template_id: "torch",
    theme_variant: "castle",
    params: { variant: "wall_torch" },
    emissive: true,
    animated: true,
  },
  knight_statue: {
    template_id: "statue",
    theme_variant: "castle",
    params: { variant: "knight_statue" },
  },
  neon_sign: {
    template_id: "sign",
    theme_variant: "neon",
    params: { variant: "neon_sign" },
    emissive: true,
  },
  holoboard: {
    template_id: "holoboard",
    theme_variant: "neon",
    params: { variant: "holoboard" },
    emissive: true,
    animated: true,
  },
  glowing_mushroom: {
    template_id: "mushroom",
    theme_variant: "forest",
    params: { variant: "glowing_mushroom" },
    emissive: true,
  },
  ancient_tome: {
    template_id: "tome",
    theme_variant: "academy",
    params: { variant: "ancient_tome" },
  },
  magic_crystal: {
    template_id: "crystal",
    theme_variant: "academy",
    params: { variant: "magic_crystal" },
    emissive: true,
  },
  stone_fountain: {
    template_id: "fountain",
    theme_variant: "castle",
    params: { variant: "stone_fountain" },
  },
  vendor_stall: {
    template_id: "vendor_stall",
    theme_variant: "neon",
    params: { variant: "vendor_stall" },
  },
  crystal_orb: {
    template_id: "crystal_orb",
    theme_variant: "academy",
    params: { variant: "crystal_orb" },
    emissive: true,
    animated: true,
  },
  // ── Additional prop render recipes ──────────────────────────────────────
wooden_barrel: {
  template_id: "barrel",
  theme_variant: "forest",
  params: { variant: "wooden_barrel" },
},

wooden_bench: {
  template_id: "bench",
  theme_variant: "castle",
  params: { variant: "wooden_bench" },
},

campfire: {
  template_id: "campfire",
  theme_variant: "forest",
  params: { variant: "campfire", ground_mounted: true },
  emissive: true,
  animated: true,
},

scroll_rack: {
  template_id: "rack",
  theme_variant: "academy",
  params: { variant: "scroll_rack" },
},

stone_pillar: {
  template_id: "pillar",
  theme_variant: "castle",
  params: { variant: "stone_pillar" },
},

arcane_pedestal: {
  template_id: "pedestal",
  theme_variant: "academy",
  params: { variant: "arcane_pedestal" },
  emissive: true,
},

iron_brazier: {
  template_id: "brazier",
  theme_variant: "castle",
  params: { variant: "iron_brazier" },
  emissive: true,
  animated: true,
},

herb_basket: {
  template_id: "basket",
  theme_variant: "forest",
  params: { variant: "herb_basket" },
},

treasure_chest: {
  template_id: "chest",
  theme_variant: "castle",
  params: { variant: "treasure_chest" },
},

supply_crate: {
  template_id: "crate",
  theme_variant: "neon",
  params: { variant: "supply_crate" },
},

crystal_lamp: {
  template_id: "lantern",
  theme_variant: "academy",
  params: { variant: "crystal_lamp" },
  emissive: true,
},

hanging_lantern_crystal: {
  template_id: "lantern",
  theme_variant: "academy",
  params: { variant: "hanging_lantern_crystal" },
  emissive: true,
  animated: true,
},
  pine_tree: {
    template_id: "tree",
    theme_variant: "forest",
    params: { variant: "pine_tree", canopy_layers: 3 },
  },

  rock_cluster_mossy: {
    template_id: "rock_cluster",
    theme_variant: "forest",
    params: { variant: "rock_cluster_mossy" },
  },

  bush_shrub: {
    template_id: "bush",
    theme_variant: "forest",
    params: { variant: "bush_shrub" },
  },

  castle_banner: {
    template_id: "banner",
    theme_variant: "castle",
    params: { variant: "castle_banner", cloth_drop: 2.2 },
  },

  round_table_oak: {
    template_id: "table_round",
    theme_variant: "castle",
    params: { variant: "round_table_oak" },
  },

  long_table_feast: {
    template_id: "table_long",
    theme_variant: "castle",
    params: { variant: "long_table_feast" },
  },

  wooden_chair: {
    template_id: "chair",
    theme_variant: "castle",
    params: { variant: "wooden_chair" },
  },

  velvet_couch: {
    template_id: "couch",
    theme_variant: "castle",
    params: { variant: "velvet_couch" },
  },

  canopy_bed: {
    template_id: "bed",
    theme_variant: "castle",
    params: { variant: "canopy_bed" },
  },

  oak_wardrobe: {
    template_id: "wardrobe",
    theme_variant: "castle",
    params: { variant: "oak_wardrobe" },
  },

  arched_window: {
    template_id: "window_frame",
    theme_variant: "castle",
    params: { variant: "arched_window" },
    emissive: true,
  },

  stone_doorframe: {
    template_id: "door_frame",
    theme_variant: "castle",
    params: { variant: "stone_doorframe" },
  },

  woven_rug: {
    template_id: "rug",
    theme_variant: "academy",
    params: { variant: "woven_rug" },
  },

  iron_cauldron: {
    template_id: "cauldron",
    theme_variant: "academy",
    params: { variant: "iron_cauldron" },
    emissive: true,
  },

  blue_potion_bottle: {
    template_id: "potion_bottle",
    theme_variant: "academy",
    params: { variant: "blue_potion_bottle" },
    emissive: true,
  },

  writing_desk: {
    template_id: "desk",
    theme_variant: "academy",
    params: { variant: "writing_desk" },
  },

  stone_fireplace: {
    template_id: "fireplace",
    theme_variant: "castle",
    params: { variant: "stone_fireplace" },
    emissive: true,
    animated: true,
  },

  street_lamp: {
    template_id: "streetlamp",
    theme_variant: "neon",
    params: { variant: "street_lamp" },
    emissive: true,
  },

  brass_telescope: {
    template_id: "telescope",
    theme_variant: "academy",
    params: { variant: "brass_telescope" },
  },

  scholar_globe: {
    template_id: "globe",
    theme_variant: "academy",
    params: { variant: "scholar_globe" },
  },

  arcane_portal: {
    template_id: "portal_frame",
    theme_variant: "academy",
    params: { variant: "arcane_portal" },
    emissive: true,
    animated: true,
  },

  alley_dumpster: {
    template_id: "dumpster",
    theme_variant: "neon",
    params: { variant: "alley_dumpster" },
  },

  neon_vending_machine: {
    template_id: "vending_machine",
    theme_variant: "neon",
    params: { variant: "neon_vending_machine" },
    emissive: true,
  },

  market_booth_neon: {
    template_id: "booth",
    theme_variant: "neon",
    params: { variant: "market_booth_neon" },
  },

  tavern_bar_counter: {
    template_id: "bar_counter",
    theme_variant: "castle",
    params: { variant: "tavern_bar_counter" },
  },

  library_bookshelf: {
    template_id: "shelf",
    theme_variant: "castle",
    params: { variant: "library_bookshelf" },
  },

  academy_potion_shelf: {
    template_id: "shelf",
    theme_variant: "academy",
    params: { variant: "academy_potion_shelf" },
  },

  gnarled_root_cluster: {
    template_id: "root_cluster",
    theme_variant: "forest",
    params: { variant: "gnarled_root_cluster" },
  },

  hanging_vine_bundle: {
    template_id: "vine",
    theme_variant: "forest",
    params: { variant: "hanging_vine_bundle" },
  },

  roof_antenna_tall: {
    template_id: "antenna",
    theme_variant: "neon",
    params: { variant: "roof_antenna_tall" },
  },

  subway_vent_large: {
    template_id: "vent",
    theme_variant: "neon",
    params: { variant: "subway_vent_large" },
  },

  neon_kiosk_terminal: {
    template_id: "kiosk",
    theme_variant: "neon",
    params: { variant: "neon_kiosk_terminal" },
    emissive: true,
  },
    wooden_signpost: {
    template_id: "sign",
    theme_variant: "forest",
    params: { variant: "wooden_signpost" },
  },

  camp_supply_stack: {
    template_id: "crate",
    theme_variant: "forest",
    params: { variant: "camp_supply_stack" },
  },

  great_hall_table: {
    template_id: "table_long",
    theme_variant: "castle",
    params: { variant: "great_hall_table" },
  },

  iron_gate_frame: {
    template_id: "door_frame",
    theme_variant: "castle",
    params: { variant: "iron_gate_frame" },
  },

  plaza_wayfinding_sign: {
    template_id: "sign",
    theme_variant: "neon",
    params: { variant: "plaza_wayfinding_sign" },
    emissive: true,
  },

  shop_counter_neon: {
    template_id: "bar_counter",
    theme_variant: "neon",
    params: { variant: "shop_counter_neon" },
    emissive: true,
  },

  classroom_study_desk: {
    template_id: "desk",
    theme_variant: "academy",
    params: { variant: "classroom_study_desk" },
  },

  tall_archive_shelf: {
    template_id: "shelf",
    theme_variant: "academy",
    params: { variant: "tall_archive_shelf" },
  },
};

function getModuleRenderRecipe(moduleId: string): ModuleRenderRecipe {
  const recipe = moduleRenderRecipes[moduleId];

  if (!recipe) {
    throw new Error(`Missing render recipe for module '${moduleId}'.`);
  }

  return recipe;
}

function getPropRenderRecipe(propId: string): PropRenderRecipe {
  const recipe = propRenderRecipes[propId];

  if (!recipe) {
    throw new Error(`Missing render recipe for prop '${propId}'.`);
  }

  return recipe;
}

function socketRoleForAnchorKind(kind: AnchorKind): RuntimeSocketRole {
  switch (kind) {
    case "prop":
      return "prop_attach";
    case "character_spawn":
      return "npc_spawn";
    case "interaction":
      return "interaction_focus";
    case "focal":
    case "look_target":
      return "look_at";
  }
}

function walkableSurfaceKindForTemplate(templateId: ModuleTemplateId): WalkableSurfaceKind {
  switch (templateId) {
    case "path_segment":
    case "bridge":
      return "path";

    case "courtyard":
    case "plaza":
    case "market":
      return "plaza";

    case "garden":
    case "clearing":
    case "vista_platform":
    case "hollow":
      return "garden";

    case "tower":
    case "rooftop":
    case "platform_round":
    case "stairs":
    case "observatory":
      return "platform";

    case "corridor":
    case "library":
    case "alley":
    case "subway":
    case "ruins":
    case "vault_room":
    case "lounge":
    case "archway":
    case "room":
    case "chamber":
      return "interior";
  }
}

function deriveModuleRuntimeProfile(module: {
  size: Vector3;
  tags: string[];
  anchors: ModuleAnchorDefinition[];
  render_recipe: ModuleRenderRecipe;
}): ModuleRuntimeProfile {
  const socketDefs: RuntimeSocketDefinition[] = module.anchors.map((anchor) => ({
    id: `socket_${anchor.id}`,
    role: socketRoleForAnchorKind(anchor.kind),
    local_position: anchor.local_position,
    tags: anchor.tags,
    source_anchor_id: anchor.id,
  }));

  if (module.tags.includes("conversation") || module.tags.includes("open_space")) {
    socketDefs.push({
      id: "npc_spawn_01",
      role: "npc_spawn",
      local_position: [0, 0, 0],
      tags: ["conversation", "default_spawn"],
    });
    socketDefs.push({
      id: "interaction_focus_01",
      role: "interaction_focus",
      local_position: [0, 0, 0],
      tags: ["conversation", "focus"],
    });
  }

  if (module.tags.includes("vista") || module.tags.includes("elevated")) {
    socketDefs.push({
      id: "look_at_01",
      role: "look_at",
      local_position: [0, 0, -module.size[2] / 2],
      tags: ["vista", "focus"],
    });
  }

  return {
    walkable_surface_kind: walkableSurfaceKindForTemplate(module.render_recipe.template_id),
    socket_defs: socketDefs,
  };
}

function derivePropRuntimeProfile(prop: {
  required_tags: string[];
}): PropRuntimeProfile {
  return {
    interaction_tags: prop.required_tags,
  };
}

function titleCaseFromKey(key: string): string {
  return key
    .split("_")
    .map((segment) => segment.charAt(0).toUpperCase() + segment.slice(1))
    .join(" ");
}

function numericParamControl(
  key: string,
  target_kind: VisualControlSpec["target_kind"],
): VisualControlSpec {
  return {
    key,
    label: titleCaseFromKey(key),
    description: `Adjust ${key.replaceAll("_", " ")} for this ${target_kind}.`,
    target_kind,
    value_type: "number",
  };
}

const commonModuleVisualControls: VisualControlSpec[] = [
  {
    key: "rotation",
    label: "Rotation",
    description: "Adjust the module recipe rotation in radians.",
    target_kind: "module",
    value_type: "vector3",
  },
  {
    key: "size",
    label: "Size",
    description: "Adjust the rendered module footprint dimensions.",
    target_kind: "module",
    value_type: "vector3",
  },
  {
    key: "surface_id",
    label: "Surface Material",
    description: "Override the module surface material token.",
    target_kind: "module",
    value_type: "string",
  },
  {
    key: "base_color",
    label: "Base Color",
    description: "Override the primary module material color.",
    target_kind: "module",
    value_type: "color",
  },
  {
    key: "accent_color",
    label: "Accent Color",
    description: "Override the secondary module accent color.",
    target_kind: "module",
    value_type: "color",
  },
  {
    key: "scatter_density_multiplier",
    label: "Scatter Density Multiplier",
    description: "Scale decorative scatter density for this module.",
    target_kind: "module",
    value_type: "number",
    min: 0,
    max: 3,
    step: 0.1,
  },
];

const commonPropVisualControls: VisualControlSpec[] = [
  {
    key: "world_position",
    label: "World Position",
    description: "Adjust the prop world position directly.",
    target_kind: "prop",
    value_type: "vector3",
  },
  {
    key: "anchor_offset",
    label: "Anchor Offset",
    description: "Nudge the prop relative to its anchor.",
    target_kind: "prop",
    value_type: "vector3",
  },
  {
    key: "rotation",
    label: "Rotation",
    description: "Adjust the prop rotation in radians.",
    target_kind: "prop",
    value_type: "vector3",
  },
  {
    key: "scale",
    label: "Scale",
    description: "Adjust the prop render scale.",
    target_kind: "prop",
    value_type: "vector3",
  },
  {
    key: "base_color",
    label: "Base Color",
    description: "Override the prop primary material color.",
    target_kind: "prop",
    value_type: "color",
  },
  {
    key: "accent_color",
    label: "Accent Color",
    description: "Override the prop accent color.",
    target_kind: "prop",
    value_type: "color",
  },
  {
    key: "emissive_color",
    label: "Emissive Color",
    description: "Adjust the glow color for emissive props.",
    target_kind: "prop",
    value_type: "color",
  },
  {
    key: "emissive_intensity",
    label: "Emissive Intensity",
    description: "Adjust the glow intensity for emissive props.",
    target_kind: "prop",
    value_type: "number",
    min: 0,
    max: 5,
    step: 0.1,
  },
];

const commonLightVisualControls: VisualControlSpec[] = [
  {
    key: "position",
    label: "Position",
    description: "Adjust the light position.",
    target_kind: "light",
    value_type: "vector3",
  },
  {
    key: "color",
    label: "Color",
    description: "Adjust the light color.",
    target_kind: "light",
    value_type: "color",
  },
  {
    key: "intensity",
    label: "Intensity",
    description: "Adjust the light intensity.",
    target_kind: "light",
    value_type: "number",
    min: 0,
    max: 8,
    step: 0.1,
  },
  {
    key: "distance",
    label: "Distance",
    description: "Adjust the light reach distance.",
    target_kind: "light",
    value_type: "number",
    min: 1,
    max: 20,
    step: 0.5,
  },
];

const atmosphereVisualControls: VisualControlSpec[] = [
  {
    key: "skybox",
    label: "Skybox",
    description: "Adjust the skybox preset.",
    target_kind: "atmosphere",
    value_type: "string",
  },
  {
    key: "lighting",
    label: "Lighting",
    description: "Adjust the lighting preset.",
    target_kind: "atmosphere",
    value_type: "string",
  },
  {
    key: "fog_density",
    label: "Fog Density",
    description: "Adjust atmosphere fog density.",
    target_kind: "atmosphere",
    value_type: "number",
    min: 0,
    max: 1,
    step: 0.05,
  },
  {
    key: "ambient_audio",
    label: "Ambient Audio",
    description: "Adjust the ambient audio preset.",
    target_kind: "atmosphere",
    value_type: "string",
  },
];

export function getModuleSupportedVisualControls(moduleId: string): VisualControlSpec[] {
  const recipe = getModuleRenderRecipe(moduleId);
  const declared = recipe.supported_visual_controls ?? [];
  const numericParams = Object.entries(recipe.params)
    .filter(([, value]) => typeof value === "number")
    .map(([key]) => numericParamControl(key, "module"));

  return [...commonModuleVisualControls, ...numericParams, ...declared];
}

export function getPropSupportedVisualControls(propId: string): VisualControlSpec[] {
  const recipe = getPropRenderRecipe(propId);
  const declared = recipe.supported_visual_controls ?? [];
  const numericParams = Object.entries(recipe.params)
    .filter(([, value]) => typeof value === "number")
    .map(([key]) => numericParamControl(key, "prop"));

  return [...commonPropVisualControls, ...numericParams, ...declared];
}

export function getLightSupportedVisualControls(): VisualControlSpec[] {
  return commonLightVisualControls;
}

export function getAtmosphereSupportedVisualControls(): VisualControlSpec[] {
  return atmosphereVisualControls;
}

export const moduleCatalog: ModuleCatalogEntry[] = baseModuleCatalog.map((module) => ({
  ...module,
  render_recipe: getModuleRenderRecipe(module.module_id),
  runtime_profile: deriveModuleRuntimeProfile({
    ...module,
    render_recipe: getModuleRenderRecipe(module.module_id),
  }),
}));

export const propCatalog: PropCatalogEntry[] = basePropCatalog.map((prop) => ({
  ...prop,
  render_recipe: getPropRenderRecipe(prop.prop_id),
  runtime_profile: derivePropRuntimeProfile(prop),
}));

export function createSceneRegistry(): SceneRegistry {
  return {
    modules: moduleCatalog,
    props: propCatalog,
    modulesById: new Map(moduleCatalog.map((module) => [module.module_id, module])),
    propsById: new Map(propCatalog.map((prop) => [prop.prop_id, prop])),
  };
}

export const defaultSceneRegistry = createSceneRegistry();
