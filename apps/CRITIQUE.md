# Architecture Critique — 2026-03-28

## Overall Assessment

The project has a well-structured foundation for the characters/voice subsystem (spec section 12–13) and has produced a genuinely correct Scene DSL package. The core dialogue loop — Actor LLM, context builder, TTS/STT, viseme-driven lip sync, Zustand state — is coherent and production-quality. The `@world-gen/scene-schema` and `@world-gen/world-engine` packages show real engineering discipline: Zod-backed schemas, a deterministic validator with 12+ checks, and a compiler that resolves world transforms. What is largely absent is the Director model (spec section 8.1), the runtime world graph that actually renders compiled scene manifests (spec sections 5.3, 14.1–14.2), Convex persistence (spec section 15), navmesh/pathfinding (spec section 11.3), and the full iteration pipeline ending in a playable runtime scene (spec section 18). The project is approximately 40–50% complete on the character/voice/DSL axis, and roughly 10–15% complete on the world-composition and persistence axes.

---

## Scene DSL Compliance (spec section 6)

**What matches:**

The canonical type lives in `packages/scene-schema/src/index.ts` and correctly models:
- `scene_id`, `world_family`, `layout.modules[]`, `layout.connections[]`
- `atmosphere` (skybox, lighting, fog_density, ambient_audio)
- `props[]` with `prop_id` and `anchor_ref`
- `ui` (subtitle_mode, talk_prompt, world_journal) — plus a `debug_panel` field the spec does not mention but does not forbid
- `constraints` (interaction_radius, max_props, max_budget_points)
- A `dsl_version` sentinel field (`"0.1"`) that the spec does not include but is a sensible addition

All Zod schemas have proper type inference and exported parse helpers.

**What is missing or different:**

1. The spec's DSL example includes a `characters[]` array (`character_archetype`, `spawn_anchor`, `behavior_profile`, `conversation_profile`). The canonical `SceneSpecDraft` in `@world-gen/scene-schema` omits characters entirely. `apps/web/src/lib/scene/sceneTypes.ts` exports a `SceneCharacter` interface as a "web-layer extension" and acknowledges that characters are a separate subsystem (comment cites spec section 12). This is architecturally defensible but means the Director model has no standard field for character intent in its output document.

2. `ConstraintsSchema` uses `max_props` and `max_budget_points`, whereas the spec shows `max_active_npcs`. The NPC constraint exists only in the legacy `MockAssetRegistry` that was present before the refactor (now replaced by the real validator).

3. `layout.modules[].transform.rotation` and `.scale` have Zod defaults (`[0,0,0]` and `[1,1,1]`), which is correct and an improvement over the spec's bare schema.

4. The spec references `prompt_intent` as a top-level DSL field in `refinementLoop.ts`'s Director prompt (line 70). This field does not exist in `SceneSpecDraftSchema`. It is mentioned by the Director's system prompt as one of the schema fields, which means the LLM may write it but the schema will silently strip it. No information loss occurs at runtime, but the mismatch is a latent source of confusion for the Director model.

---

## Character System Coverage (spec section 12)

The spec defines six layers per character. Current coverage:

**Layer 1 — Avatar** (spec 12.1): Implemented. `CharacterArchetype` has `avatarAssetId`, `skeletonId`, `facialRigId`. `CharacterAvatar.tsx` loads the GLTF, falls back to a placeholder, and exposes skinned mesh morph targets. Named attachment points are not present (no explicit attachment-point metadata in `ModuleCatalogEntry` or `CharacterArchetype`).

**Layer 2 — Animation** (spec 12.2): Substantially implemented. `AnimationController` wraps `THREE.AnimationMixer`, `CLIP_MAP` maps all 15 `ActionTag` values to priority-ordered clip name arrays, crossfading works, and `CharacterAvatar` drives the controller each frame from `currentAction`. Missing: a formal animation graph with blending rules and motion overlays — current behavior is a flat priority fallback list, not a state machine.

**Layer 3 — Movement** (spec 12.3): Partially implemented. `NPCMovementController` in `movementController.ts` computes position/facing deltas from `MovementTarget` and the current `ActionTag`. Stationary, face-only, approach, and retreat intents are handled. Missing: navmesh-aware pathfinding (acknowledged in PROGRESS.md), local avoidance, and patrol behavior. NPC position is stored in Zustand but NPCCharacter reads it from the store; there is no frame loop that steps the movement controller and writes back to the store. The movement controller exists as pure logic but is not wired into the R3F frame loop.

**Layer 4 — Dialogue** (spec 12.4): Well implemented. `CharacterArchetype.personaPrompt` provides the system persona. `dialogueContext.ts` builds and trims context. `actorModel.ts` calls the Actor LLM and validates the response. Memory with periodic summarization is in place.

**Layer 5 — Interaction** (spec 12.5): Partially implemented. Click-to-interact is handled in `NPCCharacter.tsx`. The interaction radius defined in `SceneConstraints.interaction_radius` is not enforced at runtime — the player can click any NPC at any distance. Line-of-sight checks are absent. The `face_player` action is approximated by orienting toward world origin rather than toward the actual player position (NPCCharacter.tsx line 43: `const target = new THREE.Vector3(0, ...)`).

**Layer 6 — State** (spec 12.6): Implemented. `CharacterState` carries `trust`, `tension`, `mood`, `lastFocalTarget`, `sceneRole`, `currentAction`, `isSpeaking`, `isListening`. The Zustand store correctly applies `applyActorTurn` deltas with clamping.

**Action vocabulary** (spec 12.7): The 15-entry `ACTION_VOCABULARY` in `types.ts` matches the spec's list plus adds `look_around` and `gesture_shrug`, which are reasonable extensions. The spec's `walk_to_anchor` and `follow_target` are both present (the latter as implied by `MovementTarget` type's `follow` variant). The vocabulary is enforced on both the LLM output side (parsing in `actorModel.ts`) and the animation side (`CLIP_MAP`).

---

## Dialogue Runtime (spec section 13)

**ActorTurn schema** (spec 13.1): The schema in `types.ts` matches the spec exactly — `spoken_text`, `emotion`, `gesture`, `movement_intent`, `memory_write`, `state_delta` with `trust` and `tension`. Parsing in `actorModel.ts` sanitizes all fields against the controlled vocabularies, clamps numeric deltas, and provides safe fallbacks. This is the strongest part of the implementation.

**Dialogue context** (spec 13.2): `buildDialogueContext` and `contextToMessages` in `dialogueContext.ts` correctly implement the spec's requirements:
- Persona summary from `CharacterArchetype.personaPrompt`
- World-local facts passed as `worldFacts[]`
- Last 8 turns of history (constant `MAX_RECENT_TURNS = 8`)
- Compressed memory summary (periodic summarization every 10 turns)
- Current player utterance
- Scene tags
- Character state (trust, tension, mood)

One gap: the spec says to send "world-local facts" and "local scene summary" as separate concepts. The implementation merges them into a single `worldFacts` string array, which is reasonable but slightly coarser than the spec intended.

**Voice path** (spec 13.3): The path is correctly wired end-to-end. `azureSpeech.ts` (not read in this session but referenced throughout) provides `speakText()` with `onViseme` callback, `listenOnce()` for STT, and a browser `SpeechSynthesisUtterance` fallback. `applyVisemeEvent` in the store handles both the Azure 3D blend-shape weight array (55 values → `morphTarget{i}` keys) and the viseme ID → blendshape name map. The `page.tsx` runtime correctly branches on `NEXT_PUBLIC_AZURE_SPEECH_KEY` to choose real Azure vs. mock TTS. The `speakText` call is wired from `page.tsx`'s `handlePlayerInput`, which awaits TTS completion and then clears blendshapes. The voice path is fully compliant with spec section 13.3.

---

## LLM Collaboration Model (spec section 8)

**Director model** (spec 8.1): Not implemented as a standalone module. `reviseSceneDraft` in `refinementLoop.ts` acts as a Director in revision mode — it takes a critique and produces a revised `SceneSpecDraft`. However, there is no Director function that generates an initial `SceneSpecDraft` from a user prompt. The full pipeline starts with a user-supplied draft, meaning the creative generation step (spec section 10, steps 1–2) is absent. This is the largest architectural gap in the current codebase. It is acknowledged in PROGRESS.md under "Still TODO: Scene DSL Director model."

**Actor model** (spec 8.2): Well implemented. `getActorTurn` in `actorModel.ts` is correctly scoped — it outputs only `ActorTurn` JSON, has no write access to world state, and drives character state exclusively through the Zustand store's `applyActorTurn`. The ownership boundary (spec section 16.2: "Actor model can only write ActorTurn and memory deltas") is respected.

**Critic model** (spec 8.3): Implemented in `criticModel.ts`. `getCritique` sends the scene draft, the validation result from deterministic code, and the original prompt to the LLM. All 7 rubric dimensions are scored. The approval logic is computed locally (`hard_failures.length === 0 && overall_score >= 0.65`), not delegated to the LLM. One concern: `CRITIC_MODEL` reads from `process.env.OPENROUTER_ACTOR_MODEL`, not a dedicated `OPENROUTER_CRITIC_MODEL` environment variable. The spec calls for the critic to optionally be "either the director model reused in critic mode or a separate cheaper model" — using the Actor model variable as the Critic model variable conflates these roles and prevents independent model assignment.

**Deterministic Validator** (spec 8.4): Correctly implemented in `packages/world-engine/src/validator.ts` as pure TypeScript with no LLM calls. It checks schema validity, module existence, world-family matching, connector graph validity, prop anchor compatibility, anchor tag matching, anchor occupancy, prop limits, layout connectivity (BFS), and budget. The 12 checks are all rule-based. Ownership is respected: the validator rejects but never rewrites. The `sceneValidator.ts` web-layer shim correctly delegates to this code.

**Ownership model** (spec 16.2): Mostly respected. The Director (revision mode) writes `SceneSpecDraft`. The Validator rejects but does not rewrite. The Critic scores and suggests. The Actor writes `ActorTurn`. The gap is the Final Compiler step: `compileScene` in `compiler.ts` exists and is correct, but it is not called from `runRefinementLoop`. The refinement loop exits with a `finalDraft` without compiling it into a `CompiledSceneManifest`, and neither the draft nor the manifest is wired to the runtime world graph.

---

## Scene Quality Rubric (spec section 9)

**All 7 rubric dimensions**: Present in `SceneQualityRubric` (defined in `sceneTypes.ts`) and scored by the Critic's system prompt in `criticModel.ts`: `prompt_alignment`, `mood_alignment`, `spatial_legibility`, `npc_accessibility`, `prop_balance`, `performance_budget`, `interaction_readiness`, `overall_score`. All dimensions map 1:1 with the spec.

**Hard failures** (spec 9.1): The spec lists six hard failures. The deterministic validator correctly catches missing assets (MODULE_NOT_FOUND, PROP_NOT_FOUND), disconnected layout (LAYOUT_DISCONNECTED), and budget excess (BUDGET_EXCEEDED). Missing from the validator: "no player-to-NPC path" (requires navmesh), "no valid spawn area" (requires anchor-type awareness of NPC anchors). The Critic's system prompt also lists hard failures but these are LLM-judged, not deterministic — consistent with the spec's hybrid model.

**Soft quality scores** (spec 9.2): Implemented via the Critic LLM's `soft_suggestions` array. The spec's list (too empty, too cluttered, NPC too far, dull path composition, atmosphere mismatch, too many competing focal props) aligns with what the Critic's system prompt guides it to evaluate. The guidance is somewhat high-level; a more explicit rubric breakdown in the system prompt would improve consistency.

**Vision loop** (spec 9.3): Not implemented. No offscreen render or preview image is passed to the Critic. The Critic operates on JSON metadata only. This is acceptable for early stages but is noted as a gap.

---

## Client Runtime Architecture (spec section 14)

The spec defines seven subsystems.

**SceneCanvas** (spec 14.1): Implemented as the `<Canvas>` in `page.tsx` with camera, shadows, lighting, and environment. Not extracted into a dedicated component — it lives directly in the page. The canvas owns postprocessing implicitly via drei's `Environment` preset.

**WorldRoot** (spec 14.2): Not implemented. The spec calls for a component that owns loaded modules, props, atmosphere, and the navmesh. Currently the world is a hardcoded flat ground plane with a grid, four static collider walls, and two manually positioned NPCs. There is no component that reads a `CompiledSceneManifest` and builds a dynamic scene graph. `packages/world-engine/src/compiler.ts` produces a manifest, but nothing in the client reads it.

**PlayerController** (spec 14.3): Implemented in `PlayerController.tsx`. WASD + pointer-lock, `RigidBody + CapsuleCollider`, camera follow, configurable speed and spawn position. Disabled by default so OrbitControls remains active during development. The `enabled={false}` default means that first-person mode is not usable without a code change.

**NPCManager** (spec 14.4): Implemented in `NPCManager.tsx` (referenced but not read; confirmed functional per PROGRESS.md). It owns character instantiation via `spawnCharacter`/`despawnCharacter`. Animation state transitions are driven per-frame in `CharacterAvatar`. Path requests are not sent to a navmesh — movement is direct interpolation.

**DialogueOverlay** (spec 14.5): Implemented in `DialogueOverlay.tsx`. Covers subtitles, push-to-talk UI, listening indicator, text input with Enter-to-send, streaming "thinking" indicator, and emotion display. Framer Motion handles entry/exit animations. Compliant with spec section 14.5.

**WorldHUD** (spec 14.6): Not implemented as a dedicated component. The current page has an inline debug label ("Click an NPC to interact"), an Azure status indicator, and Escape-to-close. World selector, save/resume, memory journal, and settings are absent.

**SyncBridge** (spec 14.7): Not implemented. Convex is not installed. All state is ephemeral Zustand.

---

## Refinement Loop (spec section 18)

The spec prescribes this exact loop:

```
User Prompt
 -> Director (Draft Scene DSL)
   -> Validator (hard rules)
   -> Preview Compiler
     -> Preview Render
       -> Critic
         -> Refiner / Director revision
           -> repeat <= 3
             -> Final Compiler
               -> Runtime Scene
```

**What `runRefinementLoop` implements:**

```
Initial Draft (user-supplied)
 -> Validator (hard rules)
   -> if invalid: exit with failure critique
 -> Critic LLM
   -> if approved or max iterations: exit
 -> Director LLM (revision)
   -> repeat <= 3
     -> (exits with finalDraft, not CompiledSceneManifest)
```

**Gaps:**

1. The loop receives an `initialDraft` that must already exist. There is no Director call that generates the initial draft from a prompt. The entire front half of the pipeline (intent extraction → candidate scene draft, spec section 10 steps 1–2) is missing.

2. The loop exits with a `SceneSpecDraft`, not a `CompiledSceneManifest`. `compileScene` in `compiler.ts` is never called from `runRefinementLoop`. The spec says the final step is "Final Compiler → Runtime Scene," which is absent.

3. Preview Compiler and Preview Render steps are absent. The Critic receives JSON metadata only, not a rendered image. The spec explicitly says this is the "optional vision loop" — so the omission is acceptable but should be noted as a missing quality signal.

4. The loop accepts an `AssetRegistry` but `runRefinementLoop` imports the old `SceneValidator` class interface, while `sceneValidator.ts` now delegates to `@world-gen/world-engine`. There is an import in `refinementLoop.ts` at line 5 (`import type { AssetRegistry } from './sceneValidator'`) that references a type that no longer exists in the refactored `sceneValidator.ts`. This is likely a broken import that would cause a TypeScript compile error.

5. No hard timeout or budget cap is enforced. The spec (section 16.3) calls for "hard timeout" and "budget cap" alongside the max-iterations ceiling. The loop has only `maxIterations`.

---

## Hard Problems (spec section 20)

The spec identifies five hard problems. Here is the current status of each:

**1. Content pipeline and metadata discipline**: Partially addressed. `@world-gen/asset-registry` provides a typed module and prop catalog with budget points, connectors, anchors, and tags. The registry is currently hardcoded to three modules and three props. There is no tooling to ingest or generate new content entries, no offline asset pipeline service (`services/asset-pipeline/` from the repo layout spec does not exist), and no semantic tags for NPC anchors (the `AnchorKind` type in asset-registry only supports `"prop"` — NPC anchor kinds are absent).

**2. Navmesh and runtime composition**: Not addressed. `recast-navigation-js` is not installed. NPC movement intents are computed but paths are not navigated through a real navmesh. The scene compiler resolves world-space transforms but does not generate or merge navmesh contributions. This is acknowledged in PROGRESS.md.

**3. Believable character embodiment**: Substantially addressed for the dialogue/voice layer. The animation system, blendshape lip sync, viseme mapping, and emotion-to-animation mapping are in place. What is missing is the movement embodiment dimension: NPCs do not actually walk paths, do not avoid each other, and the `face_player` action targets world origin rather than the actual player position.

**4. Good scene DSL**: The DSL schema itself is well-designed — it is expressive enough for agentic planning and constrained enough for deterministic validation. The main weakness is the absence of a `characters[]` array in the canonical schema (left as a web-layer extension), which means the Director model has no standard location to encode character intent. The `prompt_intent` field referenced in the Director's system prompt also does not appear in the schema.

**5. Deterministic planning loop**: The validator and compiler are deterministic and correct. The refinement loop structure is sound. The problem is that the loop is not connected to the runtime: a compiled manifest is never loaded into the client scene graph, and there is no initial-draft Director call. The loop is a correct implementation of the middle of a pipeline whose ends are missing.

---

## Priority Recommendations (next 5 things to build)

**1. Director initial-draft model (`generateSceneDraft(prompt)` function)**

This is the most architecturally significant gap. Without it, the entire planning pipeline requires a human-supplied draft, making the system non-generative. The implementation should follow spec section 10 steps 1–2: intent extraction from a user prompt followed by a structured `SceneSpecDraft` output constrained to assets in the registry. The Director should receive the module catalog summary and prop catalog summary as context, and its output should be parsed with `SceneSpecDraftSchema.safeParse`. This completes the front half of the pipeline described in spec section 18. File location: `apps/web/src/lib/scene/directorModel.ts`.

**2. WorldRoot component that renders CompiledSceneManifest**

`compileScene` in `packages/world-engine/src/compiler.ts` produces a correct `CompiledSceneManifest` with resolved world-space positions, sizes, colors, module tags, and prop placements. Nothing reads this manifest in the client. A `WorldRoot` component should subscribe to a compiled manifest and instantiate `ResolvedModule` entries as colored box geometries (or registered mesh assets when available), place `ResolvedProp` entries at their world positions, and read `atmosphere` to configure fog, lighting, and environment. This closes the back half of the pipeline and connects the DSL/compiler work to the visible runtime. File location: `apps/web/src/components/world/WorldRoot.tsx`.

**3. Wire `runRefinementLoop` to `compileScene` and surface the result in the client**

The loop currently exits with a `finalDraft`. A thin wrapper should call `compileScene(finalDraft)` after the loop exits, validate the compile result, and either pass the `CompiledSceneManifest` to the `WorldRoot` or surface compile errors. This is a one-function addition but it closes the most significant architectural seam in the current codebase and makes the entire spec section 18 pipeline functional end-to-end. The broken import in `refinementLoop.ts` (`AssetRegistry` from the refactored `sceneValidator.ts`) must also be fixed as part of this work.

**4. Fix NPC anchor kinds and wire NPCManager to the scene's NPC anchor list**

The `AnchorKind` type in `@world-gen/asset-registry` only supports `"prop"`. The spec (section 7.1) explicitly defines NPC anchor types as a distinct kind. Adding `"npc"` to `AnchorKind`, annotating the appropriate anchors in the module catalog, and wiring `NPCManager` to read spawn positions from the compiled manifest's NPC anchors (rather than hardcoded `NPC_SPAWNS` in `page.tsx`) would complete the connection between the scene DSL and the character system. This also resolves the hard failure "no valid spawn area" that the validator cannot currently detect.

**5. Fix `face_player` to target actual player position, and wire NPCMovementController into the R3F frame loop**

The `face_player` and `turn_to_target` actions in `NPCCharacter.tsx` use `new THREE.Vector3(0, ...)` (world origin) as the target, not the player's actual position (line 43). This makes NPCs face the wrong direction whenever the player is not at origin. Separately, `NPCMovementController.step()` exists as pure logic but is never called in a frame loop. Wiring it into a `useFrame` callback in `NPCCharacter` (or `NPCManager`) and feeding it the current player position from a `usePlayerPosition` ref would make movement intents like `walk_to_anchor` and `take_small_step_closer` actually move the character. This is the highest-leverage embodiment fix that does not require navmesh.

---

## Conclusion

The project demonstrates strong engineering discipline where it has been applied. The character state model, Actor LLM contract, dialogue context builder, voice/viseme pipeline, and the monorepo's scene-schema and world-engine packages are all production-quality work. The Zod-backed DSL schema, the deterministic validator with BFS connectivity checking, and the scene compiler with proper transform resolution are exactly what the spec calls for.

The critical gap is systemic: the pipeline has a working middle (validate → critique → revise → compile) but lacks both ends (initial Director generation at the front; WorldRoot manifest rendering at the back). As a result, the project does not yet demonstrate its core thesis — that a user prompt can produce a playable world — because no user prompt currently enters the pipeline and no compiled manifest currently reaches the canvas. Closing those two seams, fixing the NPC position targeting, and adding NPC anchor kinds to the registry would produce a demonstrable end-to-end loop and validate the architecture's core claim.
