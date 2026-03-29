# Orchestrator Service

This service is now a thin Python scaffold around the deterministic TypeScript engine boundary.

Current scope:
- load orchestrator config from env without committing secrets
- define planner-facing Python contracts that mirror the new shared TS artifacts
- expose a minimal FastAPI surface
- select provider slots for K2 Think V2 and OpenRouter without wiring live planning loops yet
- return a seeded planning response with bounded tool-call intents

Still intentionally deferred:
- live multi-iteration director/critic loops
- direct execution of TypeScript validator/compiler tools from Python
- character runtime, speech, persistence, and app-specific work

## GX10 role

If the project adopts an ASUS Ascent GX10, this service should remain a separate HTTP boundary.

Recommended role:

- keep `apps/web` local
- optionally move planner/model-serving workloads onto the GX10 later
- do not make the GX10 the machine that runs the browser runtime or the entire monorepo dev loop

That makes `services/orchestrator` a later-stage GX10 candidate, after image generation, image-to-3D, and facial-rigging services are already stable.

## Source Of Truth

`packages/scene-schema` remains the canonical schema package for:
- `PromptIntent`
- `SceneSpecDraft`
- `CritiqueReport`
- planning tool calls
- planning responses

The Python models in this service are a thin mirror so the orchestrator can move independently without inventing a second DSL.

## Routes

- `GET /health`
- `POST /plan`

`POST /plan` currently returns:
- an inferred `PromptIntent`
- a seeded draft loaded from `content/scenes/moonlit-forest-v0.json`
- the bounded tool calls a planner is allowed to make next

## Environment

Use `services/orchestrator/.env.example` as the template. Do not commit real secrets.

Supported K2 env names:
- `K2_THINK_API_KEY_2`
- `K2_THINK_API_KEY`

The service prefers `K2_THINK_API_KEY_2` when present so teammates can keep separate slots.

## Verification

From the repo root:

```bash
pnpm test
pnpm typecheck
pnpm build
```

Manual service commands:

```bash
cd services/orchestrator && PYTHONPATH=. uv run --project . --extra dev python -m pytest
cd services/orchestrator && uv run --project . uvicorn app.main:app --reload
```
