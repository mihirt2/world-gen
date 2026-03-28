# Todo

## Active Slice: Merge `origin/integration` Into `vrathi101`

- [x] Fetch the latest remote refs and inspect the exact divergence between `vrathi101` and `origin/integration`.
- [x] Preserve the current local `tasks/todo.md` edits while preparing the branch for merge.
- [x] Merge `origin/integration` into `vrathi101` and resolve conflicts in favor of a single coherent workspace.
- [x] Remove the obsolete `characters` branch from `origin`.
- [x] Verify the merged branch with targeted workspace checks.
- [x] Add a review note summarizing conflict resolutions, verification, and remaining push steps.

## Active Slice: Orchestrator Contracts And Model Tooling

- [x] Review the current engine/docs boundary and keep this slice outside `apps/web`.
- [x] Extend `packages/scene-schema` with prompt-intent, critique, and bounded tool-call artifacts.
- [x] Add a deterministic tool surface for registry inspection, draft validation, and compilation.
- [x] Scaffold `services/orchestrator` with Python config, provider interfaces for K2/OpenRouter, and a narrow planning entrypoint.
- [x] Document environment variable usage without committing secrets, including support for `K2_THINK_API_KEY_2`.
- [x] Verify with `pnpm test`, `pnpm typecheck`, `pnpm build`, plus service-specific Python checks.
- [x] Commit this slice as a clean checkpoint, then pause for user push/conflict resolution.

## Active Slice: Merge `origin/characters` Into `vrathi101`

- [x] Inspect divergence and merge risk between `vrathi101` and `origin/characters`.
- [x] Merge `origin/characters` into `vrathi101`.
- [x] Resolve root/web config conflicts without discarding the workspace structure already on `vrathi101`.
- [x] Verify post-merge repo status and summarize push/merge-next steps.

## Active Slice: Scene DSL Foundation

- [x] Write the first-pass architecture docs for the runtime engine, scene DSL, and agent boundaries.
- [x] Create external working notes outside the repo to track current status and open questions.
- [x] Scaffold the workspace with `pnpm`, `turbo`, shared TypeScript config, and repo hygiene files.
- [x] Implement `packages/scene-schema` for draft, manifest, and validation issue contracts.
- [x] Implement `packages/asset-registry` with reusable world-module and prop metadata.
- [x] Implement `packages/world-engine` with deterministic validation and compilation.
- [x] Add a versioned fixture scene under `content/scenes`.
- [x] Build `apps/web` as a compiled-manifest preview shell wired to the shared packages.
- [x] Verify the slice with `pnpm test`, `pnpm typecheck`, and `pnpm build`.
- [x] Commit this slice as a clean checkpoint, then pause for user push/conflict resolution.
- [ ] Add more scene fixtures that intentionally fail validation for disconnected graphs, missing assets, invalid anchors, and spatially impossible connector layouts.
- [ ] Strengthen validator hard rules so connections must be spatially plausible, not just graph-valid.
- [ ] Make the demo scene loader independent of the current working directory.
- [ ] Replace the preview's axis-aligned connection slab with an oriented segment so the debug view does not imply nonexistent geometry.
- [ ] Define the next typed boundary for prompt intent and orchestrator tool calls.

## Active Slice: K2 Agentic Loop + World Builder UI ✅

- [x] Create `.env` files for orchestrator and web (K2 key, OpenRouter key, tool bridge URL)
- [x] Add `POST /api/tools/execute` Next.js route — bridges Python orchestrator to TS tool executor
- [x] Add `ToolBridgeClient` in Python (`services/orchestrator/app/clients/tool_bridge.py`)
- [x] Add `tool_bridge_url` to `Settings` in `config.py`
- [x] Extend `contracts.py` with OpenAI-compatible tool calling types (`ToolCallItem`, `AssistantMessage`, etc.)
- [x] Update K2 and OpenRouter clients to accept raw dict messages and extract `tool_calls`
- [x] Add `openai_tool_specs()` to `services/tools.py` — 4 tools in OpenAI function-calling format
- [x] Rewrite `PlannerService.plan()` as async two-phase loop: K2 reasoning → Hermes tool-calling
- [x] Make `plan_scene` route async
- [x] Create `POST /api/orchestrate` Next.js proxy route to Python planner
- [x] Build `/create` world builder page: prompt input → K2 loading → 3D scene render
- [x] Expand asset registry to 3 world families: `magical_forest`, `enchanted_castle`, `neon_city`
- [x] Add 2 new fixture scenes for new world families
- [x] All 9 Python tests pass, 5/5 TS typecheck tasks pass
- [x] Commit as clean checkpoint (d86a5cb)

## Active Slice: Agentic Loop Hardening + Visual Layer (Slice 5) ✅

- [x] Wire `infer_prompt_intent()` keyword list for castle/city/scifi/neon terms
- [x] Parallel Phase 1 catalog fetch: asyncio.gather(list_modules, list_props) before K2 draft
- [x] Inject live catalog JSON into K2 system prompt (valid IDs only)
- [x] Enrich validator errors with `suggestion` field (MODULE_NOT_FOUND, PROP_ANCHOR_NOT_FOUND, etc.)
- [x] Build procedural R3F environment components (`WorldModuleRenderer.tsx` — 867 lines, all 9 modules + 7 props with animations)
- [x] Build K2 visual critique: `POST /api/scene-feedback` (canvas → Gemini vision → structured feedback)
- [x] Show K2 feedback panel in `/create` UI (collapsible, amber bullets, issues list)
- [x] 14 new integration tests: think-chain parsing, self-correction loop, bridge failures, intent inference
- [x] All 23 Python + 10 TS tests pass; 5/5 typecheck clean — committed ef6da40

## Next Up: Production Hardening + Expanded Catalog (Slice 6)

- [ ] Live end-to-end smoke test: start both servers, fire a real prompt, verify full K2→Mistral→render pipeline
- [ ] Expand asset registry to 5+ modules per world family (currently 3 each)
- [ ] Add `wizard_academy` world family as 4th family (per "done" vision in evaluator framework)
- [ ] Wire Convex persistence: save completed scenes, enable world resume
- [ ] Multi-pass K2 refinement: feed `scene-feedback` critique back into planner for a second K2 revision
- [ ] Add scene fixture tests for new world families

## Review

- Integration merge review:
  - `origin/integration` merged cleanly into `vrathi101`; Git auto-merged the only overlapping committed files, `apps/web/src/app/page.tsx` and `pnpm-lock.yaml`, without manual conflict markers.
  - The merged home page now keeps both slices: the integration branch's navmesh/HUD/scene-title work and the existing `vrathi101` link into `/create`.
  - The merged dependency manifests were not internally consistent at first: `apps/web/package.json` referenced `@world-gen/asset-registry`, but the merged lockfile still failed `pnpm install --frozen-lockfile`, so the lockfile was regenerated with `pnpm install --no-frozen-lockfile`.
  - Verification passed with `pnpm test`, `pnpm typecheck`, and `pnpm build` on the merged branch after the lockfile refresh.
  - `origin/characters` has been deleted. Remaining push flow: commit this merge on `vrathi101`, `git push origin vrathi101`, then open/merge that branch into `main`.
- Merge review:
  - `origin/characters` brought in the character, dialogue, physics, API-route, and voice work mostly under `apps/web/src`.
  - The actual overlap was limited to root ignore rules and the web app config surface, so the merge resolution kept the existing Next 16 / React 19 workspace shape while adding the new dependencies and source tree.
  - Verification passed with `pnpm test`, `pnpm typecheck`, and `pnpm build` after the merge resolution.
- Orchestrator contracts review:
  - `packages/scene-schema` now owns the prompt-intent, critique, provider, and bounded planning tool-call artifacts.
  - `packages/world-engine` now exposes a deterministic planning-tool executor for module listing, prop listing, validation, and compilation.
  - `services/orchestrator` is now a thin FastAPI scaffold with K2/OpenRouter config loading, provider adapters, a seeded planner route, and Python tests run through the root workspace.
  - The Python planner now validates its seeded draft against a typed draft envelope and stops its default tool-call sequence at validation instead of jumping straight to compilation.
  - Remaining orchestrator gap:
    - the Python service still does not execute the TS validator/compiler tool surface directly; it only emits bounded tool calls for now.
- This slice now proves the deterministic path: `SceneSpecDraft -> Validator -> Compiler -> CompiledSceneManifest -> Preview Runtime`.
- The web app no longer mirrors placeholder scene types locally; it renders the real shared manifest shape from the engine packages.
- Verification passed with:
  - `pnpm test`
  - `pnpm typecheck`
  - `pnpm build`
- Residual cleanup:
  - `turbo` warns that package `build` tasks do not emit cached artifacts because the package builds currently act as typecheck-style validations instead of producing `dist/` outputs.
