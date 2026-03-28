# Agent Loop Eval 2026-03-28

## Environment

- Direct planner route: `http://127.0.0.1:8000/plan`
- Proxied builder route: `http://127.0.0.1:3000/api/orchestrate`
- Tool bridge route used by the planner: `http://127.0.0.1:3000/api/tools/execute`
- Local runtime note:
  - the older `TOOL_BRIDGE_URL=http://localhost:3001` override was still present locally
  - the separate `3001` Next server was stale and returning `404` for `/api/tools/execute`
  - `apps/web/.next/dev/cache` also had a corrupted Turbopack cache, so the web app was restarted on webpack mode during evaluation

## Verified Code Paths

- Python planner now returns `planner_trace`, truthful executed tool history, and an explicit working-draft/preflight flow.
- Local web bridge clients now normalize `localhost` and fall back from legacy local `:3001` to `:3000`.
- `/create` now has a planner debug drawer wired to real planner output instead of synthetic notes.

## Direct `/plan` Results

| Prompt | Result | Termination | Preflight | Tool Sequence | Notes |
| --- | --- | --- | --- | --- | --- |
| `single moonlit forest path with one hanging lantern` | compiled | `compiled` | none | `validate_scene -> compile_scene` | 1 module, 1 prop, budget 6 |
| `moonlit magical forest path with a hanging lantern and a small resting spot` | compiled | `compiled` | `auto_layout_scene` | `validate_scene -> compile_scene` | 2 modules, 2 props, budget 14 |
| `quiet wizard academy courtyard with a glowing focal crystal, a bench, and a readable path between two spaces` | compiled | `compiled` | `auto_layout_scene` | `validate_scene -> compile_scene` | 2 modules, 3 props, budget 18 |
| `neon city market with a lit path between two stalls and a focal sign` | compiled | `compiled` | `auto_layout_scene`, `repair_prop_anchors` | `validate_scene -> compile_scene` | 3 modules, 4 props, budget 29 |

Direct prompt matrix summary:

- `4/4` prompts compiled.
- The previous multi-module failures were eliminated by deterministic preflight repair before Hermes refinement.
- Hermes stayed bounded on the successful direct runs; it only needed `validate_scene` and `compile_scene` once preflight had stabilized the draft.

## Proxied `/api/orchestrate` Results

### Final runs after bridge fallback fix and service restarts

| Prompt | Result | Termination | Preflight | Tool Sequence | Notes |
| --- | --- | --- | --- | --- | --- |
| `single moonlit forest path with one hanging lantern` | compiled | `compiled` | none | `validate_scene -> compile_scene` | route returned `200` in ~10s |
| `moonlit magical forest path with a hanging lantern and a small resting spot` | compiled | `compiled` | `auto_layout_scene` | `validate_scene -> compile_scene` | route returned `200` in ~9s |
| `neon city market with a lit path between two stalls and a focal sign` | compiled | `compiled` | `auto_layout_scene`, `repair_prop_anchors` | `get_module_details x3 -> get_prop_details x3 -> validate_scene -> inspect_scene -> compile_scene` | route returned `200` in ~21s |

### Failures observed before the fix

- The proxied path originally returned `200` but terminated with `tool_error`.
- Root cause 1:
  - the planner was still using the legacy local bridge target on `http://localhost:3001`
  - that server did not expose `/api/tools/execute`, so tool calls failed with `404 Not Found`
- Root cause 2:
  - the main `3000` Next dev server had a corrupted Turbopack cache under `apps/web/.next/dev/cache`
  - that caused route instability and panics until the cache was cleared and the app was restarted on webpack mode

## Conclusions

- The single production pipeline is now viable on real prompts:
  - `/create -> /api/orchestrate -> /plan -> tool bridge -> world-engine -> compiled manifest`
- The most important planner improvement was making deterministic preflight repair explicit.
- The most important runtime reliability improvement was removing dependence on the stale local `3001` bridge server.
- Remaining follow-up:
  - remove the legacy `3001` local override from the long-lived developer setup and standardize on the main web app as the tool bridge
  - keep watching prompt variance on higher-complexity prompts, but the direct and proxied runs now both compile on the tested matrix
