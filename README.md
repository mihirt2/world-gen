# world-gen

Prompt-driven 3D world generation. User types a prompt → AI agents compose a scene from a catalog of pre-built modules → deterministic compiler produces a manifest → browser renders a walkable 3D world.

## Current State (2026-03-28)

**The prompt-to-scene pipeline is fully functional.** All 4 world families compile end-to-end:

| World Family | Example Prompt | Status |
|---|---|---|
| `magical_forest` | "A moonlit forest clearing with hanging lanterns" | Compiles in ~5 turns |
| `enchanted_castle` | "A medieval castle courtyard at sunset with a stone fountain" | Compiles in ~2 turns |
| `neon_city` | "A rainy neon-lit city alley with holographic signs" | Compiles in ~2 turns |
| `wizard_academy` | "A wizard academy library with floating books and crystal orbs" | Compiles in ~6 turns |

### What Works
- Full pipeline: `/create` → `/api/orchestrate` → Python orchestrator → tool bridge → world-engine → 3D renderer
- Director model (Gemini 2.5 Pro) generates valid SceneSpecDraft JSON from prompts
- Hermes model (Gemini 3 Flash) refines via tool-calling loop until compile_scene succeeds
- 24 modules across 4 world families with procedural 3D geometry
- 25 props with render recipes and dedicated Three.js components
- Deterministic validation, auto-layout, prop placement suggestion, and compilation
- Debug drawer on `/create` showing real planner trace, tool calls, and timing data

### What's Not Built Yet
- **Characters in generated scenes** — the DSL has no `characters` array; K2 never drafts them (see `docs/pipeline-audit.md` Issue 1)
- **Convex persistence** — schema exists but `/create` doesn't save/resume worlds yet
- **Critic/feedback loop** — `SCENE_FEEDBACK_ENABLED` is off by default
- **World gallery** — no `/worlds` page to browse saved worlds

### What's On Pause
- Character system (`/` sandbox page) — dialogue, voice, animation, NPC runtime are built but separate from the `/create` pipeline

## Architecture

```
User Prompt
  → /create page (Next.js on :3001)
  → /api/orchestrate (proxy)
  → Python orchestrator (:8000/plan)
    Phase 1: Gemini 2.5 Pro generates SceneSpecDraft (with live catalog)
    Phase 2: Preflight repairs (auto_layout, prop anchor fix)
    Phase 3: Gemini 3 Flash tool-calling loop (validate → fix → compile)
  → CompiledSceneManifest
  → WorldModuleRenderer (React Three Fiber)
  → 3D scene in browser
```

## Workspace Map

| Package | Purpose |
|---|---|
| `packages/scene-schema` | Zod schemas for scene drafts, compiled manifests, planning tools |
| `packages/asset-registry` | Module/prop catalog with render recipes and runtime metadata |
| `packages/world-engine` | Deterministic validator, compiler, and 11 planning tools |
| `services/orchestrator` | Python FastAPI planner (Gemini Pro + Gemini Flash via OpenRouter) |
| `apps/web` | Next.js app: `/create` builder, `/` character sandbox, API routes |
| `convex` | Persistence schema for worlds, characters, memories, events |

## Quick Start

```bash
# Terminal 1: Web app
pnpm dev                    # runs on :3001

# Terminal 2: Python orchestrator
cd services/orchestrator
uv run --project . uvicorn app.main:app --reload   # runs on :8000

# Open http://localhost:3001/create and type a prompt
```

## Environment

**Orchestrator** (`services/orchestrator/.env`):
```
OPENROUTER_API_KEY=<key>
OPENROUTER_DIRECTOR_MODEL=google/gemini-2.5-pro
OPENROUTER_BUILDER_MODEL=google/gemini-3-flash-preview
TOOL_BRIDGE_URL=http://localhost:3001
PLANNER_LOOP_TIMEOUT_SECONDS=180
PLANNER_TIMEOUT_SECONDS=60
```

**Web app** (`apps/web/.env.local`):
```
ORCHESTRATOR_URL=http://127.0.0.1:8000
OPENROUTER_API_KEY=<key>
```

## Common Commands

```bash
pnpm dev          # Start web app
pnpm test         # Run all TS tests
pnpm typecheck    # Typecheck all packages
pnpm build        # Full workspace build
```

```bash
cd services/orchestrator
uv run --project . --extra dev pytest    # Python tests
uv run --project . uvicorn app.main:app --reload   # Start orchestrator
```

## Key Documentation

- `docs/pipeline-audit.md` — Detailed gap analysis with 7 concrete issues and priority fixes
- `tasks/todo.md` — Active execution ledger
- `services/orchestrator/README.md` — Orchestrator service docs
- `CLAUDE.md` — Original design brief (aspirational; not all implemented)
