# Todo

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
- This slice now proves the deterministic path: `SceneSpecDraft -> Validator -> Compiler -> CompiledSceneManifest -> Preview Runtime`.
- The web app no longer mirrors placeholder scene types locally; it renders the real shared manifest shape from the engine packages.
- Verification passed with:
  - `pnpm test`
  - `pnpm typecheck`
  - `pnpm build`
- Residual cleanup:
  - `turbo` warns that package `build` tasks do not emit cached artifacts because the package builds currently act as typecheck-style validations instead of producing `dist/` outputs.
