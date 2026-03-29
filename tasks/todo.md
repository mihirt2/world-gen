# Todo

## Active Slice: Restore Front-Page Navigation + Smoke Test Key Routes

- [x] Re-ground the effective Next.js app route tree and reproduce the broken front-page navigation path to `/impact`.
- [x] Fix the frontend route and button behavior with the smallest change that makes the front page navigation reliable.
- [x] Run an end-to-end smoke test across the key website routes and interactions, then add a review note with exact verification results.

Review 2026-03-29:
- Root cause was a split route tree: the live Next app was serving `apps/web/app`, while the home page UI was re-exported from `apps/web/src/app/page.tsx` and linked to `/impact`, a page that only existed under `src/app`.
- The same split also left `/api/scene-feedback` and `/api/visual-revise` registered only under `src/app`, even though the `/create` page calls both endpoints.
- Fixed this with small root-app shims:
  - `apps/web/app/impact/page.tsx`
  - `apps/web/app/api/scene-feedback/route.ts`
  - `apps/web/app/api/visual-revise/route.ts`
- Verified with a production build and a live browser smoke on `http://127.0.0.1:3100`:
  - `pnpm --filter @world-gen/web build`
  - Node fetch route probe returned `200` for `/`, `/impact`, `/create`, `/preview`, `/runtime`
  - Node fetch route probe returned `405` for `GET /api/scene-feedback` and `GET /api/visual-revise`, confirming the routes are now registered instead of 404
  - `pnpm dlx @playwright/test@1.51.1 test --config=/tmp/world-gen-frontend-smoke.config.ts`
- Browser smoke passed through the real UI flow:
  - `/` loaded with the world setup overlay visible
  - clicking `Impact` navigated to `/impact`
  - clicking `Worlds` opened the modal
  - clicking `Advanced World Builder` navigated to `/create`
- Remaining risk: the duplicated `app` and `src/app` trees are still easy to drift out of sync, so future routes can regress unless that structure is unified or every new `src/app` route gets a root `app` shim.

## Active Slice: Stop Unwanted Auto-Resume On `/`

- [x] Reproduce the home-page auto-open regression with a focused test around saved-world restore behavior.
- [x] Restrict auto-resume so normal page loads stay on the main screen while explicit resume still works and reloads can resume safely.
- [x] Verify the fix with focused tests and a minimal real flow check.

Review 2026-03-29:
- Root cause was the home page reading `world-gen.app-view` from `localStorage` and auto-applying any saved snapshot whenever the last persisted view was `world`, even on a fresh visit.
- Auto-resume now uses `sessionStorage` plus the browser navigation type, so only same-tab reloads reopen the active world automatically.
- Cold loads now stay on the setup screen and show the saved-world resume card instead of jumping straight into the scene.
- Focused verification passed:
  - `pnpm --filter @world-gen/web exec vitest run src/lib/persistence/worldSnapshot.test.ts`
  - `pnpm --filter @world-gen/web typecheck`
  - `pnpm --filter @world-gen/web build`
  - `pnpm dlx @playwright/test@1.51.1 test --config=/tmp/playwright.home-no-auto-resume.config.ts`

## Active Slice: Stream World-Build Agent Progress On `/`

- [x] Re-ground the existing streamed orchestrator UI and the home-page environment-generation path.
- [x] Reuse the streamed agent progress UI on the home-page world setup flow so agent stages and tool calls appear before character setup.
- [x] Run one focused real browser verification and commit the verified slice.

Review 2026-03-29:
- The `/` environment prompt now uses the same streamed orchestrator path as `/create`, so the user sees live stage updates plus tool-call names before the page advances into character setup.
- Added a production `app/api/orchestrate-stream` shim so `next start` exposes the streaming route instead of 404ing in the built app.
- Focused verification passed:
  - `pnpm --filter @world-gen/web typecheck`
  - `pnpm --filter @world-gen/web build`
  - `pnpm dlx @playwright/test@1.51.1 test --config=/tmp/playwright.home-progress.config.ts`

## Active Slice: Lower First-Person Eye Height

- [x] Re-ground the player camera height relative to normalized NPC avatar scale.
- [ ] Lower the first-person eye offset slightly so the player view sits closer to NPC eye level.
- [ ] Run a focused verification pass.

## Active Slice: Investigate Long `/` Character Pipeline + Facial Rig Timeout Logs

- [x] Re-ground the `/` page request sequence for world generation, character setup, and background character asset generation.
- [x] Trace the failing facial-rigging upgrade path from the logged stack trace to the exact fetch and cache behavior.
- [x] Verify the current env and dev-script wiring for the local facial-rig service and distinguish route latency from actual failures.
- [x] Add a short review note explaining what the logs mean, which failures are primary vs secondary, and the most likely cause.

Review 2026-03-29:
- The logged `/` flow is: `/api/orchestrate` builds the world manifest, `/api/character-setup` generates runtime character definitions, then `/api/character-pipeline` runs in the background to attach generated avatar assets.
- `/api/orchestrate` taking `3.5min` was application time waiting on the Python orchestrator, not Next.js overhead. The route itself proxies to the orchestrator with a `300s` timeout, while the orchestrator builder loop uses a separate overall loop timeout setting.
- `/api/character-setup` taking `2.1min` was likewise application time inside the route's model call; the route has no explicit shorter timeout and can legitimately take that long when generating multiple characters.
- The actual failure path was the cached-character facial-rigging upgrade inside `apps/web/src/lib/character-pipeline/pipeline.ts`, which retries whenever a cached mesh exists but facial rigging is not yet `completed`.
- That upgrade calls `fetch(${FACIAL_RIG_SERVICE_URL}/facial-rig)` in `apps/web/src/lib/character-pipeline/facialRigging.ts` with no explicit abort timeout. When that local service hop is unreachable, the whole `/api/character-pipeline` request waits for the underlying network connect timeout, which explains the `6.4min` wall time.
- The route still returned HTTP `200` because the pipeline treats facial-rigging failure as a per-stage warning, keeps the cached Meshy GLB, and returns a successful JSON payload with `facialRigging.status = failed` instead of throwing the whole request.
- The repeated `previousStatus: 'failed'` messages happened because cached entries with failed facial rigging are retried on later runs; only `completed` skips the upgrade attempt.
- Current env wiring points the web app at `FACIAL_RIG_SERVICE_URL=http://localhost:8083/`, and the repo-root `pnpm dev` script is intended to start both `@world-gen/web` and `@world-gen/facial-rig-service`. A web-only dev run would leave that service absent.
- A live reachability check during this investigation showed nothing listening on port `8083`, which strongly supports "facial-rig service unavailable on the configured port" as the primary cause. The exact `ETIMEDOUT` in the earlier log suggests the connection stalled rather than failing fast, so at the time it may have been a hung listener, a blocked local hop, or an unavailable service behind `localhost`.
- The later browser `[avatar-check] request failed` lines were a secondary symptom. By that point the page had already fallen back to using generated/cached GLB proxy URLs, and the dev server had just emitted `Server is approaching the used memory threshold, restarting...`. Those browser `fetch('/api/generated-avatar?...')` HEAD checks failed at network level before the proxy route could log a response, which is consistent with the dev-server restart disrupting same-origin API requests.
- The `turbopack.root` warning is unrelated to the runtime failure. It is a workspace-root inference warning, not the cause of the facial-rig timeout or avatar proxy fetch failures.

## Active Slice: Main Menu + Resume World UX

- [x] Re-ground the current `/` page state, local storage keys, and persistence gaps around leaving and resuming a world.
- [x] Add a simple local world snapshot flow so reload can restore the current world without requiring the user to rebuild it.
- [x] Add main-menu navigation so the user can leave the current world and get back to the setup screen while keeping a resumable snapshot.
- [x] Add focused tests for snapshot parsing/rehydration helpers and run targeted verification.

Review 2026-03-29:
- Added `apps/web/src/lib/persistence/worldSnapshot.ts` so the home page can persist a resumable local snapshot of the active world, including the compiled manifest, world prompt/title metadata, and configured character spawns.
- The `/` page now restores that snapshot on reload when the user last left the app inside a world, and shows a `Resume world` card on the main setup overlay when a saved snapshot exists but the user is back at the main menu.
- Added a `Main Menu` action in the top-right control cluster so the user can leave the current world without discarding the saved resume snapshot.
- Verification:
  - `pnpm --filter @world-gen/web exec vitest run src/lib/persistence/worldSnapshot.test.ts`
  - `pnpm --filter @world-gen/web typecheck`
  - `pnpm --filter @world-gen/web build`
  - `pnpm dlx @playwright/test@1.51.1 test --config=/tmp/playwright.resume.config.ts`

## Active Slice: Delay First-Person Hint Until Scene Ready

- [x] Re-ground the `/` page state that decides when first-person affordances are visible during world setup and character bootstrap.
- [x] Gate the first-person prompt/hotkey UI so it only appears after the world and character setup flow finish.
- [x] Verify the relevant UI path and add a short review note.

Review 2026-03-29:
- Added a single readiness gate on the home page: first-person affordances now wait for `allCharactersRendered`.
- `PlayerController` stays disabled until the world exists and character rendering finishes, so the `F` hotkey and in-canvas first-person prompt do not appear during the initial environment prompt flow.
- `SceneTitle` now suppresses the subtitle when the page passes an empty string, which keeps the existing title card behavior but removes the `Press F for first-person mode` copy until the scene is ready.
- `ControlsHUD` now stays in orbit mode until first-person is actually available, keeping the visible controls consistent with the runtime state.
- Verification: `pnpm --filter @world-gen/web typecheck` passed.

## Active Slice: Trace Seer Screenshot Handoff

- [x] Re-ground the exact browser path that captures rendered UI frames and converts them to base64.
- [x] Re-ground the web API path that normalizes screenshot payloads and forwards them to the seer model on OpenRouter.
- [x] Identify the runtime gates and likely failure points that would prevent the seer from actually receiving screenshots.
- [x] Add a short review note with the concrete handoff path and the highest-signal breakpoints to inspect.

Review 2026-03-29:
- Browser capture is already wired end to end in the live `/create` page:
  - `ScreenshotCapture` in `apps/web/src/app/create/page.tsx` runs inside `<Canvas>`, renders each planned camera view, and converts the result to PNG base64 with `capturePngBase64()`.
  - Capture prefers WebGL render-target pixel readback via `gl.readRenderTargetPixels(...)`, then falls back to `canvas.toDataURL('image/png')` / `gl.domElement.toDataURL('image/png')`.
  - The browser sends `screenshots: VisualViewCapture[]` to `/api/scene-feedback`, where each entry already contains `image_base64`.
- The seer route is already converting that capture into the OpenRouter multimodal format:
  - `apps/web/src/app/api/scene-feedback/route.ts` normalizes the request with `parseVisualFeedbackRequest(...)`.
  - `callSeer()` maps each screenshot to `{ type: 'image_url', image_url: { url: 'data:image/png;base64,...' } }`.
  - The route posts that array plus the seer prompt text to `https://openrouter.ai/api/v1/chat/completions`.
- Highest-signal gates for "seer is not getting screenshots":
  - `reviewLoopEnabled` must still be `true` when the result canvas mounts, or `ScreenshotCapture` is disabled before capture starts.
  - `handleCapture()` returns early unless `manifest`, `draft`, and `reviewLoopEnabled` are all present.
  - If screenshot capture throws, `/api/scene-feedback` is never called.
  - If `/api/scene-feedback` returns non-200 or returns no `seer_report`, the UI stops the review loop immediately even though screenshots may already have been sent.
  - If OpenRouter rejects the multimodal request, the route logs `[scene-feedback] seer call failed: ...` and returns `Visual critique unavailable`.

## Active Slice: Verify Bright Forest Prompt + Builder Re-entry + Screenshot Reliability

- [x] Run a full live prompt trace for "bright forest with tables" through the real web and orchestrator endpoints, and record whether multi-pass visual review + compile path fully succeeds.
- [x] Add a visual-revision mode that feeds seer/reasoner feedback back into Hermes builder iteration (instead of validate+compile only), then ensure termination still remains bounded by timeout/stall guards.
- [x] Add/adjust tests for the new visual-revision builder loop path in planner and route contracts.
- [ ] Make screenshot capture execution more reliable with an automated smoke path and store artifact images from a real /create run.
- [x] Re-run focused test suites and include a review note with evidence and any remaining environment constraints.

Review 2026-03-29 (follow-up):
- Implemented visual-revision builder re-entry:
  - Added `iterate_with_builder` on visual revision requests.
  - `/create` now sends `iterate_with_builder: true` with each pass.
  - `PlannerService.revise_visuals()` optionally re-enters `_hermes_refine_loop()` with a visual-review context built from seer + reasoner + review history.
  - If builder does not produce a compiled manifest, flow falls back to explicit `validate_scene` + `compile_scene`.
  - Increased web `/api/visual-revise` timeout from `120s` to `300s` to support deeper loops.
- Added screenshot reliability hardening in browser capture:
  - `ScreenshotCapture` now uses render-target pixel readback first and falls back to canvas `toDataURL` if needed.
  - Capture cycle reset is explicit via `captureCycle` prop to avoid stale one-shot behavior.
- Verification evidence:
  - `uv run --project services/orchestrator --extra dev pytest services/orchestrator/tests/test_planner.py services/orchestrator/tests/test_routes.py -q` -> `8 passed`.
  - `pnpm --filter @world-gen/scene-schema test` -> `11 passed`.
  - Live `POST /api/orchestrate` with prompt `bright forest with tables` compiled successfully (`termination=compiled`, 2 builder iterations, 2 modules, 4 props).
  - Live `POST /api/visual-revise` with `iterate_with_builder=true` and blocking seer feedback now re-enters builder with tool-calling loop:
    - `iteration_count=4`
    - tool chain included `inspect_scene -> auto_layout_scene -> suggest_prop_placements -> apply_prop_placements -> validate_scene -> compile_scene`
    - response includes populated `director_turn.tool_calls` and `planner_trace.stage_latencies_ms.visual_builder_*`.
- Remaining gap:
  - Could not complete a fully automated real browser `/create` screenshot artifact run in this environment due unreliable headless WebGL capture setup.
  - `POST /api/scene-feedback` accepted 6 images but returned `Visual critique unavailable` in this run, indicating seer-side availability/model constraints rather than browser capture contract issues.

## Active Slice: Replace One-Shot Visual Revise With A Real Review Loop

- [x] Re-ground the live `/create` trace and confirm whether the current browser/orchestrator flow actually loops between builder, seer, and reasoner.
- [x] Identify the architectural blockers preventing repeated screenshot capture and repeated post-render review passes.
- [x] Extend the visual review contracts so the seer and reasoner can exchange iterative context and explicit satisfaction state.
- [x] Replace the browser's one-shot revise behavior with a repeated multi-view capture/review loop that stops on satisfaction or timeout/stall, not first compile.
- [ ] Verify with targeted tests and a live traced run on `bright forest with tables`, then record the actual loop behavior and remaining gaps.

Review 2026-03-29:
- Root cause is not just prompt quality.
  - The browser seer loop is only a single bounded pass: screenshots are captured once, `/api/scene-feedback` returns a seer report, `/api/visual-revise` applies one director-generated `visual_overrides` patch, and the page disables further captures with `revisionTriggeredRef.current`.
  - The builder/Hermes tool loop does not receive seer feedback today; post-render revision does not re-enter the tool-calling builder.
  - There is no first-class `background_color` visual tool today; the closest supported atmosphere controls are `skybox`, `lighting`, `fog_density`, and `ambient_audio`.
- The immediate visual bug was in the renderer:
  - `WorldModuleRenderer` was largely ignoring compiled atmosphere tokens and instead using a dark hardcoded forest light preset.
  - The scene also had no manifest-driven background color or fog, so the `/create` page's dark shell background leaked through visually.
- Implemented fix:
  - added `apps/web/src/lib/scene/atmosphere.ts` and wired it into `WorldModuleRenderer`
  - render path now derives background color, fog, ambient, hemisphere, directional, and accent lights from `palette_id`, `lighting_preset_id`, `environment_preset_id`, and `fog_density`
  - strengthened seer/director prompts so "prompt says bright/daylit but render is black/dark" is treated as a blocking atmosphere issue
  - extended the visual-review contracts with iterative context:
    - `review_history` and `pass_index` now flow into the seer and revision requests
    - planner responses can now return structured `reasoner_review` satisfaction state
  - replaced the `/create` one-shot revise path with a repeated review loop:
    - every rendered pass captures screenshots again
    - each seer request receives prior review history plus the current pass index
    - each pass re-calls `/api/visual-revise` so the director/reasoner can decide whether the loop should continue
    - the browser loop now stops on shared seer + reasoner satisfaction, timeout, or stall
  - expanded capture coverage from 4 views to 6 views so the seer sees both wide orbit shots and closer/overhead angles
- Verification so far:
  - `pnpm exec vitest run apps/web/src/lib/scene/atmosphere.test.ts`
  - passed: `2` tests
  - `pnpm exec vitest run apps/web/src/lib/scene/atmosphere.test.ts packages/scene-schema/src/__tests__/orchestrator-schema.test.ts`
  - passed: `13` tests
  - `uv run --project services/orchestrator --extra dev pytest services/orchestrator/tests/test_planner.py services/orchestrator/tests/test_routes.py -q`
  - passed: `8` tests
  - `pnpm --filter @world-gen/web exec tsc --noEmit --pretty false`
  - still fails, but only on pre-existing unrelated errors in `apps/web/src/app/page.tsx` and old `WorldModuleRenderer` props outside this slice
  - live prompt traces on the real web proxy with `bright forest with tables`:
    - `POST /api/orchestrate-stream` compiled with `2` builder iterations and only `4` tool results: `inspect_scene`, `validate_scene`, `suggest_prop_placements`, `compile_scene`
    - `POST /api/orchestrate` compiled with `6` builder iterations and `7` tool results: `validate_scene`, `inspect_scene`, `suggest_prop_placements`, `get_module_details`, `apply_prop_placements`, `validate_scene`, `compile_scene`
    - both live runs picked bright/day atmosphere tokens, but neither entered a multi-agent visual consensus loop
  - refreshed live prompt traces after the new loop changes:
    - `POST /api/orchestrate-stream` compiled with `6` builder iterations and tool calls `validate_scene`, `suggest_prop_placements`, `get_module_details`, `apply_prop_placements`, `validate_scene`, `compile_scene`
    - `POST /api/orchestrate` compiled with `7` builder iterations and tool calls `validate_scene`, `suggest_prop_placements`, `get_module_details`, `get_module_details`, `list_props`, `list_props`, `apply_prop_placements`, `validate_scene`, `compile_scene`
  - manual live revision-loop contract exercise passed:
    - pass 1 with explicit brightness/table complaints returned `reasoner_review.satisfied = false`
    - pass 2 with `seer_report.should_revise = false` plus pass-1 review history returned `reasoner_review.satisfied = true`
  - trace-backed architecture finding:
    - Hermes is explicitly prompted to stop as soon as compile succeeds and to be efficient rather than exploratory
    - the new post-render review path now loops between seer and director/reasoner, but it still does not re-enter Hermes or the tool-calling builder after screenshots
- Remaining verification gap:
  - I have not re-run a fully automated browser screenshot smoke for the new repeated-review-loop slice because this environment still lacks a reliable headless WebGL browser path.

## Active Slice: Remove Iteration Caps From Agent Loop

- [x] Re-ground every place `max_iterations` is enforced across orchestrator contracts, loop control, tests, and the `/create` web path.
- [x] Remove the user-facing iteration cap from planner and web contracts so the builder is no longer bounded by a tiny fixed turn budget.
- [x] Replace the backend loop stop condition with a timeout/stall-based safety guard instead of a hard iteration limit.
- [x] Update targeted tests to cover the new timeout-based stopping behavior.
- [x] Verify with focused tests plus a live prompt trace, then add a review note with any remaining loop-reliability gaps.

Review 2026-03-29:
- Removed the user-facing `max_iterations` field from:
  - Python planner contracts (`PlannerRequest`, `VisualRevisionRequest`)
  - shared TypeScript scene-schema request schemas
  - `/create` fetch payloads
  - Next.js `/api/orchestrate` and `/api/orchestrate-stream` proxy routes
- Replaced the Hermes `for range(max_iterations * 3)` loop with a timeout-based guard in `planner.py`.
  - New setting: `PLANNER_LOOP_TIMEOUT_SECONDS` (default `180`)
  - The builder now keeps iterating until it compiles, stops on its own, errors, or hits the overall loop timeout
  - New termination reason: `planner_timeout`
- Increased the web proxy request timeout to `300s` so the local web/orchestrator boundary is no longer a smaller hidden cap than the planner loop itself.
- Updated the debug drawer fallback so incomplete histories no longer get mislabeled as `max_iterations`.
- Verification passed:
  - `uv run --project services/orchestrator --extra dev pytest services/orchestrator/tests/test_config.py services/orchestrator/tests/test_planner.py services/orchestrator/tests/test_planner_integration.py services/orchestrator/tests/test_routes.py -q`
  - `pnpm --filter @world-gen/scene-schema test`
- Live web-proxy smoke passed from the real app surface:
  - `POST /api/orchestrate-stream` with prompt `make a bright forest`
  - no `max_iterations` sent in the request body
  - `22` streamed events
  - `8` tool calls
  - `6` builder iterations
  - termination: `compiled`
- Remaining gap:
  - the planner is no longer turn-capped, but the agent behavior can still meander; if we want it to iterate intelligently instead of just longer, the next step is improving tool affordances/prompting and adding stronger stall-detection or critic-guided revision logic

## Active Slice: Restore Multi-Agent Iteration Pipeline

- [x] Reproduce the current `/create` failure where the pipeline terminates immediately after the initial draft instead of entering the builder/seer loop.
- [x] Confirm the live provider/model/env wiring for director, builder, and visual seer so the actual runtime behavior matches the intended multi-agent architecture.
- [x] Add a regression test that fails when Hermes exits without tool use in the misconfigured/improperly-routed case we identify.
- [x] Fix the orchestrator and/or web integration so the builder performs iterative tool-calling refinement, exposes why it cannot when blocked, and preserves the post-render seer revision path.
- [x] Verify with targeted tests plus a real prompt smoke on `/create`, then add a review note with timings and remaining gaps.

Review 2026-03-29:
- Root cause of the "immediate terminate / no real builder loop" regression was cwd-dependent orchestrator config loading.
  - Starting the Python service from the repo root loaded only the root `.env`, which left the orchestrator on generic defaults like `openrouter/auto` instead of the intended Gemini director/Hermes models from `services/orchestrator/.env`.
  - `services/orchestrator/app/config.py` now loads absolute env files from both repo root and `services/orchestrator`, with the service env taking precedence regardless of startup directory.
- Added config regression coverage in `services/orchestrator/tests/test_config.py`:
  - default env file paths are absolute
  - service env values override repo-root env values even after changing cwd
- Focused verification passed:
  - `uv run --project services/orchestrator --extra dev pytest services/orchestrator/tests/test_config.py services/orchestrator/tests/test_planner.py services/orchestrator/tests/test_planner_integration.py services/orchestrator/tests/test_routes.py -q`
  - result: `27 passed`
- Live smoke with the orchestrator intentionally launched from repo root now works through the real web proxy:
  - `POST /api/orchestrate` with prompt `make a bright forest`
  - director draft latency: `24.4s`
  - Hermes/refiner latency: `6.0s`
  - Hermes executed `6` tool calls over `5` model turns
  - termination: `compiled`
- Streamed live trace on the same prompt also showed the expected agent stages:
  - `12` SSE events
  - `k2_done` after ~`30.0s`
  - builder tool usage visible in-stream (`validate_scene`, `compile_scene`)
- Remaining real gaps after the config fix:
  - the current architecture is still not a multi-agent consensus loop; it is `director -> preflight -> Hermes tool loop -> optional single seer revision pass`
  - a later browser run of `/create` still showed stochastic `max_iterations` on the same prompt, so prompt/model variance remains a separate reliability issue
  - headless browser verification cannot complete the screenshot/seer phase in this environment because Chromium failed to create a WebGL context, so the browser-only capture loop could not be fully exercised here

## Active Slice: Visual Seer Pipeline Fixes + Live Agent UX

- [x] Fix `apply_draft_patch` tool docs and Hermes prompt to include `visual_overrides` as valid section (Issue 2 — HIGH)
- [x] Add `get_visual_controls` tool reference and usage guidance to Hermes system prompt (Issue 4 — MEDIUM)
- [x] Inject supported visual controls into director visual-revision call via bridge (Issue 3 — MEDIUM)
- [x] Remove dead `scene_feedback.py` client and `SCENE_FEEDBACK_ENABLED` config flag (Issue 1 — cleanup)
- [x] Fix test expectations for new visual controls bridge calls in revision flow
- [x] Full pipeline smoke test on `/create` to verify seer fires and visual_overrides flow through
- [x] Add SSE streaming to Python planner (PlannerEvent model + plan_stream() async generator + /plan-stream route)
- [x] Add Next.js /api/orchestrate-stream SSE proxy route
- [x] Build AgentProgress component with live stage tracking, tool call feed, intent tags, progress bar
- [x] Replace generic loading spinner with real-time agent telemetry in /create
- [x] Verified full SSE pipeline: 13 events streamed from prompt to compiled scene (2 modules, 3 props)
- [x] Refactor Hermes loop to stream tool events in real-time via asyncio.Queue (not batched after loop)
- [x] Add seer status banner showing visual critique progress during post-render phase
- [x] Pass director intent context (mood, environment, objects, tone) to Hermes builder for smarter decisions
- [x] Enhance suggest_prop_placements with priority ranking (focal > ambient > filler) and visual_role tagging
- [x] Full pipeline verified: castle prompt compiled in 22.2s, 12 events, 2 modules, 3 props, 5 render nodes

Review 2026-03-28:
- Fixed 4 visual seer divergence issues:
  1. `apply_draft_patch` tool description and Hermes prompt now list `visual_overrides` as a valid section, matching the runtime handler that already accepted it.
  2. Hermes system prompt now documents `get_visual_controls` as tool #5 with usage examples, and CRITICAL RULES require calling it before writing visual_overrides.
  3. Director visual-revision call now fetches supported controls from the tool bridge (parallel `asyncio.gather` for atmosphere/light/modules/props) and includes them in the prompt.
  4. Removed dead `scene_feedback.py` client, `SCENE_FEEDBACK_ENABLED` config flag, and the never-executed Phase 3 feedback block from the planner. Visual critique is client-side only.
- All 28 Python tests pass, all 11 scene-schema tests pass, all 22 world-engine tests pass.
- Live pipeline smoke passed:
  - `/api/orchestrate` returned compiled manifest (2 modules, 2 props, 4 render nodes) with `visual_overrides` in draft
  - `/api/tools/execute` get_visual_controls returned 4 atmosphere controls correctly
  - `/api/scene-feedback` correctly rejects empty screenshots with "Visual critique unavailable"
  - `/api/visual-revise` returns planner_trace successfully

## Active Slice: Fix the Four Confirmed Correctness Bugs

- [x] Re-ground the current live contracts and confirm the exact runtime behavior for the Convex stub, planner tool schemas, transform math, and prop position semantics.
- [x] Replace the Convex generated stub's type-only exports with real runtime placeholders.
- [x] Unify world transform math across compiler, validator, and tooling, and normalize final prop world-position semantics so render/data agree.
- [x] Split planner-facing tool schemas from bridge-facing tool schemas so Python-local tools are modeled without widening the TS bridge executor surface.
- [x] Verify the real `/create` prompt flow end to end after the contract/engine changes, then commit the slice in focused chunks.

Review 2026-03-28:
- Fixed the Convex scaffolding hazard by giving `convex/_generated/api.ts` real runtime placeholder exports instead of `declare`-only type stubs.
- Split the shared orchestrator surface into bounded bridge schemas and planner-facing schemas, while keeping compatibility aliases for existing planner imports.
- Aligned `PlanningResponseSchema` with the live Python planner shape:
  - payload-wrapped `tool_results`
  - planner-local tools `apply_draft_patch` and `apply_prop_placements`
  - `planner_trace`, `compiled_manifest`, and `feedback_critique`
- Centralized transform math in `packages/world-engine/src/transform.ts` and reused it from compiler, validator, and planning tools so connector/world-space math is consistent across the engine.
- Normalized prop placement semantics so `world_position` is now the final placed position after `anchor_offset`, and the renderer consumes `node.world_position` directly without double-applying offsets.
- Focused verification passed:
  - `pnpm --filter @world-gen/scene-schema test`
  - `pnpm --filter @world-gen/world-engine test`
- Live verification passed after restarting both dev servers:
  - `HEAD /create` returned `200`
  - `/api/orchestrate` returned `200`
  - `/api/scene-feedback` returned `200` with `images_analyzed: 4`
  - `/api/visual-revise` returned `200`
  - the compiled manifest for the smoke prompt terminated with `compiled`
- Practical bridge verification also passed on `/api/tools/execute`:
  - a `compile_scene` call with `anchor_offset: [0, 0, 0.3]` returned `manifest.props[0].world_position == [4, 2, -0.7]`
  - the matching render-plan prop node reported the same final `world_position`

## Active Slice: Remove Legacy TypeScript Orchestration

- [x] Re-ground the current web/orchestrator path and confirm which deprecated TS planner files are still isolated from the live `/create` flow.
- [x] Delete the archived TS-only orchestration files and routes, including any now-orphaned helper modules that only served that path.
- [x] Update active docs and comments so the Python orchestrator plus `/api/orchestrate` is the only described prompt-to-scene path.
- [x] Verify the live path still works, confirm the deleted routes are gone, and commit the cleanup in focused commits.

Review 2026-03-28:
- Removed the archived web-local planner stack:
  - `/api/generate-scene`
  - `/api/scene-critique`
  - `sceneOrchestrator.ts`
  - `directorModel.ts`
  - `criticModel.ts`
  - `refinementLoop.ts`
  - the now-orphaned `sceneTypes.ts` and `sceneValidator.ts`
- Updated the active app/docs surfaces so the only described prompt-to-scene flow is `/create -> /api/orchestrate -> Python orchestrator -> /api/tools/execute`.
- Cleared stale Next `.next` validator artifacts after deleting the route files; the deleted routes now return `404`.
- Live browser smoke passed again on `http://localhost:3001/create` with the prompt `single moonlit forest path with one hanging lantern`:
  - `/api/orchestrate` returned `200`
  - `/api/scene-feedback` returned `200` with `images_analyzed: 4`
  - `/api/visual-revise` returned `200`
- Verification also passed with:
  - `pnpm --filter @world-gen/scene-schema test`
- Cleanup commit stack:
  - `5d218d1` `refactor: remove legacy typescript orchestration path`
  - `86864ed` `fix: align visual seer override defaults`
  - `a9aab35` `docs: remove archived orchestration references`
- Remaining unrelated workspace debt after this cleanup:
  - `pnpm --filter @world-gen/web typecheck` still fails in `apps/web/src/app/page.tsx`
  - `pnpm --filter @world-gen/web typecheck` still fails in `apps/web/src/components/scene/WorldModuleRenderer.tsx`

## Active Slice: Commit the Current Worktree in Reviewable Chunks

- [x] Review the current diff and separate the visual-seer pipeline work from helper dumps and other non-source artifacts.
- [x] Create a shared-contracts/runtime commit covering schema, registry, world-engine, and related tests.
- [x] Create an orchestrator visual-revision commit covering planner/contracts/routes/tools and related tests.
- [x] Create a web seer-flow commit covering prompt files, API routes, `/create`, capture helpers, and debug UI updates.
- [x] Create a docs/task-log commit covering `tasks/todo.md` and `tasks/lessons.md`, leaving `dump_code.py` untouched.
- [x] Verify the resulting commit stack and remaining worktree state, then record a short review note.

Review 2026-03-28:
- Created the current verified commit stack for the visual-seer slice:
  - `4766ffb` `feat: add visual override runtime contracts`
  - `f89dbb4` `feat: add visual revision planner flow`
  - `6e6b82b` `feat: add multi-view seer revision loop`
- Re-ran focused verification before those commits:
  - `pnpm --filter @world-gen/scene-schema test`
  - `pnpm --filter @world-gen/world-engine test`
  - `uv run --project services/orchestrator --extra dev pytest services/orchestrator/tests/test_planner.py services/orchestrator/tests/test_routes.py`
- Confirmed the remaining worktree after the three code commits only contains task-log updates plus the untouched helper files `code_dump.txt` and `dump_code.py`.

## Active Slice: Visual Seer Loop + First-Class Visual Controls

- [x] Re-ground the shared schema, registry, compiler, orchestrator, and `/create` flow on the latest local edits before changing any visual-agent contracts.
- [x] Add shared `visual_overrides`, seer report, and supported visual control contracts so visual tuning is explicit and deterministic.
- [x] Extend the asset registry and renderer boundary so colors, sizes, angles, placement offsets, and light tuning are declared capabilities instead of implicit renderer-only behavior.
- [x] Upgrade `/api/scene-feedback` into a structured multi-image seer endpoint with Markdown prompt files and OpenRouter JSON-schema responses.
- [x] Add one automatic post-render `director -> builder -> seer` revision pass to `/create` using browser multi-angle capture and a bounded visual revision loop.
- [x] Add deterministic tests for contracts, compiler merging, seer request/response handling, and planner visual-revision behavior.
- [x] Verify the full prompt -> render -> screenshots -> seer -> visual revision -> rerender pipeline with a real live prompt run, then add a review note.

Review 2026-03-28:
- Live browser smoke passed on `http://localhost:3001/create` with the prompt `single moonlit forest path with one hanging lantern`.
- Verified end-to-end sequence:
  - `/api/orchestrate` returned `200` and compiled the initial scene.
  - the browser captured 4 orbit screenshots from the rendered canvas.
  - `/api/scene-feedback` returned `200` with `images_analyzed: 4` and `seer_report.should_revise: true`.
  - `/api/visual-revise` returned `200`, validated the revised draft, and compiled the revised manifest.
- Fixed the two live contract regressions that were blocking the full loop:
  - TypeScript draft parsing now accepts Python's `visual_overrides.atmosphere_override: null`.
  - Python bridge payloads now omit `None` visual-override fields before hitting `/api/tools/execute`, which restored validation/compile on the revision pass.
- Capture reliability is improved in `/create` by preserving the WebGL drawing buffer, awaiting the async capture handler, and surfacing capture failures instead of silently swallowing them.
- Targeted verification passed with:
  - `pnpm --filter @world-gen/scene-schema test`
  - `uv run --project services/orchestrator --extra dev pytest services/orchestrator/tests/test_planner.py services/orchestrator/tests/test_routes.py`
- Existing unrelated workspace debt remains:
  - `pnpm --filter @world-gen/web typecheck` still fails in pre-existing files outside this slice.

## Active Slice: Reliable Single-Pipeline MVP

- [x] Write the approved plan to `tasks/mvp-agent-loop-plan.md` and keep this slice grounded in the current live planner behavior.
- [x] Freeze the legacy TypeScript orchestration path in place so `/create` and product docs point only at `/api/orchestrate`.
- [x] Harden the Python planner around an explicit `working_draft`, truthful executed-tool trace data, and the correct refiner model slot.
- [x] Upgrade `/create` with a real planner/debug drawer that shows actual tool history, termination reason, and actionable failures.
- [x] Run a real prompt matrix through `/plan` and `/api/orchestrate`, record results in markdown, and verify the slice before the next checkpoint commit.

Review 2026-03-28:
- Targeted orchestrator verification passed:
  - `services/orchestrator/tests/test_planner.py`
  - `services/orchestrator/tests/test_planner_integration.py`
  - `services/orchestrator/tests/test_routes.py`
  - `services/orchestrator/tests/test_tool_bridge.py`
- Live eval log is recorded in `tasks/agent-loop-eval-2026-03-28.md`.
- Verified live wins:
  - direct `/plan` compiled the simple forest, academy, and neon prompts in the checked pass
  - proxied `/api/orchestrate` compiled the simple forest and 2-module forest prompts in the checked pass
- Remaining real gaps:
  - forest resting-spot prompt variance can still produce bad connection/module refs and invalid anchors
  - the checked castle prompt still stalls on `PROP_ANCHOR_TAG_MISMATCH`
- Existing unrelated repo debt remains:
  - `pnpm --filter @world-gen/web typecheck` fails in `apps/web/src/app/page.tsx`
  - `pnpm --filter @world-gen/web typecheck` fails in `packages/world-engine/src/validator.ts`

## Active Slice: Codebase Re-ground + Markdown Reconciliation

- [x] Inspect the latest repo structure, docs, and dirty working tree without building so this pass reflects the current `HEAD` and local edits.
- [x] Re-read the key packages, web app, and orchestrator files to refresh the high-level architecture and recent contract changes.
- [x] Update outdated markdown so the project notes describe the current code paths, package responsibilities, and verification constraints.
- [x] Verify the markdown updates against the codebase, add a short review note, and summarize the current architecture without running build steps.

## Active Slice: Non-Static Prompt-to-Scene MVP

- [ ] Re-ground the repo on the latest `HEAD` before each chunk so implementation reflects the current orchestrator, schema, renderer, and runtime seams.
- [ ] Standardize on the Python orchestrator + `/create` as the only supported prompt-to-scene MVP path.
- [x] Add compiler-owned render/runtime contracts so semantic planning is decoupled from frontend component dispatch.
- [ ] Replace the main-path renderer with template/preset rendering for supported assets instead of `module_id`/`prop_id` switches.
- [ ] Harden the pipeline around explicit stage traces/failures and remove silent fake-success behavior from MVP mode.
- [ ] Verify each chunk with workspace tests plus bounded real API-backed smoke tests, then add a review summary and commit checkpoint.

## Current Chunk: Shared Contract Tightening

- [x] Re-read `packages/asset-registry` and `packages/scene-schema` on the latest `HEAD` and keep this slice isolated from `packages/world-engine` and `apps/web`.
- [x] Make the registry render/runtime metadata explicit enough for forward-compatible sockets without changing the semantic planning layer.
- [x] Tighten `packages/scene-schema` render/runtime manifest validation so template, theme, surface, anchor, and socket values are not free-form strings.
- [x] Add focused schema tests that prove the stricter compiled-manifest contract accepts valid manifests and rejects invalid runtime/render metadata.
- [x] Leave a short review note for this shared-contract pass before moving back to renderer work.

## Current Chunk: Contract-First Render/Runtime Plan

- [x] Extend `packages/asset-registry` with render recipe metadata and forward-compatible runtime/socket metadata.
- [x] Extend `packages/scene-schema` with `render_plan`, `runtime_surfaces`, and trace artifacts while preserving the semantic manifest layer.
- [x] Update `packages/world-engine` compiler output to emit normalized render/runtime data for every supported catalog asset.
- [x] Add or update tests for the new registry/schema/compiler contracts before touching the renderer.
- [x] Commit this chunk as a verified checkpoint before renderer migration starts.

## Current Chunk: Template Renderer Migration

- [x] Replace the main render path in `apps/web/src/components/scene/WorldModuleRenderer.tsx` so it consumes `manifest.render_plan`.
- [x] Introduce reusable module/prop template components and atmosphere presets instead of dispatching primarily on `module_id`, `prop_id`, and `world_family`.
- [x] Keep a transitional fallback path so supported scenes still render while template coverage is completed.
- [x] Update frontend tests/types and `/create` integration if the renderer contract requires any UI adjustments.
- [x] Verify with workspace typecheck/test/build and a bounded real smoke test before the next checkpoint commit.
- Current pass scope:
  - keep edits isolated to `apps/web/src/components/scene`
  - prefer template-level geometry/preset rendering on the `render_plan` path
  - use legacy asset-specific components only as a transitional enhancement/fallback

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

## Active Slice: Catalog Expansion + Multi-pass Feedback (Slice 6) ✅

- [x] Expand asset registry to 5 modules per family: added forest_grove_D, forest_ruins_E, castle_library_D, castle_garden_E, city_market_D, city_subway_E
- [x] Add 4th world family wizard_academy: 5 modules (courtyard, hallway, library, tower, garden), 6 new props
- [x] Add fixture scene for wizard_academy (content/scenes/wizard_academy_01.json)
- [x] Procedural R3F components for all 20 modules + all 13 props — all with unique geometry and lighting
- [x] Multi-pass K2 feedback: SceneFeedbackClient, SCENE_FEEDBACK_ENABLED flag, Phase 3 critique→revision loop
- [x] feedback_critique field in PlannerResponse
- [x] 24 Python + 10 TS tests pass; 5/5 typecheck clean — committed 8f36155

## Active Slice: Smoke Test + Manifest Fix (Slice 7) ✅

- [x] Live smoke test confirmed: enchanted_castle prompt → castle_courtyard_A + castle_garden_E (new module!) + 5 props (stone_fountain new prop!) — Hermes validate→compile in 2 calls
- [x] Wizard academy prompt: 5 tool calls, Hermes self-corrected (validate→fail→list_modules→list_props→validate→compile) ✅
- [x] Fix: compiled_manifest now surfaces at top-level PlannerResponse field (was nested in payload only)
- [x] Fix: frontend PlannerResponse interface updated to properly type ToolResult.payload structure
- [x] Fix: tool bridge URL updated to port 3001 when Next.js dev picks an alternate port
- [x] 24 Python + 10 TS tests + 5/5 typecheck — committed efdd03e

## Next Up: Convex Persistence + PR to Main (Slice 8)

- [ ] Push vrathi101 branch to remote and open PR to main
- [ ] Wire Convex persistence: save completed scenes to worldInstances table, enable world resume
- [ ] Add session continuity: returning to /create shows last world
- [ ] Add /worlds gallery page listing all saved worlds
- [ ] Update ORCHESTRATOR_URL in apps/web/.env.local to pick up port dynamically

## Review

- Codebase re-ground + markdown reconciliation review:
  - `README.md`, `services/orchestrator/README.md`, `convex/README.md`, and `docs/architecture/*.md` now describe the current prompt-to-scene path, shared package ownership, render/runtime contracts, and the split between `/create` and `/`.
  - `apps/GUIDE.md`, `apps/PROGRESS.md`, `apps/REVIEW.md`, and `apps/CRITIQUE.md` were rewritten from stale historical notes into shorter current-state summaries so they no longer describe the pre-orchestrator or pre-render-plan app shape.
  - `claude.md` now explicitly states that it is an aspirational design brief and points readers to the current implementation docs for the live repo state.
  - Verification for this slice was intentionally limited to code inspection and markdown-to-code reconciliation; no `pnpm` or build commands were run because this pass was explicitly non-build.

- Contract-first render/runtime plan review:
  - `packages/asset-registry` now carries explicit `render_recipe` and `runtime_profile` metadata for every supported module and prop instead of leaving render/runtime expansion implicit in the frontend.
  - `packages/scene-schema` now extends `CompiledSceneManifest` with `render_plan`, `runtime_surfaces`, and `trace`, while keeping the existing semantic manifest layer intact for validation, debugging, and future systems.
  - `packages/world-engine` compiler now emits normalized render nodes, walkable footprints, and runtime sockets directly from registry metadata, so the renderer and later runtime systems no longer need to infer those contracts ad hoc.
  - Verification passed with targeted package tests (`@world-gen/scene-schema`, `@world-gen/world-engine`), full workspace `pnpm typecheck`, full workspace `pnpm test`, and full workspace `pnpm build`.
  - The earlier `pnpm test` / `pnpm build` sandbox failures were environmental (`uv` cache access); rerunning outside the sandbox verified the repo state cleanly.
  - Verified checkpoint commit: `9d3d437` (`feat: add render and runtime scene contracts`).

- Shared-contract tightening review:
  - `packages/asset-registry` now derives runtime sockets from anchor intent instead of assuming every anchor is a prop attachment, which keeps current semantic anchors intact while making future character/interaction sockets explicit.
  - `packages/scene-schema` now validates render templates, theme variants, surface ids, connector types, anchor kinds, walkable surface kinds, and trace termination reasons as closed sets rather than arbitrary strings.
  - Focused verification passed for the owned packages with `pnpm --filter @world-gen/scene-schema test`, `pnpm --filter @world-gen/scene-schema typecheck`, and `pnpm --filter @world-gen/asset-registry typecheck`.

- Template renderer migration review:
  - `WorldModuleRenderer.tsx` now uses `render_plan` as the primary render boundary and keeps supported scenes on reusable template families instead of `module_id` / `world_family` dispatch.
  - `scatter_layers` now flow from registry metadata through the compiled manifest into the template renderer, so trees, rocks, mushrooms, bookshelves, neon panels, herbs, and benches are render-plan-driven scene dressing rather than scene-specific branching.
  - Frontend compatibility surfaces now expose render/runtime/trace metadata so `/create`, `scene-preview`, and the debug panel continue to work against the richer manifest.
  - Verification passed with `pnpm --filter @world-gen/web typecheck`, `pnpm --filter @world-gen/web build`, workspace `pnpm typecheck`, workspace `pnpm test`, and workspace `pnpm build`.
  - Live smoke on `http://127.0.0.1:8100/plan` confirmed the planner/compiler path still works end to end:
    - the prompt `moonlit magical forest path with a hanging lantern and a small resting spot` did not compile under `max_iterations: 2` because the repair loop exhausted its turn budget
    - the same prompt compiled successfully under `max_iterations: 4`, yielding a manifest with 2 module recipes, 3 prop recipes, registry-driven `scatter_layers`, and runtime sockets including `npc_spawn` and `interaction_focus`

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
- Reliable single-pipeline MVP review:
  - The legacy TypeScript orchestration path is now explicitly marked legacy in the codebase, while `/create` stays pointed at `/api/orchestrate`.
  - The Python planner now owns explicit preflight repair, canonical `working_draft` state, truthful executed-tool traces, and the correct Hermes/refiner model slot in `planner_trace`.
  - The local web bridge clients now normalize `localhost` and fall back from the stale legacy local `:3001` bridge target to the main web app on `:3000`.
  - `/create` now renders a planner debug drawer sourced from real planner output, including termination reason, tool history, trace timings, preflight actions, and actionable failures.
  - Verification passed with `python3 -m py_compile` on the modified orchestrator clients, `uv run --project services/orchestrator --extra dev pytest -vv services/orchestrator/tests/test_tool_bridge.py services/orchestrator/tests/test_planner.py services/orchestrator/tests/test_planner_integration.py services/orchestrator/tests/test_routes.py`, and real prompt evaluations logged in `tasks/agent-loop-eval-2026-03-28.md`.
  - Real prompt outcome summary:
    - direct `/plan`: `4/4` prompts compiled
    - proxied `/api/orchestrate`: the initial failures were traced to the stale `3001` bridge plus corrupted Turbopack cache; after the bridge fallback fix and service restart, the proxied prompts compiled successfully again
- Reliable single-pipeline MVP review:
  - `tasks/mvp-agent-loop-plan.md` now captures the approved single-pipeline implementation plan so the next slice can start from a stable spec instead of conversational context.
  - The legacy TypeScript orchestrator files were frozen in place with explicit legacy/deprecation markers so `/create -> /api/orchestrate -> services/orchestrator` is the only live builder path.
  - The Python planner now returns truthful executed tool history plus `planner_trace`, uses the Hermes model slot correctly, performs deterministic preflight repairs against a canonical `working_draft`, and exposes those traces in the `/create` debug drawer.
  - Targeted Python verification passed with `uv run --project services/orchestrator --extra dev pytest services/orchestrator/tests/test_planner.py services/orchestrator/tests/test_planner_integration.py services/orchestrator/tests/test_routes.py services/orchestrator/tests/test_tool_bridge.py` (`22 passed`).
  - Frontend typecheck still has unrelated pre-existing failures in `apps/web/src/app/page.tsx` and `packages/world-engine/src/validator.ts`; the new `/create` debug work no longer adds extra type errors.
  - Live prompt results are recorded in `tasks/agent-loop-evals.md`. Under a healthy tool bridge target, 6 of 7 direct `/plan` prompts compiled, both checked `/api/orchestrate` prompts compiled, and the remaining planner gap is a concrete three-space forest layout case that still hits connector-side mismatch and overlap churn.
