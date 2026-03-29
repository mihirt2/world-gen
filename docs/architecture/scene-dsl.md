# Scene DSL

## Source Of Truth

The canonical scene contracts live in:

- `packages/scene-schema/src/core.ts`
- `packages/scene-schema/src/orchestrator.ts`

These files define the model-facing draft, the runtime-facing compiled manifest, and the bounded planning tool contracts shared across the repo.

## Current Draft Contract

`SceneSpecDraft` is the model-facing document. It currently includes:

- `scene_id`
- `dsl_version`
- `world_family`
- `layout.modules`
- `layout.connections`
- `atmosphere`
- `props`
- `ui`
- `constraints`

Characters are intentionally not part of the canonical draft right now. Character runtime lives in the web layer and is still separate from the prompt-to-scene manifest path.

## Current Compiled Contract

`CompiledSceneManifest` is no longer just resolved modules and props. It now carries:

- resolved `modules`, `connections`, and `props`
- `budget`
- `render_plan`
- `runtime_surfaces`
- `trace`

The important shift is that render/runtime metadata is explicit in the manifest instead of being inferred ad hoc in the frontend.

## Render/Runtime Layer

`render_plan` carries normalized render nodes such as:

- `module_recipe`
- `prop_recipe`
- `light`

`runtime_surfaces` carries:

- walkable footprints
- runtime sockets such as `prop_attach`, `npc_spawn`, `interaction_focus`, `look_at`, and `patrol`

This keeps the semantic planning layer separate from the renderer and future gameplay/runtime systems.

## Deterministic Validation Rules

`packages/world-engine/src/validator.ts` currently enforces:

- schema validity
- module existence
- world-family consistency
- connector existence and connector-type compatibility
- connector direction and side compatibility
- connector gap checks in world space
- anchor existence, kind, and tag compatibility
- anchor occupancy
- module overlap detection
- layout connectivity
- prop limits
- budget limits

## Planning Tool Contract

The orchestrator-facing schema also includes bounded tool calls/results for:

- catalog listing
- detail lookup
- auto-layout
- prop-placement suggestion
- scene inspection
- validation
- compilation

Those tool contracts are shared with the Python orchestrator and executed by the deterministic TypeScript engine.
