# Scene DSL

## Goal
The scene DSL is the constrained language that models and internal tools use to describe a world. It exists so the engine can validate, compile, and render scenes without letting models generate arbitrary runtime code.

The DSL must be expressive enough to compose reusable scenes and strict enough to stay deterministic.

## Design Principles
- Typed over free-form
- Deterministic over flexible
- Small stable versioned surface over ad hoc expansion
- Asset-aware over abstract intent-only output
- Compiler-friendly over human-convenient syntax

## Version 0 Scope
The first DSL version should support only the scene composition data needed for the initial preview engine:
- `scene_id`
- `dsl_version`
- `world_family`
- `layout.modules`
- `layout.connections`
- `atmosphere`
- `props`
- `ui`
- `constraints`

Characters, dialogue, and stateful NPC behavior are intentionally excluded from v0.

## Draft vs Manifest

### `SceneSpecDraft`
The draft is the model-facing scene description. It is allowed to be incomplete as long as it can be validated and resolved.

### `CompiledSceneManifest`
The manifest is the runtime-ready output of the compiler. It contains the carried-forward DSL version, resolved transforms, concrete placements, validated asset references, and presentation settings.

## Required Data Model

### Scene Identity
- `scene_id`
- `dsl_version`
- `world_family`

### Layout
- `modules`
- `connections`
- module instance identifiers
- transforms

### Atmosphere
- skybox or background preset
- lighting preset
- fog or haze settings
- ambient audio preset

### Props
- prop identifiers
- anchor references
- optional placement overrides

### UI
- subtitle mode or equivalent overlay choices
- prompt visibility
- debug panel toggles
- journal or metadata surfaces

### Constraints
- prop caps
- scene budget caps
- interaction radii
- render or performance limits

## Compatibility Rules
The validator must check:
- module existence
- prop existence
- connector compatibility
- anchor compatibility
- layout connectivity
- occupancy conflicts
- budget constraints

## Deterministic Rules
- The same draft must always validate the same way.
- The same valid draft must compile to the same manifest.
- Anchor allocation must be stable and explainable.
- Validation errors must identify the exact field or relation that failed.

## Suggested v0 Shape
```json
{
  "scene_id": "uuid",
  "dsl_version": "0.1",
  "world_family": "magical_forest",
  "layout": {
    "modules": [
      {
        "module_id": "forest_path_A",
        "instance_id": "m1",
        "transform": {
          "position": [0, 0, 0],
          "rotation": [0, 0, 0],
          "scale": [1, 1, 1]
        }
      }
    ],
    "connections": []
  },
  "atmosphere": {
    "skybox": "night_fog_soft",
    "lighting": "moonlit_blue",
    "fog_density": 0.25,
    "ambient_audio": "forest_wind_low"
  },
  "props": [],
  "ui": {
    "talk_prompt": true,
    "world_journal": true
  },
  "constraints": {
    "max_props": 5,
    "max_budget_points": 24,
    "interaction_radius": 3
  }
}
```

## Error Handling
Validation should return structured issues, not raw exceptions. Each issue should include:
- field path
- severity
- human-readable message
- optional machine-readable code

## Fixture Strategy
The first implementation should commit a small set of scene fixtures:
- minimal valid scene
- disconnected layout
- invalid module reference
- invalid prop anchor
- over-budget scene

These fixtures should drive tests and keep the DSL honest as it evolves.

## Extension Path
Later versions can add:
- metadata for scene generation hints
- richer presentation controls
- explicit interaction triggers
- character spawn placeholders
- editor annotations

Those should be additive and versioned, not retrofitted into v0.
