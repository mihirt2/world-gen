# Agent Loop Evaluations

## 2026-03-28 Live Pass

Environment notes:
- Live planner verification was run against `http://127.0.0.1:8000/plan` with real K2 + OpenRouter credentials.
- The web proxy route was verified through `http://127.0.0.1:3000/api/orchestrate`.
- During the first proxy pass, `TOOL_BRIDGE_URL` in the orchestrator environment still pointed at `http://localhost:3001`, but the healthy Next tool route was actually on `http://127.0.0.1:3000/api/tools/execute`.
- To get a stable apples-to-apples read on the planner itself, the orchestrator was restarted with `TOOL_BRIDGE_URL=http://127.0.0.1:3000`.

## Direct `/plan`

| Slug | Prompt | Result | Duration | Preflight | Tool sequence | Notes |
| --- | --- | --- | ---: | --- | --- | --- |
| `simple_forest` | `single moonlit forest path with one hanging lantern` | compiled | 8.70s | none | `inspect_scene -> validate_scene -> compile_scene` | 1 module, 1 prop |
| `forest_rest_spot` | `moonlit magical forest path with a hanging lantern and a small resting spot` | compiled | 12.82s | `auto_layout_scene` | `validate_scene -> compile_scene` | 2 modules, 3 props |
| `academy_courtyard` | `quiet wizard academy courtyard with a glowing focal crystal, a bench, and a readable path between two spaces` | compiled | 16.13s | `auto_layout_scene` | `validate_scene -> compile_scene` | 2 modules, 3 props |
| `castle_library` | `castle courtyard leading into a library with torches and a statue` | compiled | 11.23s | `auto_layout_scene` | `validate_scene -> compile_scene` | 2 modules, 2 props |
| `castle_three_space` | `enchanted castle courtyard leading through a hallway into a quiet library with torches and a statue` | compiled | 11.83s | `auto_layout_scene` | `validate_scene -> compile_scene` | 3 modules, 3 props |
| `neon_market` | `neon market alley with a neon sign and a vendor stall, connected by a clear path` | compiled | 13.02s | `auto_layout_scene` | `validate_scene -> compile_scene` | 2 modules, 2 props |
| `forest_three_space` | `magical forest path opening into a clearing and then an overlook with lanterns, a bench, and glowing mushrooms` | failed | 39.58s | `auto_layout_scene` | `validate_scene -> auto_layout_scene -> validate_scene -> auto_layout_scene -> validate_scene -> validate_scene -> validate_scene -> inspect_scene -> auto_layout_scene` | `max_iterations`; repeated `CONNECTOR_SIDE_MISMATCH`, `MODULE_OVERLAP`, `LAYOUT_DISCONNECTED` |

## Proxy `/api/orchestrate`

Stable pass after restarting the orchestrator with the healthy tool bridge target:

| Slug | Prompt | Result | Duration | Termination | Notes |
| --- | --- | --- | ---: | --- | --- |
| `simple_forest` | `single moonlit forest path with one hanging lantern` | compiled | 6.88s | `compiled` | no proxy timeout |
| `castle_three_space` | `enchanted castle courtyard leading through a hallway into a quiet library with torches and a statue` | compiled | 22.98s | `compiled` | no proxy timeout |

Unstable pass before fixing the tool-bridge target:

| Slug | Prompt | Result | Duration | Termination | Notes |
| --- | --- | --- | ---: | --- | --- |
| `simple_forest` | `single moonlit forest path with one hanging lantern` | failed | 19.17s | `tool_error` | repeated `404` errors against `http://localhost:3001/api/tools/execute` |
| `neon_market` | `neon market alley with a neon sign and a vendor stall, connected by a clear path` | failed | 13.11s | `tool_error` | same dead bridge target |

## Findings

1. The explicit `working_draft` plus deterministic preflight layout repair materially changed the planner behavior. Prompts that previously thrashed on repeated validation failures now mostly converge with `auto_layout_scene` in preflight and a minimal Hermes `validate -> compile` finish.
2. The main remaining planner failure is not generic instability; it is a concrete geometry/connector case. The `forest_three_space` prompt still cycles on `CONNECTOR_SIDE_MISMATCH`, overlap, and disconnected-layout issues even after repeated auto-layout calls.
3. `/api/orchestrate` is no longer timing out when the tool bridge is healthy. The remaining proxy failures came from a dead dev-port assumption, not from the proxy route itself.
4. Tool-bridge availability still matters a lot because K2 quality degrades when the live catalog/tool surface is unavailable. During the dead-`3001` pass, K2 hallucinated unsupported prop IDs and Hermes never had a working deterministic repair path.

## Next Questions

- Add a repair-oriented geometry tool or richer `inspect_scene` output for multi-module connector-side conflicts.
- Make the live tool-bridge target less fragile in development so the orchestrator does not depend on whichever Next dev server happened to claim `3001`.
