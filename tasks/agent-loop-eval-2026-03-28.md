# Agent Loop Eval 2026-03-28

## Environment

- Direct planner route: `http://127.0.0.1:8000/plan`
- Proxied builder route: `http://127.0.0.1:3000/api/orchestrate`
- Healthy tool bridge route during the final pass: `http://127.0.0.1:3000/api/tools/execute`
- Local runtime note:
  - the long-lived orchestrator env still carried `TOOL_BRIDGE_URL=http://localhost:3001`
  - the bridge client fallback to `127.0.0.1:3000` is therefore part of the real dev-path behavior today
  - the direct planner returned the new `planner_trace` contract on live runs after the service was restarted

## Verified Code Paths

- The Python planner now returns `planner_trace`, actual executed tool history, and a canonical `working_draft`.
- Deterministic preflight repair is live:
  - `auto_layout_scene` now stabilizes multi-module layouts before Hermes spends turns
  - anchor repair can run in preflight when the validator surfaces anchor issues
- `/create` now exposes the real planner trace/debug drawer instead of synthetic notes.

## Direct `/plan` Results

| Prompt | Result | Termination | Preflight | Tool sequence | Notes |
| --- | --- | --- | --- | --- | --- |
| `single moonlit forest path with one hanging lantern` | compiled | `compiled` | none | `validate_scene -> compile_scene` | stable 1-module baseline |
| `moonlit magical forest path with a hanging lantern and a small resting spot` | failed | `max_iterations` | `repair_prop_anchors` | `validate_scene -> validate_scene -> inspect_scene -> auto_layout_scene -> auto_layout_scene -> get_module_details -> suggest_prop_placements -> validate_scene -> validate_scene` | latest live run failed on `CONNECTION_MODULE_MISSING` and `PROP_ANCHOR_INVALID`; this prompt is still variant-sensitive |
| `quiet wizard academy courtyard with a glowing focal crystal, a bench, and a readable path between two spaces` | compiled | `compiled` | `auto_layout_scene` | `validate_scene -> inspect_scene -> compile_scene` | 2-module academy prompt now converges cleanly |
| `neon city market with a lit path between two stalls and a focal sign` | compiled | `compiled` | `auto_layout_scene` | `inspect_scene -> validate_scene -> compile_scene` | 3-module neon prompt converged after preflight |
| `enchanted castle courtyard with torchlight, a statue, and a path leading into a second connected space` | failed | `max_iterations` | `auto_layout_scene` | `validate_scene x4 -> inspect_scene -> validate_scene x3 -> compile_scene` | blocked by repeated `PROP_ANCHOR_TAG_MISMATCH` on `rune_obelisk` vs bench anchor tags |

Direct summary:

- `3/5` verified direct prompts compiled in the final pass.
- The successful multi-module cases all used explicit preflight repair before Hermes finished in 2-3 tool calls.
- The remaining failures are concrete:
  - prompt variance can still produce broken connections/instance refs on the forest resting-spot prompt
  - prop-anchor repair is not yet enough for the castle prompt when K2 chooses an incompatible focal prop/anchor combination

## Proxied `/api/orchestrate` Results

| Prompt | Result | Termination | Preflight | Tool sequence | Notes |
| --- | --- | --- | --- | --- | --- |
| `single moonlit forest path with one hanging lantern` | compiled | `compiled` | none | `validate_scene -> compile_scene` | returned `200` on the final pass |
| `moonlit magical forest path with a hanging lantern and a small resting spot` | compiled | `compiled` | `auto_layout_scene` | `validate_scene -> compile_scene` | returned `200`; strong sign that the product path is viable |

Proxy summary:

- The product path is healthy once the web app on `:3000` is up and the planner can reach `/api/tools/execute`.
- Earlier `tool_error` results were observed while the local bridge topology was unstable; after the final restart, the checked proxy prompts compiled.

## Verification Notes

- Targeted orchestrator checks passed:
  - `services/orchestrator/tests/test_planner.py`
  - `services/orchestrator/tests/test_planner_integration.py`
  - `services/orchestrator/tests/test_routes.py`
  - `services/orchestrator/tests/test_tool_bridge.py`
- `pnpm --filter @world-gen/web typecheck` still fails on pre-existing unrelated issues:
  - `apps/web/src/app/page.tsx`
  - `packages/world-engine/src/validator.ts`

## Current Takeaways

1. The planner rewrite materially improved the real loop. Multi-module academy and neon prompts now compile through deterministic preflight plus a short Hermes finish.
2. The remaining failures are not generic mystery breakage. They are specific repair gaps:
   - unresolved bad connection/module references on one forest prompt variant
   - unresolved prop-anchor tag mismatch on the castle prompt
3. The current local dev setup still has bridge-port ambiguity. The system works with the fallback to `:3000`, but the repo should stop depending on a stale `:3001` assumption.
