# Runtime Engine Architecture

## Current Shape

The repo now has a real split between shared contracts, deterministic engine code, orchestration, and web runtime:

- `packages/scene-schema`
  Canonical schemas for drafts, manifests, traces, and planning-tool contracts.
- `packages/asset-registry`
  Reusable world modules and props with render recipes, runtime profiles, anchors, connectors, and budgets.
- `packages/world-engine`
  Deterministic validation, compilation, and tool execution.
- `services/orchestrator`
  Python planning service for the `/create` flow.
- `apps/web`
  Next.js runtime with both the prompt-to-world builder and the separate character sandbox.
- `convex`
  Persistence schema and server functions for worlds and character/session state.

## Primary Prompt-To-World Flow

The supported prompt-to-scene path is:

1. User enters a prompt on `/create`.
2. `apps/web/src/app/api/orchestrate/route.ts` proxies the request to the Python service.
3. The orchestrator infers intent, asks K2 for a draft, and lets Hermes call deterministic tools through the tool bridge.
4. `packages/world-engine` validates and compiles the accepted draft.
5. The web app renders the returned `CompiledSceneManifest` via `WorldModuleRenderer`.
6. The app may request an optional visual critique through `/api/scene-feedback`.

## Runtime Data Model

The runtime no longer relies on asset-specific branching alone.

The compiled manifest now exposes:

- `render_plan`
  Explicit render nodes for modules, props, and lights
- `runtime_surfaces`
  Walkable footprints plus runtime sockets for later gameplay/interaction systems
- `trace`
  Planning/compilation metadata for debugging and future observability

This is why the frontend renderer could move to template-driven rendering instead of `module_id` and `prop_id` switches as the main contract.

## Web Runtime Surfaces

There are currently two different client experiences:

- `/create`
  Prompt-driven scene generation and manifest rendering
- `/`
  Character sandbox with player controller, NPCs, dialogue overlay, voice, navmesh/debug, and physics

These surfaces share packages and some runtime ideas, but they are not fully unified yet.

## Persistence Status

Convex schema and server functions exist, and `useWorldSync` is wired for character-state sync. However, the `/create` path is still primarily compile-and-render, not save-and-resume.

## Known Architectural Seam

The main open seam is that prompt-generated worlds and the richer character sandbox are still partially separate runtime paths. The shared contracts are in place for them to converge, but the repo is not there yet.
