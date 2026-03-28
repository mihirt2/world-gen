# Agent Collaboration Boundaries

## Current Roles

The codebase currently uses a bounded, multi-role planning model rather than free-form runtime generation.

### Director / Draft Generator

- Primary implementation: K2 in `services/orchestrator/app/services/planner.py`
- Legacy implementation still present: `apps/web/src/lib/scene/directorModel.ts`
- Responsibility: turn user intent into a `SceneSpecDraft`

### Tool-Using Refiner

- Current implementation: Hermes/OpenRouter in the Python orchestrator
- Responsibility: inspect the draft, call bounded tools, repair issues, and stop only after validation/compilation succeeds or the iteration budget ends

### Visual Critic

- Current implementations:
  - `services/orchestrator/app/clients/scene_feedback.py`
  - `apps/web/src/app/api/scene-feedback/route.ts`
- Responsibility: critique the rendered result or compiled manifest and optionally trigger one more revision pass

### Actor Model

- Current implementation: `apps/web/src/app/api/actor-turn/route.ts` plus the actor/character libs under `apps/web/src/lib`
- Responsibility: NPC dialogue, memory, emotion, voice, and embodied responses in the sandbox runtime

### Deterministic Engine

- Current implementation: `packages/world-engine`
- Responsibility: validate drafts, inspect drafts, auto-layout modules, suggest prop placements, and compile the final manifest

## Allowed Artifacts

The collaboration boundary is intentionally narrow. The main artifacts are:

- `PromptIntent`
- `SceneSpecDraft`
- planning tool calls and tool results
- `CompiledSceneManifest`
- critique / feedback text
- `ActorTurn`

Models do not write arbitrary runtime components or mutate live world state directly.

## Current End-To-End Planning Loop

For `/create`, the current loop is:

1. infer prompt intent
2. generate draft
3. call deterministic tools as needed
4. validate and compile
5. optionally critique the result visually
6. return a manifest to the renderer

For the character sandbox on `/`, the actor loop is separate:

1. gather dialogue context
2. call the actor model
3. validate/sanitize `ActorTurn`
4. apply state deltas in the client store
5. drive dialogue, gesture, and voice output

## Boundary Rules

- Shared packages remain the source of truth for scene contracts.
- Deterministic code owns validation and compilation.
- Models can propose structured data and tool calls only.
- The renderer consumes manifests and render/runtime metadata, not raw model prose.
- Character behavior is currently a parallel runtime system, not yet merged into the prompt-to-scene manifest path.
