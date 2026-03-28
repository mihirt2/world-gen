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

