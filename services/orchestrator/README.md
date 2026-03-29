# Orchestrator Service

Python FastAPI service that powers the prompt-to-scene pipeline for `/create`.

## How It Works

`POST /plan` runs a multi-phase agent loop:

1. **Intent inference** — extract environment tags, mood, complexity from the prompt
2. **Catalog fetch** — parallel `list_modules` + `list_props` from the web tool bridge
3. **Director draft** — Gemini 2.5 Pro generates a `SceneSpecDraft` JSON using the live catalog
4. **Preflight repairs** — deterministic auto-layout and prop anchor fixes
5. **Builder refinement** — Gemini 3 Flash calls tools iteratively (validate → fix → compile)
6. **Visual critique** — handled client-side via `/api/scene-feedback` + `/api/visual-revise` (browser captures screenshots and sends to seer model)

Returns `PlannerResponse` with `compiled_manifest`, `director_turn`, `tool_results`, `planner_trace`.

## Models

| Role | Model | Env Var |
|---|---|---|
| Director (draft generation) | `google/gemini-2.5-pro` | `OPENROUTER_DIRECTOR_MODEL` |
| Builder (tool-calling refinement) | `google/gemini-3.1-flash-lite-preview` | `OPENROUTER_BUILDER_MODEL` |
| Critic (unused by default) | `mistralai/mistral-small-2603` | `OPENROUTER_CRITIC_MODEL` |
| K2-Think (fallback only) | `MBZUAI-IFM/K2-Think-v2` | `K2_THINK_MODEL` |

All models accessed via OpenRouter except K2-Think which has its own API.

## Routes

- `GET /health` — returns provider status
- `POST /plan` — main planning endpoint

## Tool Surface

11 tools exposed to the LLM via OpenAI function-calling format:

| Tool | Handled By | Purpose |
|---|---|---|
| `list_modules` | Bridge | Discover modules by world_family/tags |
| `list_props` | Bridge | Discover props |
| `get_module_details` | Bridge | Exact connectors/anchors for a module |
| `get_prop_details` | Bridge | Required tags + budget for a prop |
| `auto_layout_scene` | Bridge | Snap modules into connected layout |
| `suggest_prop_placements` | Bridge | Valid anchor candidates for props |
| `apply_draft_patch` | **Python** | Commit layout/atmosphere/props changes |
| `apply_prop_placements` | **Python** | Merge prop placements into draft |
| `inspect_scene` | Bridge | Check overlaps, budget, gaps |
| `validate_scene` | Bridge | Full structural validation |
| `compile_scene` | Bridge | Compile to runtime manifest |

"Bridge" = delegated to `http://localhost:3001/api/tools/execute` (Next.js → world-engine).
"Python" = handled in-process by `planner.py`.

## Environment

Copy `.env.example` to `.env` and fill in API keys.

| Variable | Default | Notes |
|---|---|---|
| `OPENROUTER_API_KEY` | — | Required |
| `OPENROUTER_DIRECTOR_MODEL` | `openrouter/auto` | Gemini 2.5 Pro recommended |
| `OPENROUTER_BUILDER_MODEL` | `google/gemini-3.1-flash-lite-preview` | Gemini 3.1 Flash Lite recommended |
| `TOOL_BRIDGE_URL` | `http://localhost:3000` | Set to wherever Next.js runs (currently :3001) |
| `PLANNER_LOOP_TIMEOUT_SECONDS` | `180` | Overall builder loop time budget before timeout |
| `PLANNER_TIMEOUT_SECONDS` | `30` | Per-call timeout for httpx |
| `SCENE_FEEDBACK_ENABLED` | `false` | Enable vision critique after compile |
| `K2_THINK_API_KEY_2` | — | Optional fallback |

## Running

```bash
cd services/orchestrator
uv run --project . uvicorn app.main:app --reload --port 8000
```

## Tests

```bash
cd services/orchestrator
uv run --project . --extra dev pytest
```
