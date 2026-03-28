# Orchestrator Service

This service is the active prompt-to-scene planner for `/create`.

It is no longer just a thin scaffold. The current planner can:

- infer prompt intent
- fetch the live module/prop catalog through the web tool bridge
- ask K2 to emit a `SceneSpecDraft`
- run an OpenRouter/Hermes tool loop over deterministic engine tools
- optionally request a visual critique pass and retry once
- return the final `compiled_manifest` when compilation succeeds

## Current Request Flow

`POST /plan`

1. Infer `PromptIntent` from the user prompt.
2. Ask K2 for an initial scene draft, using the live asset catalog when available.
3. Let Hermes call bounded tools through the tool bridge until validation/compilation succeeds or the iteration budget is exhausted.
4. Optionally run `SceneFeedbackClient` against the compiled manifest.
5. Return:
   - `director_turn`
   - `tool_results`
   - `feedback_critique`
   - `compiled_manifest`

## Routes

- `GET /health`
- `POST /plan`

## Tool Surface

The planner exposes OpenAI-compatible tool specs for the deterministic engine:

- `list_modules`
- `list_props`
- `get_module_details`
- `get_prop_details`
- `auto_layout_scene`
- `suggest_prop_placements`
- `inspect_scene`
- `validate_scene`
- `compile_scene`

Tool execution is delegated to the web app's `/api/tools/execute` route through `ToolBridgeClient`.

## Environment

Use `services/orchestrator/.env.example` as the template.

Important settings:

- `K2_THINK_API_KEY_2` or `K2_THINK_API_KEY`
- `K2_THINK_MODEL`
- `OPENROUTER_API_KEY`
- `OPENROUTER_DIRECTOR_MODEL`
- `OPENROUTER_CRITIC_MODEL`
- `OPENROUTER_HERMES_MODEL`
- `TOOL_BRIDGE_URL`
- `SCENE_FEEDBACK_ENABLED`
- `PLANNER_MAX_ITERATIONS`
- `PLANNER_TIMEOUT_SECONDS`

The service prefers `K2_THINK_API_KEY_2` when both K2 env names are present.

## Verification Commands

From `services/orchestrator`:

```bash
PYTHONPATH=. uv run --project . --extra dev pytest
uv run --project . uvicorn app.main:app --reload
```

From the repo root:

```bash
pnpm test
pnpm typecheck
pnpm build
```
