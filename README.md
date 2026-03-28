# world-gen

Monorepo for prompt-driven 3D world generation plus a separate character/runtime sandbox.

## Current State

The repo currently has two active runtime surfaces:

- `/create` is the primary prompt-to-scene flow. The web app calls `/api/orchestrate`, which proxies to the Python orchestrator, and renders the returned `compiled_manifest` through the template-driven `WorldModuleRenderer`.
- `/` is a separate interactive sandbox for NPC dialogue, voice, movement, physics, navmesh/debug work, and player interaction. It is not the main prompt-to-scene entrypoint.

The project is centered on the deterministic scene pipeline:

`prompt -> intent -> SceneSpecDraft -> validation/tools -> CompiledSceneManifest -> render_plan renderer`

## Workspace Map

- `packages/scene-schema`
  Canonical Zod schemas and shared types for scene drafts, compiled manifests, trace data, and planning tool contracts.
- `packages/asset-registry`
  Source of truth for world families, modules, props, render recipes, runtime sockets, walkable surfaces, and tag metadata.
- `packages/world-engine`
  Deterministic validator, compiler, and planning-tool executor (`list_*`, `get_*_details`, `auto_layout_scene`, `suggest_prop_placements`, `inspect_scene`, `validate_scene`, `compile_scene`).
- `services/orchestrator`
  Python FastAPI planner that infers prompt intent, asks K2 for a draft, runs an OpenRouter/Hermes tool loop through the web tool bridge, and can optionally request visual critique.
- `apps/web`
  Next.js app with the `/create` builder, the `/` sandbox, API routes, and the render/runtime components.
- `convex`
  Persistence schema and server functions for worlds, sessions, characters, memories, and world events.

## Important Boundaries

- The shared packages are the source of truth. Web and Python code mirror those contracts; they should not invent parallel scene schemas.
- `apps/web/src/app/api/generate-scene/route.ts` and `apps/web/src/lib/scene/sceneOrchestrator.ts` still exist as an older TypeScript-first orchestration path, but the supported prompt-to-scene path is the Python orchestrator plus `/create`.
- Convex is no longer just a placeholder. Schema and server functions exist, and `useWorldSync` is wired for character-state sync, but `/create` does not yet use Convex as its primary persistence path.

## Common Commands

From the repo root:

```bash
pnpm dev
pnpm test
pnpm typecheck
pnpm build
```

Python orchestrator:

```bash
cd services/orchestrator
PYTHONPATH=. uv run --project . --extra dev pytest
uv run --project . uvicorn app.main:app --reload
```
