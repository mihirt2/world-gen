# Agent Loop Evaluations

## Latest Snapshot

- Detailed dated log: `tasks/agent-loop-eval-2026-03-28.md`
- Current verified state:
  - direct `/plan` now compiles the simple forest, academy, and neon prompts in the checked pass
  - proxied `/api/orchestrate` compiled the simple forest prompt and the 2-module forest resting-spot prompt in the checked pass
  - the strongest remaining direct failures are:
    - forest resting-spot prompt variance causing bad module references and invalid anchors
    - castle prompt failure on `PROP_ANCHOR_TAG_MISMATCH`

## Current Themes

1. Deterministic preflight repair is materially improving the loop. The successful multi-module runs all show `auto_layout_scene` in `planner_trace.preflight_actions`.
2. The planner now returns truthful trace data and the `/create` UI can expose it directly.
3. Local bridge topology is still a source of fragility. The code now falls back cleanly from legacy `:3001` to the live web app on `:3000`, but the repo should stop depending on that ambiguity.
