# Reliable Single-Pipeline MVP Plan

## Summary

Stabilize one production path and evaluate it with real prompts before expanding the content model:

`/create -> /api/orchestrate -> Python planner -> tool bridge -> world-engine -> compiled_manifest -> renderer -> optional screenshot feedback`

This first slice does not touch character systems. It archives the duplicate TypeScript orchestration path in place, hardens the Python agent loop around an explicit working draft, fixes proxy/model-slot drift, and adds trustworthy debug UI plus real evaluation artifacts. Only after the loop is reliable on the current catalog do we expand world-building primitives.

Baseline facts this plan is based on:

- Direct `POST /plan` works with real models.
- Simple one-module prompts compile successfully.
- Multi-module prompts fail repeatedly on connector gaps, overlap, disconnected layouts, and bad anchor usage.
- The loop currently burns many repeated `validate_scene` calls instead of converging with deterministic repair tools.
- `director_turn.tool_calls` is synthetic metadata, not the actual executed tool trace.
- `/api/orchestrate` timed out in live testing even when direct `:8000/plan` returned.
- The OpenRouter refiner client is currently using the director model slot.

## Implementation Changes

### 1. Freeze the product on one orchestration path

- Treat the Python planner path as the only supported MVP contract.
- Archive in place, but stop treating these as product-path code:
  - `apps/web/src/app/api/generate-scene/route.ts`
  - `apps/web/src/lib/scene/directorModel.ts`
  - `apps/web/src/lib/scene/criticModel.ts`
  - `apps/web/src/lib/scene/refinementLoop.ts`
  - `apps/web/src/lib/scene/sceneOrchestrator.ts`
  - `apps/web/src/app/api/scene-critique/route.ts`
- Keep the archived files callable only as explicit legacy/debug surfaces; do not let docs, UI, or new tests reference them as the MVP path.
- Add clear legacy headers/comments and update markdown/docs so `/create` plus `/api/orchestrate` is the only public-facing builder flow.

### 2. Make the Python planner stateful and repair-oriented

- Introduce a first-class `working_draft` inside the planner loop and treat it as the canonical mutable scene state.
- After K2 draft generation, normalize into `working_draft` once and stop trusting model-rewritten draft blobs as the source of truth.
- Override draft-bearing tool calls to operate on `working_draft`, not whatever stale draft the model re-sends.
- Deterministically patch `working_draft` from tool results:
  - `auto_layout_scene` replaces `layout.modules` and `layout.connections`
  - `compile_scene` reads `working_draft`
  - `validate_scene` and `inspect_scene` always inspect `working_draft`
- Add a deterministic pre-refinement normalization step:
  - if the draft has more than one module, run `auto_layout_scene` immediately before the first validation pass
  - preserve K2’s chosen module set and intent, but let deterministic layout own transforms/connections
- Add deterministic prop-anchor repair support in the engine/tool surface so the planner can fix invalid anchors instead of repeatedly re-validating broken props.
- Extend `inspect_scene` or an adjacent repair-oriented tool to return actionable repair guidance, not only failure descriptions.
- Stop on explicit termination reasons:
  - `compiled`
  - `max_iterations`
  - `tool_error`
  - `validation_unresolved`
  - `model_stopped`
- Record actual stage timings and iteration counts in the returned trace.

### 3. Fix response honesty and config drift

- Remove synthetic `director_turn.tool_calls` as “planned defaults” from the production response.
- Replace them with actual executed planner trace data:
  - ordered executed tools
  - whether the call mutated `working_draft`
  - final termination reason
  - actual model names used
- Fix the OpenRouter refiner client to use the Hermes/refiner model slot, not the director slot.
- Ensure `/api/orchestrate` has explicit upstream timeout/error handling that matches real planner behavior and returns useful JSON on timeout instead of hanging the page.
- Keep only one visual critique path in the MVP:
  - production critique path is `compiled_manifest + optional screenshot` through `/api/scene-feedback`
  - draft-only critique route remains legacy/debug only

### 4. Upgrade `/create` into a trustworthy agent-debug surface

- Keep the current builder page and renderer, but add a collapsible debug drawer driven by the real planner response.
- Show only real execution data:
  - prompt intent
  - module/prop counts
  - budget
  - termination reason
  - stage timings
  - actual tool call sequence
  - validation/inspection failures
  - whether auto-layout or prop repair ran
- Reuse ideas from the older debug components, but source everything from the Python response contract.
- On failure, show why the manifest did not compile instead of only a generic error state.
- If screenshot feedback runs, show it as a post-compile critique pass, not as part of the core planning loop.

### 5. Real evaluation harness before catalog expansion

- Add a markdown-backed evaluation log under `tasks/` and keep it updated after each prompt batch.
- Define a fixed prompt matrix for the first slice:
  - 2 single-module prompts
  - 4 two-module navigable prompts
  - 2 three-module or higher-complexity prompts
  - cover at least forest, academy, castle, and neon families
- For each prompt, record:
  - prompt text
  - route used (`/plan` and `/api/orchestrate`)
  - whether it compiled
  - tool sequence
  - validation failures encountered
  - final manifest summary
  - visual notes from the rendered result
- Do not expand the asset vocabulary until this matrix exposes stable, repeated limitations that the current catalog truly cannot express.

### 6. Content-model expansion order after loop stability

- Expand world-building primitives only after the current prompt matrix is mostly reliable.
- Add primitives in this order:
  1. structural core missing pieces: stairs, ramps, ladders, doors/gates, spawn geometry, water volumes
  2. repair-critical mid-size props that affect flow: crates, tables, rocks, bushes, logs, scaffolding
  3. interactive/logic components: spawn points, triggers, physics objects, spatial audio emitters
  4. richer micro props and VFX: clutter, collectibles, particles, localized atmosphere emitters
- Any new primitive must exist in schema/registry/tool space, not only as renderer-side flavor.

### 7. Commit and tracking discipline

- Keep `tasks/todo.md` as the active execution ledger for each slice.
- Add one evaluation/findings markdown file under `tasks/` for live prompt results.
- Commit at these boundaries:
  1. legacy-path freeze plus doc alignment
  2. planner state, model-slot, and proxy fixes
  3. engine repair-tool additions
  4. `/create` debug and trace UI
  5. first post-stability catalog expansion slice

## Test Plan

### Real-model acceptance tests

- Re-run the fixed prompt matrix through direct `:8000/plan`.
- Re-run the same matrix through `/api/orchestrate`.
- A prompt counts as successful only if the route returns a compiled manifest and the renderer can consume it.
- Required first-slice success bar:
  - all simple one-module prompts compile
  - the majority of two-module prompts compile without manual retries
  - `/api/orchestrate` no longer times out when direct `/plan` succeeds
  - multi-module success requires at least one deterministic repair step when the initial K2 layout is invalid

### Deterministic engine tests

- Add tests for any new repair-oriented tool or extended suggestion/inspection payload.
- Add planner tests that prove:
  - `working_draft` is patched after auto-layout
  - draft-bearing tool calls use canonical state
  - actual executed tool trace is returned
  - the refiner uses the Hermes model slot
  - timeout and error responses surface cleanly through `/api/orchestrate`

### UI/debug tests

- Verify `/create` failure mode shows:
  - actual termination reason
  - executed tools
  - actionable validation and inspection issues
- Verify success mode shows:
  - manifest stats
  - real tool history
  - optional screenshot feedback only after compile

## Assumptions and Defaults

- First slice optimizes for a reliable MVP, not immediate catalog breadth.
- The duplicate TypeScript orchestration path is archived in place, not deleted immediately.
- Character integration is explicitly out of scope for this slice.
- The production critique path is `scene-feedback`; `scene-critique` becomes draft-debug only.
- We will use real model and API calls as the primary evaluation method, with local tests supporting them rather than replacing them.
- We will not add large new visual or content categories until the current loop is stable on the existing catalog and the evaluation log shows exactly what primitives are missing.
