# App Status

## `/create` — World Builder (Primary)

The prompt-to-scene pipeline. User enters a prompt, the Python orchestrator generates a scene, and the browser renders it in 3D.

**Flow:** prompt input → `/api/orchestrate` → Python planner → tool bridge → world-engine → `CompiledSceneManifest` → `WorldModuleRenderer`

**Status:** Functional for all 4 world families.

### API Routes
| Route | Purpose | Status |
|---|---|---|
| `/api/orchestrate` | Proxy to Python planner at `:8000/plan` | Live |
| `/api/tools/execute` | Tool bridge for planner (world-engine tools) | Live |
| `/api/scene-feedback` | Optional screenshot + vision model critique | Available, non-critical |
| `/api/generate-scene` | **Legacy** TS-only orchestration path | Frozen, do not use |
| `/api/scene-critique` | **Legacy** draft critique | Frozen, do not use |

## `/` — Character Sandbox (Paused)

Separate interactive sandbox for NPC dialogue, voice, movement, physics, and navmesh work. Not connected to the `/create` pipeline.

**Status:** On pause. Built and functional for hardcoded NPCs but not integrated with generated scenes.

### API Routes
| Route | Purpose | Status |
|---|---|---|
| `/api/actor-turn` | NPC dialogue generation (OpenRouter) | Functional |

## Environment

Web app env: `apps/web/.env.local`

| Variable | Purpose |
|---|---|
| `ORCHESTRATOR_URL` | Python planner (default: `http://127.0.0.1:8000`) |
| `OPENROUTER_API_KEY` | LLM access for actor-turn and scene-feedback |
| `OPENROUTER_ACTOR_MODEL` | NPC dialogue model |
| `OPENROUTER_VISION_MODEL` | Scene feedback vision model |
| `NEXT_PUBLIC_AZURE_SPEECH_KEY` | Azure TTS (optional) |
| `NEXT_PUBLIC_CONVEX_URL` | Convex database (optional) |

## How To Run

```bash
pnpm dev   # starts on port 3001 (or 3000 if available)
```

The Python orchestrator must be running separately for `/create` to work.

## Known Issues

See `docs/pipeline-audit.md` for 7 detailed issues. Key ones:

1. **No characters in generated scenes** — DSL lacks a `characters` array (P0)
2. **Hermes can exhaust iteration budget** on complex prompts before calling compile (P1)
3. **Critic loop disabled** — `SCENE_FEEDBACK_ENABLED=false` by default (P3)

## What's Next

- Wire Convex persistence so `/create` saves completed scenes
- Add character placement to the DSL so generated scenes include NPCs
- Merge `/create` and `/` into a single unified experience
