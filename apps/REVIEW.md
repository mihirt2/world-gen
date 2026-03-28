# Code Review Report — 2026-03-28

## Critical Issues (must fix before working)

### 1. `@world-gen/asset-registry` is not listed as a dependency in `apps/web/package.json`

**File:** `apps/web/package.json`

`apps/web/src/lib/scene/sceneValidator.ts` imports `defaultSceneRegistry` from `@world-gen/asset-registry` directly. `apps/web/src/lib/scene/sceneOrchestrator.ts` also imports `defaultSceneRegistry` and `compileScene` (which itself depends on `@world-gen/asset-registry` transitively). However `@world-gen/asset-registry` does not appear in the `dependencies` map of `apps/web/package.json`. Only `@world-gen/scene-schema` and `@world-gen/world-engine` are declared.

**Fix:** Add `"@world-gen/asset-registry": "workspace:*"` to `apps/web/package.json` dependencies. Without it, pnpm will not install or link the package in the web app's own node_modules, and the import will fail at runtime (or during type-checking depending on workspace config).

---

### 2. Conditional hook call in `gltfLoader.ts` violates Rules of Hooks

**File:** `apps/web/src/lib/character/gltfLoader.ts`, lines 54–65

`useCharacterGLTF` is a custom hook. At line 54 it performs a conditional early return (`if (!url) { ... return null; }`), and then at line 65 it calls `useGLTF(url)`. This places a hook call after a conditional return, which is a direct Rules of Hooks violation. React will throw an error in development and produce unpredictable behavior in production whenever the condition changes between renders (e.g., if a character archetype's `avatarAssetId` ever resolves to a different registry state mid-session).

The comment at line 62 even acknowledges this with a `// eslint-disable-next-line react-hooks/rules-of-hooks` suppression, which confirms the linter was already catching it.

**Fix:** The hook must always be called. The standard pattern is to call `useGLTF` unconditionally with a fallback URL (e.g., an empty string or the first registered URL), then handle the `!url` case after all hooks have been called. Because `useGLTF('')` will throw, the correct fix is to move the guard so that `useCharacterGLTF` is only called from `GLTFAvatar` (which is already inside a `Suspense` boundary), and `CharacterAvatar` controls whether `GLTFAvatar` mounts at all (which it already does at line 202–204). The simplest fix is to split `useCharacterGLTF` into two functions: a pure URL resolver and a hook that unconditionally calls `useGLTF` — with the caller guaranteeing it only mounts the hook-using component when the URL is known.

---

### 3. `apps/web/src/app/api/scene-critique/route.ts` — `SceneSpecDraft` type cast without runtime validation

**File:** `apps/web/src/app/api/scene-critique/route.ts`, line 44

The route does `const sceneDraft = draft as SceneSpecDraft;` after only checking `typeof draft !== 'object' || draft === null`. The `draft` value is arbitrary user-submitted JSON. If a field is missing or the wrong type, the subsequent `validateDraftSimple(sceneDraft)` call will receive a malformed object and either produce misleading validation results or throw an unhandled error. The `SceneSpecDraftSchema.safeParse` from `@world-gen/scene-schema` exists precisely for this purpose.

**Fix:** Replace the cast with `const parseResult = SceneSpecDraftSchema.safeParse(draft)` and return a 400 error if it fails, only proceeding when `parseResult.success` is true.

---

### 4. `SceneSpecDraft` has no `characters` field — Director prompt schema description is misleading

**File:** `apps/web/src/lib/scene/directorModel.ts`, line 70 and the schema description comment

The Director system prompt at line 96–106 describes the output schema. This schema block does not include a `characters` field. However the comment at line 56 says "Character archetypes are a web-layer concept" and `apps/web/src/lib/scene/sceneTypes.ts` defines `SceneCharacter` as a web-layer extension. If the Director model ever emits a `characters: [...]` array based on earlier prompt examples (referenced in the CLAUDE.md spec, section 6), `SceneSpecDraftSchema.parse()` will silently strip it in Zod v4 (via `strip` mode), or the orchestrator will lose character data between `generateSceneDraft` and the runtime that reads from the Zustand store.

**Fix:** Either (a) add `characters` as an optional field to `SceneSpecDraftSchema` and handle it in the orchestrator, or (b) add a comment explicitly noting that the Director must NOT include characters and that NPC spawning is wired separately via `NPC_SPAWNS` in `page.tsx`. Currently the two wiring approaches (DSL characters vs hard-coded page NPC_SPAWNS) are disconnected with no bridging code.

---

## Type System Issues

### 5. `refinementLoop.ts` — `reviseSceneDraft` returns `merged as unknown as SceneSpecDraft` without schema validation

**File:** `apps/web/src/lib/scene/refinementLoop.ts`, line 118

After the Director model produces a revision, the code does `return merged as unknown as SceneSpecDraft` using a double cast. This bypasses the Zod schema entirely. If the Director emits a structurally invalid revision (e.g., missing `dsl_version` or a non-finite number in a transform), the object passes through as a `SceneSpecDraft` and only fails when `validateDraftSimple` is called in the next loop iteration — but by that point the error message will attribute the failure to the wrong source.

**Fix:** Validate with `SceneSpecDraftSchema.safeParse(merged)` and fall back to the original `draft` on failure, as is already done for JSON parse errors.

---

### 6. `store.ts` — `clearBlendshapes` and `setListening` / `setSpeaking` access `state.characters[instanceId]` without null guard

**File:** `apps/web/src/lib/character/store.ts`, lines 171–191

The `clearBlendshapes`, `setListening`, and `setSpeaking` actions spread `state.characters[instanceId]` directly without checking whether the character exists. If called on a despawned `instanceId`, the spread of `undefined` produces a `CharacterState`-shaped object whose every field is `undefined`. This will not throw immediately but will corrupt the characters map with a broken entry that will cause runtime errors when the NPC system reads its fields.

Compare with `applyActorTurn` (line 124) which correctly guards with `if (!char) return {}`. The same pattern should be applied in the three affected actions.

---

### 7. `sceneTypes.ts` — `ValidationResult.issues` typed as `import('@world-gen/scene-schema').ValidationIssue[]` using an inline import expression

**File:** `apps/web/src/lib/scene/sceneTypes.ts`, line 72

The `ValidationResult` interface uses an inline dynamic import type: `issues: import('@world-gen/scene-schema').ValidationIssue[]`. This is valid TypeScript syntax, but since `ValidationIssue` is already re-exported from this same file (line 8), the inline import is redundant and inconsistent. It creates a subtle risk: if the module path ever changes, this reference will silently diverge from the exported alias.

**Fix:** Use the already-exported `ValidationIssue` directly: `issues: ValidationIssue[]`.

---

### 8. `NPCMovementController` — `instanceId` constructor parameter is unused

**File:** `apps/web/src/lib/character/movementController.ts`, line 73–74

The constructor parameter `private readonly instanceId: string` is suppressed with `// eslint-disable-next-line @typescript-eslint/no-unused-vars` and never read. The class is currently stateless; if it remains stateless the parameter should be removed. If it is intended for future debug logging or per-instance state, a comment should say so explicitly.

---

## API Compatibility Issues

### 9. Zod v4 — `z.number().finite()` behavior change

**File:** `packages/scene-schema/src/index.ts`, line 3

The schema uses `const finiteNumber = z.number().finite()` as a reusable validator. In Zod v4 (the version declared: `^4.3.6`), the `.finite()` method exists but its semantics changed: in Zod v3 numbers were finite by default (NaN and Infinity failed validation); in Zod v4, `z.number()` by itself now accepts `NaN` and `Infinity`. This means any `Vector3` or `fog_density` that previously would have failed silently would now pass unless `.finite()` is explicitly chained — which it is. The usage is therefore correct for v4, but any developer who removes the `.finite()` chain thinking it is redundant (as it would have been in v3) will introduce a regression. This warrants a comment explaining the v4 reason.

---

### 10. Zod v4 — `z.string().min(1)` replaces deprecated `.nonempty()`

**File:** `packages/scene-schema/src/index.ts`

The code already uses `.min(1)` throughout rather than the v3 `.nonempty()` — this is correct for v4 compatibility. No action needed; noted for completeness.

---

### 11. R3F v9 — `Canvas` props appear compatible

**File:** `apps/web/src/app/page.tsx`, line 172–174

The `Canvas` call uses `camera`, `shadows`, and `className` — all of which are valid in `@react-three/fiber` v9. The `legacy` prop (for React 17 concurrent mode) was removed in v9, but it is not used here. No breaking changes found in the Canvas usage.

---

### 12. Rapier v2 — `CapsuleCollider args` format

**File:** `apps/web/src/components/player/PlayerController.tsx`, line 148

`CapsuleCollider args={[0.4, 0.8]}` — in `@react-three/rapier` v2, the `CapsuleCollider` args are `[halfHeight, radius]`. The values here (half-height 0.4, radius 0.8) make the capsule wider than it is tall, which is geometrically unusual for a player character. This is not a type error but is likely an authoring bug — the args are probably intended to be `[0.8, 0.4]` (half-height 0.8, radius 0.4) for a standing humanoid.

---

### 13. Zustand v5 — `create` usage is compatible

**File:** `apps/web/src/lib/character/store.ts`, line 86

`create<CharacterStore>((set) => ...)` is the correct Zustand v5 API. In v5 the curried form (`create<T>()(...)`) was introduced for better TypeScript inference, but the non-curried form remains supported. The store does not use any deprecated middleware (no `devtools`, no `persist` with old key names). No changes needed.

---

### 14. Framer Motion v12 — `AnimatePresence` usage

**File:** `apps/web/src/components/ui/DialogueOverlay.tsx`, lines 77 and 99

`AnimatePresence` is used without a `mode` prop. In Framer Motion v12 the default mode changed from `"sync"` to `"wait"` in some build configurations (check the v12 migration notes). The first `AnimatePresence` at line 77 wraps a single `motion.div` with `key="header"` that never unmounts, so the mode is irrelevant there. The second at line 99 wraps a list of dialogue bubbles keyed by index (`key={i}`) — using integer indices as keys is also a separate issue (see Minor Issues).

**Recommended action:** Explicitly set `mode="sync"` on the dialogue history `AnimatePresence` to preserve the v11 behavior if that is intended, and confirm v12 migration notes for the project's exact build.

---

### 15. Azure Speech SDK — wrong property ID for 3D blend-shape output

**File:** `apps/web/src/lib/voice/azureSpeech.ts`, lines 40–43

The code sets `PropertyId.SpeechServiceResponse_RequestSentenceBoundary` to `'true'` with the comment "Request 3D blend-shape viseme output." This is incorrect. `RequestSentenceBoundary` controls sentence boundary events for subtitle segmentation, not viseme blend shapes. To receive 3D blend-shape animation data from Azure TTS, the correct approach is to listen to `visemeReceived` events (which the code does on line 48) with the speech config set to enable blend shapes — either via the SSML `<mstts:viseme type="blend-shapes"/>` element or by ensuring the voice supports it. The `RequestSentenceBoundary` property line has no effect on the blend-shape output and should be removed or replaced with the correct configuration.

**Fix:** Remove the `setProperty` call. If word-boundary events are needed for subtitle highlighting (handled by `wordBoundary` on line 59), use `PropertyId.SpeechServiceResponse_RequestWordBoundary`. The viseme events themselves do not require a separate property setting; they are emitted whenever `visemeReceived` is subscribed to, for supported voices.

---

### 16. `next.config.mjs` — `turbopack: {}` and `webpack` fallback co-exist

**File:** `apps/web/next.config.mjs`, lines 5–14

`turbopack: {}` opts the dev server into Turbopack, but the `webpack` config callback on lines 6–13 only applies to the legacy Webpack bundler. During `next dev` with Turbopack enabled, the `webpack` fallback configuration for `fs` and `path` will be silently ignored. This means the `microsoft-cognitiveservices-speech-sdk` (which references Node.js built-ins) will not have those polyfills stripped during Turbopack dev builds, potentially causing errors.

**Fix:** Either remove `turbopack: {}` and rely only on Webpack (stable), or add Turbopack-specific configuration for Node.js polyfills if Turbopack supports it in the current Next.js 16 build, or keep both but be aware the `webpack` block only applies during `next build`.

---

## Missing Dependencies

### 17. `@world-gen/asset-registry` missing from `apps/web/package.json`

(See Critical Issue #1 above.)

---

### 18. `zod` is not in `apps/web/package.json` but is transitively used

**File:** `apps/web/package.json`

`apps/web/src/lib/scene/directorModel.ts` calls `SceneSpecDraftSchema.safeParse()` which invokes Zod at runtime. The Zod package is a dependency of `@world-gen/scene-schema` (not of `@world-gen/web`). In a pnpm workspace with strict `node-linker` settings this can fail because the web app cannot access `zod` from the `scene-schema` package's own node_modules unless it is hoisted.

**Fix:** Add `"zod": "^4.3.6"` to `apps/web/package.json` dependencies as a direct peer. This is not a hard failure in the current permissive pnpm default hoisting strategy, but it is an undeclared dependency and should be explicit.

---

### 19. `recast-navigation-js` — referenced in spec but absent from the codebase

`recast-navigation-js` is described throughout the spec in `CLAUDE.md` as the navmesh/pathfinding library. It does not appear in any `package.json` or any source import. This is noted as a missing future integration, not a current bug, but the `NPCMovementController` does direct kinematic position updates with no pathfinding (documented in `movementController.ts`). No fix needed at this stage; flagging as a known gap.

---

### 20. `convex` package — referenced in `useWorldSync.ts` but not in `apps/web/package.json`

**File:** `apps/web/src/lib/persistence/useWorldSync.ts`, lines 4–6

The file imports from `'convex/react'` and `'../../../../convex/_generated/api'`. The `convex` package does not appear in `apps/web/package.json`. This will cause a hard module-not-found error if the file is ever imported. Currently it appears to be dead code (no file in the reviewed component tree imports `useWorldSync`), but it will block type-checking.

**Fix:** Either add `"convex": "^..."` to `apps/web/package.json` and complete the Convex setup (schema, generated client), or remove `useWorldSync.ts` until the persistence layer is being actively built.

---

## Rules of Hooks

### 21. `gltfLoader.ts` — conditional hook call (Critical)

(See Critical Issue #2 above for full detail.)

---

### 22. `NPCCharacter.tsx` — hooks called unconditionally before conditional return (correct)

**File:** `apps/web/src/components/npc/NPCCharacter.tsx`, lines 22–55

The component correctly calls all hooks (`useCharacterStore`, `useRef`, `useFrame`) before the `if (!character) return null` guard on line 55. The comment at line 26 explicitly notes this. No issue.

---

### 23. `PlayerController.tsx` — hooks called unconditionally before conditional return (correct)

**File:** `apps/web/src/components/player/PlayerController.tsx`, lines 55–135

All hooks (`useRef`, `useThree`, `useEffect`, `useFrame`) are called before `if (!enabled) return null` on line 135. No issue.

---

## Server/Client Boundary

### 24. `'use client'` on `azureSpeech.ts` is incorrect

**File:** `apps/web/src/lib/voice/azureSpeech.ts`, line 1

`azureSpeech.ts` is a utility module, not a React component or hook file. The `'use client'` directive is only meaningful on React component/hook files. Placing it on a utility module that is dynamically imported by client components has no effect and is misleading — it does not make the module a Client Component. The module is correctly browser-only (it uses `window.speechSynthesis`, the Azure SDK's browser bundle, and `NEXT_PUBLIC_` env vars), but that is enforced by the fact that it is only ever dynamically imported from client-side code, not by the `'use client'` directive.

**Fix:** Remove the `'use client'` directive. The file is fine as-is for browser use; the directive is simply wrong for a non-component module.

---

### 25. `actorModel.ts`, `criticModel.ts`, `directorModel.ts`, `refinementLoop.ts`, `sceneOrchestrator.ts` — no `'use client'` and correctly server-only

These files use `process.env.OPENROUTER_API_KEY` (a server-side secret without `NEXT_PUBLIC_` prefix) and the `openai` npm package. They are only imported from API route handlers (`/api/actor-turn/route.ts`, `/api/scene-critique/route.ts`) and from `sceneOrchestrator.ts` which is also server-only. No client components import them directly. The boundary is correct.

**Note:** `page.tsx` (a client component) imports `buildDialogueContext` from `@/lib/actor/dialogueContext` (line 11) which itself imports from `@/lib/character/archetypes` — these are pure data/utility imports that do not reference any server secrets, so there is no leakage. Confirmed safe.

---

### 26. `page.tsx` — checks `process.env.NEXT_PUBLIC_AZURE_SPEECH_KEY` at runtime in a Client Component

**File:** `apps/web/src/app/page.tsx`, line 121 and line 247

`NEXT_PUBLIC_` env vars are inlined at build time into the client bundle by Next.js. The runtime check `Boolean(process.env.NEXT_PUBLIC_AZURE_SPEECH_KEY)` is valid because Next.js replaces the reference with the actual string value during compilation. However, if the var is unset at build time, it is replaced with `undefined`, so the check correctly evaluates to `false`. This is working as intended.

---

## Duplicate / Dead Code

### 27. `sceneTypes.ts` cleanly delegates to `@world-gen/scene-schema` — no duplication

**File:** `apps/web/src/lib/scene/sceneTypes.ts`

This file is a thin re-export layer that forwards all canonical types from `@world-gen/scene-schema` and adds web-layer-only extensions (`SceneCharacter`, `SceneQualityRubric`, `ValidationResult`, `CritiqueReport`). There is no duplication with the schema package. The approach is correct.

---

### 28. `sceneValidator.ts` is a thin wrapper around `@world-gen/world-engine` — no duplication

**File:** `apps/web/src/lib/scene/sceneValidator.ts`

The file exports three small adapter functions (`validateDraft`, `toValidationResult`, `validateDraftSimple`) that delegate to `validateSceneSpec` from `@world-gen/world-engine`. No validation logic is duplicated; the web layer only adapts the result shape. Correct.

---

### 29. Three LLM modules read from the same `OPENROUTER_ACTOR_MODEL` env var

**Files:**
- `apps/web/src/lib/actor/actorModel.ts`, line 21
- `apps/web/src/lib/scene/criticModel.ts`, line 20–21
- `apps/web/src/lib/scene/refinementLoop.ts`, line 22–23

Both the Critic and the Director (in `refinementLoop`) fall back to `process.env.OPENROUTER_ACTOR_MODEL` as their model selection variable. `directorModel.ts` correctly checks `OPENROUTER_DIRECTOR_MODEL` first (line 21–23), then falls back to `OPENROUTER_ACTOR_MODEL`. But `criticModel.ts` reads only `OPENROUTER_ACTOR_MODEL` with no dedicated critic env var. This means the Actor, Critic, and Director (in refinementLoop) all share the same model unless the operator knows to set `OPENROUTER_DIRECTOR_MODEL` separately.

**Fix:** Introduce `OPENROUTER_CRITIC_MODEL` in `criticModel.ts` and `OPENROUTER_DIRECTOR_MODEL` in `refinementLoop.ts` with appropriate fallback chains: `OPENROUTER_CRITIC_MODEL ?? OPENROUTER_ACTOR_MODEL ?? 'default'`.

---

### 30. `VISEME_BLENDSHAPE_MAP` in `types.ts` has three entries that all resolve to `'viseme_aa'` (IDs 10, 15, 20) and others with similar overlap

**File:** `apps/web/src/lib/character/types.ts`, lines 54–64

Viseme IDs 10 and 15 and 20 all map to `'viseme_aa'`; IDs 11 and 16 both map to `'viseme_E'`; etc. This appears to reflect the Azure SDK's two-set vowel phoneme system where the same blendshape drives multiple viseme IDs. The map is not used directly in any current code path — the `applyVisemeEvent` action in `store.ts` uses `event.blendShapeWeights` (the 55-element array from the Azure 3D mode) rather than this map. As a result, `VISEME_BLENDSHAPE_MAP` is dead code in the current implementation.

**Fix:** If 3D blend-shape mode via `blendShapeWeights` is the intended path (which it is, per the Azure integration in `azureSpeech.ts`), document or remove `VISEME_BLENDSHAPE_MAP` to avoid confusion. If it is intended as a fallback for 2D viseme mode, add a comment explaining when it would be used.

---

### 31. `sceneOrchestrator.ts` duplicates the Critic → Refiner loop from `refinementLoop.ts`

**Files:** `apps/web/src/lib/scene/sceneOrchestrator.ts` (lines 122–175) and `apps/web/src/lib/scene/refinementLoop.ts`

`sceneOrchestrator.ts` implements its own inline Critic → Director iteration loop (lines 123–176) while also importing and re-using `reviseSceneDraft` from `refinementLoop.ts`. The `runRefinementLoop` function in `refinementLoop.ts` implements the same algorithm but is not called by the orchestrator. This means there are two independent implementations of the refinement loop, which will diverge over time.

**Fix:** Remove the inline loop from `sceneOrchestrator.ts` and call `runRefinementLoop` directly, passing an `onIteration` callback to emit progress events.

---

## Minor Issues

### 32. `DialogueOverlay.tsx` — `AnimatePresence` child keys use array index

**File:** `apps/web/src/components/ui/DialogueOverlay.tsx`, line 101 — `key={i}`

The dialogue history slice is keyed by its index within `history.slice(-10)`. When a new message is added and the slice shifts, all existing keys shift too, causing Framer Motion to animate every item instead of only the new one. Use a stable key such as `turn.timestamp` combined with `turn.role`.

---

### 33. `NPCManager.tsx` renders all characters in the global store, not just the ones it spawned

**File:** `apps/web/src/components/npc/NPCManager.tsx`, line 42

`Object.keys(characters).map(...)` renders every character in the Zustand store. If multiple `NPCManager` instances are mounted at different scene levels, each one will render all characters. The component should filter to only render the `instanceId` values from its `spawns` prop.

---

### 34. `CharacterAvatar.tsx` — `ACTION_COLORS` map is incomplete

**File:** `apps/web/src/components/npc/CharacterAvatar.tsx`, lines 185–199

The `ACTION_COLORS` map is missing entries for `look_at_object`, `turn_to_target`, and several other entries from `ACTION_VOCABULARY`. The fallback `?? '#4a90d9'` covers the gap, but adding the missing entries would make the placeholder visualisation more informative.

---

### 35. `NPCCharacter.tsx` — facing-toward-world-origin hardcoding

**File:** `apps/web/src/components/npc/NPCCharacter.tsx`, line 42

The `face_player` logic uses `new THREE.Vector3(0, groupRef.current.position.y, 0)` — that is, world origin — as a proxy for the player's position. This is only correct if the player starts at the origin. In any scene where the player moves, NPCs will not actually face the player. This should read the player's real world position (from a store or a prop).

---

### 36. `animationController.ts` — private internal API accessed via cast

**File:** `apps/web/src/lib/character/animationController.ts`, line 98

`(this.mixer as unknown as { _root: THREE.Object3D })._root` accesses a private, underscore-prefixed internal property of `THREE.AnimationMixer`. This will break if three.js changes the internal property name. The correct public API for this is `this.mixer.uncacheRoot(this.mixer.getRoot())` — but `AnimationMixer` does not have a public `getRoot()` method. A safer approach is to keep a reference to the root object passed to the constructor and call `this.mixer.uncacheRoot(rootObject)` directly, removing the cast entirely.

---

### 37. `usePlayerPosition` is not a proper hook

**File:** `apps/web/src/components/player/PlayerController.tsx`, lines 153–162

`usePlayerPosition` reads from a `ref.current` synchronously and returns a new `THREE.Vector3` allocation. It has no `useEffect` or `useRef` call, so it is not actually a React hook — it is a plain function. It will not trigger re-renders when the position changes, and it allocates a new `Vector3` on every call. It should either be a regular function (without the `use` prefix) or a proper hook that subscribes to position changes through the store.

---

### 38. `TypeScript 6.0` with `ignoreDeprecations: "6.0"` in tsconfig

**File:** `apps/web/tsconfig.json`, line 6 and `tsconfig.base.json`

Both tsconfig files set `"ignoreDeprecations": "6.0"`. This silences warnings about features deprecated in TypeScript 6. Given that the project is already on TypeScript 6, these suppressions should either be resolved (by updating the code to use the non-deprecated API) or at a minimum documented. The suppression is a code smell that may hide type safety improvements.

---

### 39. `page.tsx` — `speakTextMock` is imported at the top of a `'use client'` module

**File:** `apps/web/src/app/page.tsx`, line 13

`speakTextMock` is a static import from `@/lib/voice/azureSpeech`. The module also contains `speakText` and `listenOnce` which are dynamically imported elsewhere (lines 123, 50). Since `azureSpeech.ts` lazy-loads the Azure SDK via `getSDK()`, the static import of the mock is safe for SSR, but the module-level side effects of `azureSpeech.ts` (the `SpeechSDK = null` initialisation) will run during SSR. This is benign but inconsistent — either import all voice utilities dynamically, or accept the static import and document why it is safe.

---

### 40. `gltfLoader.ts` — `useGLTF.preload` called at module evaluation time, outside React

**File:** `apps/web/src/lib/character/gltfLoader.ts`, lines 23–25

`useGLTF.preload(url)` is called inside a `forEach` at module evaluation time (not inside a component or hook). This is actually the documented pattern for `@react-three/drei`'s `useGLTF.preload` — it is a static method designed to be called outside of React. No issue.

---

## Summary

| Category | Count | Severity |
|----------|-------|----------|
| Critical — will prevent the app from building or running | 4 | Critical |
| Type system — may cause silent bugs or type errors | 4 | High |
| API compatibility — wrong API calls producing wrong behavior | 4 | High |
| Missing dependencies | 4 | Medium–High |
| Rules of Hooks violation | 1 | Critical |
| Server/client boundary | 1 (incorrect `'use client'` on utility) | Low |
| Duplicate/dead code | 5 | Medium |
| Minor / quality issues | 9 | Low |

**Priority order for fixes:**

1. Add `@world-gen/asset-registry` to `apps/web/package.json` — will cause hard import failures.
2. Fix the conditional `useGLTF` hook call in `gltfLoader.ts` — React Rules of Hooks violation.
3. Validate the `draft` payload in `scene-critique/route.ts` with `SceneSpecDraftSchema.safeParse` before casting.
4. Fix the incorrect Azure `PropertyId.SpeechServiceResponse_RequestSentenceBoundary` in `azureSpeech.ts` — has no effect on blend shapes.
5. Add null guards to `clearBlendshapes`, `setListening`, `setSpeaking` in `store.ts`.
6. Add `zod` and `convex` as explicit dependencies in `apps/web/package.json`.
7. Remove `'use client'` from `azureSpeech.ts`.
8. Introduce `OPENROUTER_CRITIC_MODEL` and `OPENROUTER_DIRECTOR_MODEL` env vars.
9. Validate the revised draft in `refinementLoop.ts` using the Zod schema instead of double-casting.
10. Deduplicate the refinement loop between `sceneOrchestrator.ts` and `refinementLoop.ts`.
