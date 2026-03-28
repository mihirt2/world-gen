# World Gen — Characters & Voice: Progress Log

## Status: Session 2 complete (2026-03-28)

---

## What was built

### Stack
- **Next.js 14** + **React 18** + **TypeScript**
- **React Three Fiber** (`@react-three/fiber`, `@react-three/drei`) — 3D runtime
- **@react-three/rapier** — physics, rigid bodies, collision
- **Zustand** — client character state
- **OpenAI SDK** pointed at **OpenRouter** — Actor LLM and Critic LLM (OpenAI-compatible)
- **Azure Speech SDK** — TTS, STT, viseme/blendshape events
- **Framer Motion** — dialogue overlay animations
- **Tailwind CSS** — UI styling

---

## File Map

```
apps/web/
├── .env.local.example              # OPENROUTER_API_KEY, AZURE_SPEECH_KEY/REGION
├── next.config.js
├── tsconfig.json
├── tailwind.config.js / postcss.config.js
└── src/
    ├── app/
    │   ├── layout.tsx
    │   ├── globals.css
    │   ├── page.tsx                # Test scene: 2 NPCs, physics world, full loop wired
    │   └── api/
    │       ├── actor-turn/
    │       │   └── route.ts        # Server route — keeps OpenRouter key server-side
    │       └── scene-critique/
    │           └── route.ts        # POST — validates draft + runs LLM critique
    ├── lib/
    │   ├── character/
    │   │   ├── types.ts            # All core types (see below)
    │   │   ├── archetypes.ts       # CharacterArchetype registry
    │   │   ├── store.ts            # Zustand store
    │   │   ├── gltfLoader.ts       # AVATAR_ASSET_REGISTRY + useCharacterGLTF hook
    │   │   ├── animationController.ts  # AnimationController class, CLIP_MAP (15 actions)
    │   │   └── movementController.ts   # Pure TS NPC movement logic, NPCMovementController
    │   ├── actor/
    │   │   ├── dialogueContext.ts  # Context builder + LLM message formatter
    │   │   └── actorModel.ts       # OpenRouter call + ActorTurn validation
    │   ├── voice/
    │   │   └── azureSpeech.ts      # TTS + STT + viseme events + browser fallback
    │   └── scene/
    │       ├── sceneTypes.ts       # Full Scene DSL types + quality rubric + validation types
    │       ├── sceneValidator.ts   # SceneValidator (10 checks), MockAssetRegistry
    │       ├── criticModel.ts      # getCritique — LLM critic via OpenRouter, temp 0.3
    │       └── refinementLoop.ts   # runRefinementLoop, reviseSceneDraft, RefinementLoopConfig
    └── components/
        ├── npc/
        │   ├── NPCManager.tsx      # Lifecycle: spawn/despawn, renders all NPCs
        │   ├── NPCCharacter.tsx    # R3F component: CharacterAvatar, movement, indicators
        │   └── CharacterAvatar.tsx # GLTFAvatar + PlaceholderAvatar + Suspense wrapper
        ├── player/
        │   └── PlayerController.tsx  # WASD + pointer-lock, RigidBody + CapsuleCollider
        ├── world/
        │   └── PhysicsWorld.tsx    # <Physics> wrapper + StaticColliders (ground + 4 walls)
        └── ui/
            └── DialogueOverlay.tsx # Subtitles, push-to-talk, text input, history
```

**GLB assets:** Drop files in `apps/web/public/avatars/` — no code changes needed.

---

## Core Types (`src/lib/character/types.ts`)

### ACTION_VOCABULARY (controlled — LLM can only emit these)
```
idle | face_player | take_small_step_closer | hold_position | walk_to_anchor
look_at_object | look_around | listen_neutral | talk_calm | talk_excited
gesture_reassure | gesture_point | gesture_shrug | turn_to_target | small_step_back
```

### EMOTION_VOCABULARY
```
neutral | calm_supportive | curious | excited | worried | sad | stern | warm | fearful
```

### ActorTurn (what the LLM must return — strictly validated)
```ts
{
  spoken_text: string
  emotion: EmotionTag
  gesture: ActionTag
  movement_intent: ActionTag
  memory_write: string
  state_delta: { trust?: number, tension?: number }
}
```

### CharacterState (per-instance runtime state)
```ts
{
  instanceId, archetypeId, spawnAnchor, position, facingTarget
  trust: number        // 0–100
  tension: number      // 0–1
  mood: EmotionTag
  currentAction: ActionTag
  isSpeaking, isListening: boolean
  blendshapeWeights: Record<string, number>  // viseme → R3F morphTarget
}
```

### CharacterArchetype (static config per character type)
```ts
{
  id, displayName
  avatarAssetId, skeletonId, facialRigId
  voiceProfileId        // Azure TTS voice name (e.g. "en-US-JennyNeural")
  gestureSetId, movementProfileId, conversationProfileId
  personaPrompt         // System prompt for Actor LLM
}
```

---

## Archetypes defined (`src/lib/character/archetypes.ts`)

| ID | Name | Voice | Role |
|----|------|-------|------|
| `young_supportive_wizard` | Elara | en-US-JennyNeural | Companion |
| `ancient_scholar` | Aldric | en-US-GuyNeural | Quest giver |

---

## GLTF + Animation (`src/lib/character/gltfLoader.ts`, `animationController.ts`)

### Avatar Asset Registry
| avatarAssetId | GLB path |
|---------------|----------|
| `avatar_wizard_young_f` | `/avatars/wizard_young_f.glb` |
| `avatar_scholar_old_m` | `/avatars/scholar_old_m.glb` |

- `useCharacterGLTF(avatarAssetId)` — returns `{ scene, animations, morphTargetDictionary, skinnedMesh }` or null
- `useGLTF.preload` called for all registry entries at module load time
- `findFirstSkinnedMesh` — recursive traversal helper

### AnimationController
- Wraps `THREE.AnimationMixer`
- `CLIP_MAP` — all 15 `ActionTag` values mapped to priority-ordered clip name arrays
- `play(action, fadeInDuration?)` — crossfades, no-ops if already playing
- `update(delta)`, `getCurrentAction()`, `dispose()`

### CharacterAvatar component (`src/components/npc/CharacterAvatar.tsx`)
- `PlaceholderAvatar` — capsule + sphere geometry (used as fallback)
- `GLTFAvatar` — loads GLTF, drives `AnimationController`, applies blendshape weights to morphTargetInfluences, head-bone speaking bob
- `CharacterAvatar` (public export) — checks registry; unregistered asset → `PlaceholderAvatar` directly; registered → `<Suspense fallback={<PlaceholderAvatar>}><GLTFAvatar /></Suspense>`

---

## Physics + Collision

### PhysicsWorld (`src/components/world/PhysicsWorld.tsx`)
- Wraps children in `<Physics gravity={[0,-9.81,0]} debug={debug}>`
- `StaticColliders` — five fixed RigidBodies (invisible):
  - Ground slab: `CuboidCollider [50, 0.1, 50]` at Y=-0.1
  - North/South walls: `[15, 3, 0.2]` at ±Z 15
  - East/West walls: `[0.2, 3, 15]` at ±X 15

### PlayerController (`src/components/player/PlayerController.tsx`)
- `enabled` prop — defaults to `false` so OrbitControls remains active by default
- When enabled: `RigidBody` + `CapsuleCollider` for player body
- WASD + arrow keys movement; pointer-lock mouse look (yaw/pitch); 4 m/s walk speed
- Camera follows rigid body translation + 1.6 m eye height via `useThree`
- `usePlayerPosition(ref)` utility hook exported for other systems

### NPC Movement Controller (`src/lib/character/movementController.ts`)
- Pure TypeScript — no React/R3F dependencies, pure movement logic
- `MovementTarget` type: `anchor | follow | hold`
- `NPCMovementController.step(currentPosition, intent, target, deltaTime)` → `{ position, facingAngle }`
  - Stationary intents: `idle`, `hold_position`, `listen_neutral` → position unchanged
  - Face-only: `face_player`, `turn_to_target` → same position, computed facing angle
  - Approach: `walk_to_anchor`, `take_small_step_closer` → step toward target
  - Retreat: `small_step_back` → step away at half speed

### page.tsx integration
Canvas children are wrapped: `<PhysicsWorld><StaticColliders /><PlayerController enabled={false} spawnPosition={[0,0.5,4]} /></PhysicsWorld>`

---

## Scene DSL + Critic + Validator

### Scene DSL Types (`src/lib/scene/sceneTypes.ts`)
Full typed Scene DSL matching the architecture spec:
- `SceneSpecDraft`, `SceneModuleInstance`, `SceneConnection`, `SceneProp`, `SceneCharacter`, `SceneAtmosphere`, `SceneUI`, `SceneConstraints`
- `SceneQualityRubric` — 7 scored dimensions: `prompt_alignment`, `mood_alignment`, `spatial_legibility`, `npc_accessibility`, `prop_balance`, `performance_budget`, `interaction_readiness` + `overall_score`
- `ValidationSeverity`, `ValidationIssue`, `ValidationResult`
- `CritiqueReport` — rubric + hard_failures + soft_suggestions + approved + revision_instructions

### Scene Validator (`src/lib/scene/sceneValidator.ts`)
- `AssetRegistry` interface + `MockAssetRegistry` (3 modules, 4 props, 2 archetypes)
- `SceneValidator.validate(draft)` — 10 checks, all run without short-circuit:
  - Hard errors: `MISSING_SCENE_ID`, `MISSING_WORLD_FAMILY`, `NO_MODULES`, `MISSING_MODULE_ASSET`, `MISSING_PROP_ASSET`, `MISSING_CHARACTER_ARCHETYPE`, `NPC_LIMIT_EXCEEDED`, `NO_CHARACTERS`, `NEGATIVE_FOG`
  - Hard warning: `DISCONNECTED_LAYOUT`
  - Soft warnings: `LOW_NPC_COUNT`, `HIGH_PROP_DENSITY`, `EMPTY_AMBIENT_AUDIO`

### Critic Model (`src/lib/scene/criticModel.ts`)
- `getCritique(draft, validationResult, originalPrompt)` → `CritiqueReport`
- Uses same OpenRouter pattern as `actorModel.ts`, temperature 0.3
- Approval computed locally: `hard_failures.length === 0 && overall_score >= 0.65`
- Safe fallback on parse failure

### Refinement Loop (`src/lib/scene/refinementLoop.ts`)
- `runRefinementLoop(initialDraft, originalPrompt, registry, config?)` → `{ finalDraft, critique, iterations }`
- `RefinementLoopConfig`: `maxIterations` (default 3), `approvalThreshold` (default 0.65), optional `onIteration` callback
- `reviseSceneDraft(draft, critique)` — Director LLM call with fallback to original draft on parse failure
- Pre-validates before first LLM call; returns immediately if hard errors are present

### /api/scene-critique endpoint (`src/app/api/scene-critique/route.ts`)
- `POST /api/scene-critique` — body: `{ draft: SceneSpecDraft, prompt: string }`
- 400 on bad input, 502 on LLM error
- Returns `{ validation: ValidationResult, critique: CritiqueReport }`

---

## Runtime Flow

```
Click NPC
  → setActiveInteraction (Zustand)

Player types / push-to-talks
  → POST /api/actor-turn  (server-side, key stays hidden)
    → buildDialogueContext:
        persona summary + world facts + last 8 turns + memory summary + scene tags
    → OpenRouter → Actor LLM → raw JSON
    → parseActorTurn (validates all fields, sanitizes out-of-vocab values)
  → applyActorTurn:
        updates mood, trust, tension, appends memory_write
  → addDialogueTurn → renders in DialogueOverlay
  → speakText (Azure TTS):
        visemeReceived events → applyVisemeEvent → blendshapeWeights in store
        R3F useFrame reads weights → applies to mesh morphTargetInfluences
  → onComplete → clearBlendshapes, setSpeaking(false)
```

---

## Dialogue Context (what gets sent to LLM each turn)

Does NOT send full raw history. Sends:
- Persona prompt (from archetype)
- World facts (scene-level, static per scene)
- Last **8 turns** of history
- Compressed **memory summary** (re-summarized every 10 turns)
- Current player utterance
- Scene tags
- Character state: trust / tension / mood

---

## Memory Summarization

- `memory.entries` — append-only observations written by the LLM each turn
- Every 10 turns: `summarizeMemory()` call compresses entries into a 2-3 sentence summary
- Summary replaces entries in future context (keeps token budget bounded)

---

## Voice: Azure Speech

| Feature | Function | Notes |
|---------|----------|-------|
| TTS | `speakText()` | Emits `VisemeEvent` per phoneme for blendshapes |
| STT | `listenOnce()` | One-shot mic capture |
| Fallback | `speakTextMock()` | Browser `SpeechSynthesisUtterance` — no Azure key needed |

Azure viseme IDs 0–21 → mapped in `VISEME_BLENDSHAPE_MAP` in `types.ts`.

---

## To Run

```bash
cd apps/web
cp .env.local.example .env.local
# Fill in OPENROUTER_API_KEY (required for dialogue and scene critique)
# Fill in NEXT_PUBLIC_AZURE_SPEECH_KEY + NEXT_PUBLIC_AZURE_SPEECH_REGION (optional, for real TTS/STT)

npm install
npm run dev
# → http://localhost:3000
```

**Without any keys:** NPCs render, dialogue overlay opens, error message appears in chat bubble.
**With OpenRouter only:** Full LLM dialogue, browser TTS speaks responses, scene critique endpoint active.
**With Azure too:** Azure Neural TTS + viseme-driven lip sync + push-to-talk STT.

---

## What is NOT yet built (next steps)

### Done
- [x] Real character mesh / GLTF loading (`CharacterAvatar` with Suspense + `PlaceholderAvatar` fallback)
- [x] Animation clip library + `AnimationController` (`CLIP_MAP` for all 15 actions)
- [x] Rapier physics / collision (`PhysicsWorld`, `StaticColliders`)
- [x] `PlayerController` with physics body (disabled by default, toggle `enabled={true}`)
- [x] NPC kinematic movement logic (`movementController.ts`, `NPCMovementController`)
- [x] Scene DSL types (`sceneTypes.ts`)
- [x] Deterministic scene validator (`SceneValidator`, `MockAssetRegistry`)
- [x] Critic LLM model (`criticModel.ts`, `getCritique`)
- [x] Refinement loop (`runRefinementLoop`, `reviseSceneDraft`)
- [x] `/api/scene-critique` endpoint

### Still TODO
- [ ] Navmesh + pathfinding (`recast-navigation-js`) — movement intents are computed but path not navigated through a real navmesh
- [ ] Convex persistence — world state, session save/resume, character memories across sessions
- [ ] Scene DSL Director model — generates `SceneSpecDraft` from a user prompt
- [ ] World module system — layout modules, connectors, anchor metadata, real asset registry
- [ ] Wire refinement loop into a full Director → Validator → Critic → Refine → Compile pipeline
- [ ] Local avoidance / multi-NPC coordination
- [ ] Visual preview render for multimodal critic pass
- [ ] Ops dashboard
