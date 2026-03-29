import type { Vector3 } from "@world-gen/scene-schema";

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
}

export interface PropRenderRecipe {
  template_id: PropTemplateId;
  theme_variant: WorldThemeId;
  params: Record<string, string | number | boolean>;
  emissive?: boolean;
  animated?: boolean;
  anchor_offset?: Vector3;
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
