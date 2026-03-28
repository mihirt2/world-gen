# World Gen App Guide

This file tracks the current web app surfaces. Older notes that described a single sandbox app are no longer accurate.

## Main Surfaces

### `/create`

Primary prompt-to-world entrypoint.

- collects a prompt
- calls `/api/orchestrate`
- expects a Python orchestrator at `ORCHESTRATOR_URL`
- renders the returned `compiled_manifest`
- can request optional visual feedback through `/api/scene-feedback`

### `/`

Separate character/runtime sandbox.

- hardcoded NPC spawns
- dialogue overlay
- actor-turn API path
- optional Azure speech
- physics and navmesh/debug helpers

## Important API Routes

- `/api/orchestrate`
  Proxy to the Python planner
- `/api/tools/execute`
  Deterministic world-engine tool bridge used by the planner
- `/api/scene-feedback`
  Optional screenshot/manifest critique
- `/api/actor-turn`
  NPC dialogue turn generation for the sandbox
- `/api/generate-scene`
  Older TypeScript-only orchestration path still in the repo, but not the main supported create flow

## Environment Notes

Web app env lives in `apps/web/.env.local`.

Common values used by the current code:

- `ORCHESTRATOR_URL`
- `OPENROUTER_API_KEY`
- `OPENROUTER_ACTOR_MODEL`
- `OPENROUTER_DIRECTOR_MODEL`
- `OPENROUTER_CRITIC_MODEL`
- `OPENROUTER_VISION_MODEL`
- `NEXT_PUBLIC_AZURE_SPEECH_KEY`
- `NEXT_PUBLIC_AZURE_SPEECH_REGION`
- `NEXT_PUBLIC_CONVEX_URL`

The Python service has its own env in `services/orchestrator/.env`.

## How To Run

Repo root:

```bash
pnpm dev
```

Python orchestrator:

```bash
cd services/orchestrator
uv run --project . uvicorn app.main:app --reload
```

## Current Caveat

The repo still contains both the Python-first `/create` flow and the older web-local orchestration utilities. When in doubt, treat the Python orchestrator plus `/create` as the current prompt-to-scene path.
