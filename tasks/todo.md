# Todo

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

## Review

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
