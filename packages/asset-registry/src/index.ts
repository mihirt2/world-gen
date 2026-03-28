import type { Vector3 } from "@world-gen/scene-schema";

export type ConnectorType = "path";
export type AnchorKind = "prop";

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
}

export interface PropCatalogEntry {
  prop_id: string;
  valid_anchor_kinds: AnchorKind[];
  required_tags: string[];
  size: Vector3;
  color: string;
  budget_points: number;
}

export interface SceneRegistry {
  modules: ModuleCatalogEntry[];
  props: PropCatalogEntry[];
  modulesById: Map<string, ModuleCatalogEntry>;
  propsById: Map<string, PropCatalogEntry>;
}

export const moduleCatalog: ModuleCatalogEntry[] = [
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
];

export const propCatalog: PropCatalogEntry[] = [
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
];

export function createSceneRegistry(): SceneRegistry {
  return {
    modules: moduleCatalog,
    props: propCatalog,
    modulesById: new Map(moduleCatalog.map((module) => [module.module_id, module])),
    propsById: new Map(propCatalog.map((prop) => [prop.prop_id, prop])),
  };
}

export const defaultSceneRegistry = createSceneRegistry();

