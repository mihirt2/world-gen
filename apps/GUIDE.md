# World Gen — User Guide

> A browser-based 3D world engine with AI-driven characters, voice interaction, and real-time dialogue.

---

## Table of Contents

1. [Setup](#1-setup)
2. [Running the App](#2-running-the-app)
3. [The Scene](#3-the-scene)
4. [Camera Controls](#4-camera-controls)
5. [Talking to NPCs](#5-talking-to-npcs)
6. [Voice Controls](#6-voice-controls)
7. [Character Interaction Guide](./CHARACTER_INTERACTION.md)
8. [What the NPCs Know](#7-what-the-npcs-know)
9. [First-Person Mode](#8-first-person-mode)
10. [Developer Tools](#9-developer-tools)
11. [Adding New Characters](#10-adding-new-characters)
12. [Generating Scenes with AI](#11-generating-scenes-with-ai)
13. [API Reference](#12-api-reference)
14. [Troubleshooting](#13-troubleshooting)
15. [GX10 Integration](#14-gx10-integration)

---

## 1. Setup

### Prerequisites
- Node.js 18+
- pnpm 10+ (`npm install -g pnpm`)

### Clone and install
```bash
git clone https://github.com/mihirt2/world-gen
cd world-gen
pnpm install
```

### Environment variables
Create `apps/web/.env.local` (copy from the example):
```bash
cp apps/web/.env.local.example apps/web/.env.local
```

Then fill in your keys:

```env
# Required — LLM dialogue (get a free key at openrouter.ai)
OPENROUTER_API_KEY=sk-or-v1-...

# Optional — which model to use (defaults to hermes-3-llama-3.1-405b)
# Free options: meta-llama/llama-3.3-70b-instruct:free
OPENROUTER_ACTOR_MODEL=meta-llama/llama-3.3-70b-instruct:free

# Optional — Azure Neural TTS + STT + lip sync (get a key at portal.azure.com)
NEXT_PUBLIC_AZURE_SPEECH_KEY=...
NEXT_PUBLIC_AZURE_SPEECH_REGION=eastus

# Optional - Convex persistence (get a project at convex.dev)
NEXT_PUBLIC_CONVEX_URL=https://your-deployment.convex.cloud

# Optional - prompt model for generated character assets
OPENROUTER_CHARACTER_PIPELINE_MODEL=meta-llama/llama-3.3-70b-instruct:free

# Optional - fal.ai FLUX image generation
FAL_KEY=...
# Optional - FLUX model variant override
FAL_FLUX_MODEL=fal-ai/flux/dev

# Optional - hosted Meshy image-to-3D service
MESHY_API_KEY=...

# Optional - facial-rigging service for viseme-ready generated avatars
FACIAL_RIG_SERVICE_URL=http://localhost:8083

# Optional - external auto-rigging service
AUTO_RIG_SERVICE_URL=http://localhost:8082

# Optional - GX10-backed remote background generation host
GX10_BASE_URL=http://gx10.local
GX10_IMAGE_SERVICE_URL=http://gx10.local:8090
GX10_MESH_SERVICE_URL=http://gx10.local:8091
GX10_ORCHESTRATOR_URL=http://gx10.local:8092
```

**Without any keys:** The scene loads but dialogue returns an error bubble.
**With OpenRouter only:** Full LLM dialogue + browser speech synthesis (robotic voice).
**With Azure too:** Neural TTS voices + Azure viseme-driven lip sync + push-to-talk microphone.

---

## 2. Running the App

```bash
pnpm dev
```

Opens at **http://localhost:3000**

This now also starts the local facial-rigging microservice on **http://localhost:8083** when the service package is present in the workspace.

### Routes
- `/` — character runtime scene with the NPCs
- `/preview` — deterministic compiled-scene preview shell
- `/create` — prompt-to-scene generation flow

On `/`, the first screen is now the character setup flow. You choose how many characters you want, then describe or name them before the live scene starts.
After you press `Start scene`, the setup screen stays in place until the requested characters are actually visible in the world.

> Changes to any source file hot-reload instantly — no restart needed.
> Only `package.json` changes (new deps) require restarting.

---

## 3. The Scene

When you open the app you'll see:

- A **character setup panel** asking how many characters you want
- Textareas where you can enter either a known movie/TV character or describe an original one
- A **dark moonlit grid** with atmospheric fog
- A **"Moonlit Forest"** title card that fades after 3 seconds
- Your configured NPCs in the scene with large colored name plates

### Character setup

Before interaction starts, the runtime asks:

- how many characters you want in the scene
- which characters you want to meet

Each character entry can be:

- a recognizable character from a movie or TV show
- a brand-new original character description

The setup flow generates:

- a display name
- a short UI role label
- a content summary explaining the source material or concept
- a persona/system prompt that tells the model how the character should act
- a character-appropriate voice choice for Azure TTS and browser speech fallback
- stronger full-body concept-art instructions so generated characters are less likely to come back as cropped upper-body meshes

### Generated character asset pipeline

There is also a separate server-side pipeline scaffold for generated 3D characters:

```text
user description
-> prompt generation
-> fal.ai FLUX 2D concept art
-> Meshy image-to-3D conversion
-> facial rigging / viseme rig
-> rigging handoff
-> animation plan
-> runtime spawn integration
```

Route:

```text
POST /api/character-pipeline
```

Current status:

- prompt generation is implemented
- fal.ai FLUX image generation is implemented
- Meshy hosted image-to-3D conversion is implemented
- optional facial-rigging service stage is implemented through `FACIAL_RIG_SERVICE_URL`
- rigging supports `mixamo_manual` or an external `http_autorig` service
- generated runtime replacement prefers the facial-rigged GLB when that stage succeeds
- generated asset persistence is still not fully wired yet

### Local character generation cache

`apps/web` now keeps a local file-backed cache for generated character assets at:

```text
apps/web/.cache/character-pipeline-cache.json
```

What it caches:

- generated 2D concept metadata
- Meshy 3D mesh results
- facial-rigging results
- body-rigging metadata/results

Cache safety behavior:

- cached third-party signed asset URLs can be discarded automatically once they expire
- cached local facial-rigging URLs can be discarded automatically if they point at a local service output that is no longer reachable
- if a better cached rigged avatar is rejected, the runtime can still fall back to a usable cached mesh result instead of returning an empty model

How matching works:

- exact normalized description matches are reused first
- otherwise the cache can reuse a result for a short, very similar character name
- matching is case-insensitive
- fuzzy name matching is conservative on purpose to avoid returning the wrong character body

How to clear it:

```bash
Remove-Item apps/web/.cache/character-pipeline-cache.json
```

Then restart `pnpm dev` or start the setup flow again.

### Running Meshy as the hosted image-to-3D provider

The simplest setup now is to use Meshy instead of self-hosting TRELLIS.

In `apps/web/.env.local`, set:

```env
MESHY_API_KEY=...
```

Then restart the web app:

```bash
pnpm dev
```

Runtime flow:

1. user enters character descriptions
2. the app generates prompts
3. fal.ai FLUX generates concept art
4. Meshy turns the image into a GLB
5. an optional facial-rigging service can add viseme-ready facial data
6. rigging stays on `mixamo_manual`

### GX10 integration

The ASUS Ascent GX10 fits this repo best as a remote GPU appliance for background generation.

Recommended split:

- keep `apps/web` on your normal development machine
- keep browser rendering, Azure STT/TTS, and the Next.js runtime local
- use the GX10 for GPU-heavy background services over LAN

Most sensible rollout order:

1. facial-rigging and avatar post-processing
2. local image generation
3. local image-to-3D generation
4. optional later planner/model-serving

Recommended pipeline shape:

```text
apps/web
-> prompt generation
-> GX10 image generation service
-> GX10 image-to-3D service
-> GX10 facial-rigging service
-> /api/generated-avatar proxy
-> runtime spawn
```

Important rule:

- the GX10 should strengthen the existing service layer
- it should not replace the browser runtime or the normal local UI/dev loop

Full architecture note:

- [../docs/architecture/gx10-background-generation.md](../docs/architecture/gx10-background-generation.md)

### Facial rigging service

If you want generated avatars to support Azure viseme lip sync, add:

```env
FACIAL_RIG_SERVICE_URL=http://localhost:8083
```

With the current repo scripts, `pnpm dev` will also start the local facial-rig service automatically.

The pipeline calls:

```text
POST {FACIAL_RIG_SERVICE_URL}/facial-rig
```

Expected response body:

```json
{
  "riggedGlbUrl": "https://...",
  "notes": ["optional notes"]
}
```

If this stage succeeds, the runtime prefers the facial-rigged GLB over the raw Meshy mesh.
If it fails or is not configured, runtime falls back to the generated Meshy GLB, and then to the placeholder avatar if needed.

If you already have a cached character mesh from a previous run, the pipeline now tries to upgrade that cached mesh through the facial-rig stage instead of keeping the stale `not_configured` result forever.

### Same-origin generated avatar proxy

Generated Meshy avatar files are not loaded from signed Meshy URLs directly in the browser.
Instead, `apps/web` proxies them through:

```text
/api/generated-avatar
```

Why this exists:

- keeps generated avatar loading on the app origin instead of a third-party signed URL
- reduces browser-side CORS and signed-URL expiry issues
- gives the runtime one consistent avatar-loading path for generated characters

What to expect:

- the setup screen remains visible until each requested character is actually visible in the world
- generated GLB avatars are height-normalized on load so they appear at a consistent in-world scale and stand on the ground plane correctly
- if the proxied GLB cannot be fetched or parsed, the runtime can still fall back to the placeholder avatar
- the scene stays blocked until each requested character is either fully rendered or has reached placeholder fallback
- talk/status/name overlays stay hidden until that character-render gate clears
- the proxy only accepts hosts from `GENERATED_AVATAR_ALLOWED_HOSTS` and defaults to Meshy hosts, so arbitrary remote URLs are rejected on purpose

### Mixamo manual rigging

For now, keep rigging on:

```text
mixamo_manual
```

That means:

1. the app generates the character prompt, concept image, and Meshy GLB
2. you upload the GLB to Mixamo manually
3. you download the rigged result from Mixamo manually
4. you bring that rigged asset back into your runtime flow

You do not need `AUTO_RIG_SERVICE_URL` when using `mixamo_manual`.

### Avatar fallback

The runtime prefers GLB avatars when files exist under:

```text
apps/web/public/avatars/
```

If those files are missing, the app falls back to the glowing capsule placeholder automatically instead of crashing.

Generated avatars follow the same rule after proxying. If `/api/generated-avatar` cannot fetch or serve the generated GLB, the runtime should continue with the placeholder avatar and mark that character as rendered through the fallback path.

### The two characters

| Name | Color | Role | Personality |
|------|-------|------|-------------|
| **ELARA** | Blue pill | Wizard Companion | Quiet confidence, slight nervousness, protective |
| **ALDRIC** | Purple pill | Ancient Scholar | Precise, measured, mildly condescending |

Each NPC has:
- A **large colored name badge** floating above them
- A **role label** below the name
- A pulsing **▶ Talk** beacon when idle
- A **● In conversation** indicator when you're talking to them
- A **live subtitle** of what they're saying while speaking
- A **green ring** while speaking, **purple ring** while listening

---

## 4. Camera Controls

Controls are shown in the **top-left corner** of the screen.

### Orbit mode

| Action | How |
|--------|-----|
| **Rotate** | Left-click + drag anywhere |
| **Zoom in/out** | Scroll wheel |
| **Pan** | Right-click + drag |
| **Reset** | The view always orbits the scene center |

**Tips:**
- Scroll in to get closer to the NPCs
- The default view is already aimed at the characters — if you lose them, scroll out until you see the two glowing capsules
- The fog hides the grid edges — the playable area is roughly 30×30 units

---

## 5. Talking to NPCs

### Starting a conversation

For a focused runtime walkthrough, see [Character Interaction Guide](./CHARACTER_INTERACTION.md).

1. **Click any NPC** (click the capsule body, name plate, or anywhere near them — there's a wide invisible click zone)
2. The **dialogue overlay** slides up from the bottom
3. The NPC's name appears at the top with a speaking/listening indicator

If you have not completed character setup yet, no NPCs are spawned and the interaction flow does not start.

### Sending a message

- **Type** in the input box at the bottom → press **Enter** or click **Send**
- The NPC will show a "thinking…" indicator, then respond
- Response appears as a chat bubble with an emotion tag in italics (e.g. `[calm_supportive]`)
- Azure TTS speaks the response aloud while the subtitle floats above the NPC
- If `/api/actor-turn` fails, the overlay shows an in-chat error message and clears speaking/listening state

### What happens during a response

```
Your message
  → sent to /api/actor-turn
    → LLM returns structured JSON:
        spoken_text  → spoken via TTS
        emotion      → shown in chat bubble
        gesture      → NPC performs action (step closer, gesture, etc.)
        movement_intent → NPC may walk toward you via navmesh
        memory_write → stored in character's long-term memory
        state_delta  → updates NPC's trust/tension values silently
```

### Ending a conversation

- Press **Esc**
- Click **✕ End Conversation** (top-right of overlay)
- Click a different NPC to switch

### Conversation history

Up to the last 10 turns are shown in the overlay. Older turns are kept in memory but scrolled off screen.

---

## 6. Voice Controls

Requires `NEXT_PUBLIC_AZURE_SPEECH_KEY` in your `.env.local`.

### Text-to-Speech (automatic)

Detailed interaction and response flow: [Character Interaction Guide](./CHARACTER_INTERACTION.md).
- Every NPC response is spoken aloud using Azure Neural TTS
- Voice: built-in archetypes use their authored Azure voices, while setup-generated characters now choose the closest runtime voice from their prompt/persona metadata
- Lip sync: Azure viseme events drive facial blend shapes when speech morph targets exist, and fall back to jaw-bone animation when a jaw rig is present but speech morphs are missing
- Lip-sync diagnostics: the browser console now logs Azure viseme delivery plus avatar speech-rig detection so you can distinguish missing viseme frames from missing morph targets or jaw rigs
- While speaking: green ring pulses above the NPC

### Push-to-talk (microphone input)
1. Open a conversation with an NPC
2. Click the **🎤 button** on the left of the input bar
3. Speak clearly — Azure STT captures one utterance
4. The recognized text is submitted automatically
5. The button turns **red 🔴** while listening

**Without Azure keys:** The 🎤 button is disabled — use the text input instead.

---

## 7. What the NPCs Know

Each NPC has a **persona** and a **memory system** that persists across the conversation.

### What they know at the start
- Their own personality and role (from their persona prompt in `archetypes.ts`)
- World context: "You are in a moonlit magical forest. Strange sounds have been heard to the north. The player is searching for a lost artifact."
- Current scene tags: `forest`, `night`, `tense`, `magical`

### Memory across turns
- Every response writes a one-sentence observation to the NPC's memory log
- After every **10 turns**, the memory log is compressed into a 2-3 sentence summary
- The summary is included in all future prompts so the NPC "remembers" the conversation

### Trust and tension
Each NPC tracks hidden state that influences their tone:

| Value | Range | Effect |
|-------|-------|--------|
| `trust` | 0–100 (starts 50) | Higher = warmer, more forthcoming |
| `tension` | 0–1 (starts 0) | Higher = more anxious, shorter replies |

These shift based on what you say — the LLM decides the deltas each turn.

### Context sent to the LLM each turn
The app does **not** send the full conversation history. It sends:
- Persona prompt
- World facts
- **Last 8 turns** only
- Compressed memory summary
- Current trust/tension/mood
- Scene tags

This keeps token costs bounded and responses fast.

---

## 8. First-Person Mode

The runtime now starts with first-person movement enabled by default.

### Enable FPS mode

Open `apps/web/src/app/page.tsx` and find:
```tsx
const FPS_MODE_ENABLED = true;
```
Change to `false` if you want to go back to orbit-only mode:
```tsx
const FPS_MODE_ENABLED = false;
```
Save — hot reload activates it immediately.

### FPS controls

| Action | Control |
|--------|---------|
| **Move** | W / A / S / D or arrow keys |
| **Look** | Mouse (after clicking to lock) |
| **Unlock mouse** | Esc |
| **Walk speed** | 4 m/s |

> **Note:** OrbitControls and PlayerController conflict. When FPS mode is on, orbit controls are effectively overridden by the physics body.

### Player physics
The player has a Rapier `RigidBody` + `CapsuleCollider` — they collide with the ground and the four invisible perimeter walls. Gravity is applied (9.81 m/s²).

---

## 9. Developer Tools

### Navmesh debug overlay

To visualize the walkable area NPCs use for pathfinding:

In `page.tsx` find:
```tsx
<NavmeshDebug pathfinder={pathfinder} visible={false} />
```
Change to `visible={true}` — a semi-transparent green mesh appears over the walkable ground.

### Physics debug wireframes

In `page.tsx` find:
```tsx
<PhysicsWorld>
```
Change to:
```tsx
<PhysicsWorld debug={true}>
```
Rapier collision shapes render as colored wireframes.

### NPC state in browser console

The Zustand store is accessible for debugging:
```js
// In browser console — paste this
window.__ZUSTAND_STORE__ // not exposed by default

// Or add to page.tsx:
import { useCharacterStore } from '@/lib/character/store'
// Then: useCharacterStore.getState()
```

### Hot reload
Any file save triggers instant hot reload via Turbopack. No restart needed unless you change `package.json`.

---

## 10. Adding New Characters

### Step 1 — Define the archetype

In `apps/web/src/lib/character/archetypes.ts`, add an entry:

```ts
forest_guardian: {
  id: 'forest_guardian',
  displayName: 'Ryven',
  avatarAssetId: 'avatar_guardian_m',
  skeletonId: 'humanoid_standard_v1',
  facialRigId: 'face_rig_standard_52bs',
  voiceProfileId: 'en-US-DavisNeural',
  gestureSetId: 'gesture_set_stoic',
  movementProfileId: 'movement_patrol',
  conversationProfileId: 'guardian_v1',
  personaPrompt: `You are Ryven, an ancient forest guardian.
You speak in short sentences. You distrust strangers.
Warm up slowly over multiple exchanges.
Keep responses to 1-2 sentences.
Always respond in valid JSON matching the ActorTurn schema — no prose outside the JSON.`,
},
```

### Step 2 — Make it available to the setup flow

The live runtime now starts from the setup panel instead of a hardcoded `NPC_SPAWNS` list. The setup flow uses:

- `apps/web/src/components/ui/CharacterSetupPanel.tsx`
- `apps/web/src/app/api/character-setup/route.ts`
- `apps/web/src/app/page.tsx`

The setup flow generates or derives:

- a display name
- a short UI role label
- a content summary that explains the source material or original concept
- a persona/system prompt that tells the actor model how the character should behave

It then maps that character onto an available runtime archetype for visuals and voice.

### Step 3 — Add accent color

Accent color and role metadata should now live in archetype or runtime metadata, not in a local `ARCHETYPE_ACCENT` map.

For built-in characters, add them in:

```text
apps/web/src/lib/character/archetypes.ts
```

For generated runtime characters, provide them through runtime character details during spawn.

### Step 4 — Add a 3D model (optional)

Drop a GLB file at:
```
apps/web/public/avatars/avatar_guardian_m.glb
```

Register it in `apps/web/src/lib/character/gltfLoader.ts`:
```ts
export const AVATAR_ASSET_REGISTRY: Record<string, string> = {
  avatar_wizard_young_f: '/avatars/wizard_young_f.glb',
  avatar_scholar_old_m: '/avatars/scholar_old_m.glb',
  avatar_guardian_m: '/avatars/avatar_guardian_m.glb',  // add this
};
```

If no GLB is provided, the character renders as the glowing capsule placeholder automatically.
Generated GLB avatars are also normalized to a consistent adult height on load so imported characters do not appear miniature or oversized by default.

---

## 11. Generating Scenes with AI

The Director model can generate a full `SceneSpecDraft` from a text prompt, validate it, critique it, and compile it to a `CompiledSceneManifest` — all in one call.

### API endpoint

```
POST /api/generate-scene
Content-Type: application/json

{
  "prompt": "A tense midnight castle courtyard with a nervous informant",
  "config": {
    "maxRefinementIterations": 3,
    "approvalThreshold": 0.65
  }
}
```

### Response

```json
{
  "result": {
    "ok": true,
    "manifest": { ... CompiledSceneManifest ... },
    "draft": { ... SceneSpecDraft ... },
    "critique": {
      "rubric": {
        "prompt_alignment": 0.9,
        "mood_alignment": 0.85,
        "spatial_legibility": 0.8,
        "npc_accessibility": 0.75,
        "prop_balance": 0.7,
        "performance_budget": 0.95,
        "interaction_readiness": 0.8,
        "overall_score": 0.82
      },
      "approved": true,
      "hard_failures": [],
      "soft_suggestions": ["Consider adding ambient audio to reinforce tension"],
      "revision_instructions": ""
    },
    "iterations": 2
  }
}
```

### What the pipeline does

```
POST /api/generate-scene
  │
  ├─ Director LLM (temp 0.8) → SceneSpecDraft JSON
  │     ↓
  ├─ SceneValidator (deterministic) → checks assets, connectors, budget
  │     ↓ if invalid → return 400
  │
  ├─ Loop (max 3×):
  │   ├─ Critic LLM (temp 0.3) → CritiqueReport (7-dimension rubric)
  │   ├─ if approved → break
  │   └─ Director LLM → revised SceneSpecDraft
  │         ↓
  └─ Compiler (world-engine) → CompiledSceneManifest
```

### Validate and critique an existing draft

```
POST /api/scene-critique
Content-Type: application/json

{
  "draft": { ... SceneSpecDraft ... },
  "prompt": "The original user prompt for alignment scoring"
}
```

Returns `{ validation, critique }`.

---

## 12. API Reference

All routes are in `apps/web/src/app/api/`.

### `POST /api/actor-turn`
Get a single NPC dialogue response.

**Body:**
```json
{
  "context": {
    "personaSummary": "You are Elara...",
    "worldFacts": ["You are in a moonlit forest"],
    "recentTurns": [{ "role": "player", "text": "Hello", "timestamp": 0 }],
    "memorySummary": "",
    "playerUtterance": "What do you know about the artifact?",
    "sceneTags": ["forest", "night"],
    "characterState": { "trust": 50, "tension": 0, "mood": "neutral" }
  }
}
```

**Response:**
```json
{
  "turn": {
    "spoken_text": "The artifact you seek... I've seen it glow at the northern clearing.",
    "emotion": "calm_supportive",
    "gesture": "gesture_point",
    "movement_intent": "face_player",
    "memory_write": "Player is searching for the artifact near the northern clearing.",
    "state_delta": { "trust": 2, "tension": 0.05 }
  }
}
```

### `POST /api/generate-scene`
Full Director → Validator → Critic → Compile pipeline.

**Body:** `{ "prompt": string, "config"?: { maxRefinementIterations, approvalThreshold } }`
**Response:** `{ "result": OrchestratorResult }`

### `POST /api/scene-critique`
Validate + critique an existing scene draft.

**Body:** `{ "draft": SceneSpecDraft, "prompt": string }`
**Response:** `{ "validation": SceneValidationResult, "critique": CritiqueReport }`

### `POST /api/character-setup`
Generate per-character identity, content summary, and persona prompt from user descriptions.

**Body:** `{ "count": number, "prompts": string[] }`
**Response:** `{ "characters": CharacterSetupDefinition[] }`

### `POST /api/character-pipeline`
Run the generated-character asset pipeline.

**Body:** `{ "characters": CharacterInput[], "options"?: CharacterPipelineOptions }`
**Response:** `{ "results": CharacterPipelineResult[] }`

## 13.5 Runtime + Background 3D Integration

This project is easiest to reason about as two connected systems:

### Interactive runtime

This is the live browser experience in `apps/web`:

- character setup UI
- world title and camera controls
- NPC spawning
- player interaction
- dialogue and speech
- avatar rendering

Primary runtime entrypoint:

```text
apps/web/src/app/page.tsx
```

### Background generation pipeline

This is the server-side asset-preparation path:

```text
character prompt
-> character setup
-> concept image generation
-> image-to-3D
-> optional facial rigging
-> optional later rigging
-> generated avatar proxy
-> runtime avatar swap
```

Primary background pipeline code:

```text
apps/web/src/lib/character-pipeline/
```

### How they connect

At startup:

1. the setup panel collects the requested characters
2. `/api/character-setup` produces runtime-safe character definitions
3. those definitions spawn live NPCs immediately in the runtime
4. `/api/character-pipeline` runs in parallel to produce generated assets
5. when a generated GLB is ready, the runtime rewrites it through `/api/generated-avatar`
6. the NPC swaps from placeholder or baseline avatar to the generated avatar when the GLB is usable

### Why the separation matters

The runtime should stay usable even if the background pipeline is slow or partially failing.

That means:

- the scene can still start with placeholders
- dialogue does not depend on 3D generation finishing
- provider failures should degrade to fallback avatars, not a broken scene
- the browser should load generated assets through the app origin instead of third-party signed URLs directly

### Recommended service boundary for the separate 3D rendering project

If you are combining this repo with a separate background 3D rendering/generation project, keep the interface at the HTTP/service layer instead of coupling the repos directly.

Recommended shape:

```text
apps/web
-> /api/character-pipeline
-> external image generation service
-> external image-to-3D service
-> external facial-rigging service
-> /api/generated-avatar
-> CharacterAvatar runtime
```

That gives you:

- local frontend/runtime iteration without waiting on heavy generation code
- interchangeable providers
- easier GX10 or remote GPU hosting later
- clear fallback behavior when one background stage fails

### Current practical contract points

- setup definitions:
  - `POST /api/character-setup`
- generated asset pipeline:
  - `POST /api/character-pipeline`
- same-origin generated asset loading:
  - `GET /api/generated-avatar?source=...`
- optional facial rigging:
  - `POST {FACIAL_RIG_SERVICE_URL}/facial-rig`

### Combining with the background 3D rendering project

If the other project owns heavy 3D generation, keep this repo as:

- the orchestration and runtime layer
- the user-facing interaction layer
- the speech/dialogue layer
- the same-origin asset-serving layer

And let the other project own:

- offline or GPU-heavy rendering
- mesh generation
- facial rigging
- post-processing or asset baking

That division keeps both projects simpler and easier to test independently.

---

## 13. Troubleshooting

### Actor-turn errors in chat
If the NPC responds with an error bubble, check:
1. `apps/web/.env.local` exists (not `.env.local.example`)
2. `OPENROUTER_API_KEY` is set and valid
3. The model in `OPENROUTER_ACTOR_MODEL` is available on your OpenRouter account
4. The backend error message shown in chat for the exact failing cause

### NPCs aren't visible
- Scroll out with the mouse wheel
- Right-click drag to re-center the view
- Generated/setup-driven NPCs now spawn in randomized front-of-camera positions with spacing constraints, so they should still appear near the scene center instead of at one fixed pair of coordinates
- If avatar `.glb` files are missing, you should still see glowing placeholder characters instead of a crash
- During generated-avatar loading, check the runtime status pill and network/server logs before assuming spawn failed

### Clicking NPC does nothing
- Click the **glowing capsule body** or the **name plate area**
- If the click target feels too small, there's an invisible wide cylinder on each NPC — try clicking slightly wider around the character

### TTS not speaking
- Check `NEXT_PUBLIC_AZURE_SPEECH_KEY` is set in `apps/web/.env.local` (not the root `.env`)
- If no Azure key: the app falls back to browser `SpeechSynthesisUtterance` (robotic voice) — this is expected
- Check browser hasn't blocked audio — click anywhere on the page to unblock autoplay

### Mouth not moving during speech
- Azure lip sync prefers speech morph targets first and falls back to jaw-bone animation only when no supported speech morphs are present
- If speech audio works but the face stays static, the avatar likely has neither compatible speech morph targets nor a detectable jaw bone
- If generated avatars should support real viseme-driven lip sync, configure `FACIAL_RIG_SERVICE_URL` so the pipeline can produce a facial-rigged GLB
- Generated avatars are normalized for height automatically, but lip sync still depends on the imported mesh exposing either usable speech morphs or a jaw rig
- The browser console now logs lip-sync diagnostics during speech so you can see whether Azure viseme frames arrived and whether the avatar exposes a usable speech rig

### Push-to-talk not working
- Requires `NEXT_PUBLIC_AZURE_SPEECH_KEY`
- Browser will ask for microphone permission on first use — allow it
- Speak clearly and wait 1-2 seconds for recognition to complete

### Hot reload not working
- Save the file again
- If the browser is stuck, hard refresh (`Ctrl+Shift+R`)
- If the server crashed, restart with `pnpm dev`

### `@world-gen/asset-registry` not found
```bash
pnpm install
```
Then restart the dev server.

### Convex errors in console
Set `NEXT_PUBLIC_CONVEX_URL` in `.env.local` and run `npx convex dev` to generate the client API, or ignore — the app fully works without Convex and persistence stays unavailable.

### Need the runtime interaction flow?
See [Character Interaction Guide](./CHARACTER_INTERACTION.md).

### Generated avatar proxy issues
- Generated avatars are fetched through `/api/generated-avatar`, not direct Meshy signed URLs in the browser
- The proxy only allows approved upstream hosts. If you switch providers, set `GENERATED_AVATAR_ALLOWED_HOSTS` in `apps/web/.env.local`
- Local facial-rig service outputs on `127.0.0.1` and `localhost` are now accepted by default so cached rigged avatars can still be proxied through the app
- If a generated avatar does not appear, check the pipeline status text plus proxy/GLTF errors in the logs
- Placeholder fallback means the character still counts as rendered and the scene can continue
- A placeholder result usually means the generated mesh fetch failed, the proxied asset was unavailable, or the GLB could not be parsed cleanly
- If a character unexpectedly reuses an older generated mesh, clear `apps/web/.cache/character-pipeline-cache.json` to force a fresh asset pipeline run

### GX10 stage failures
- If you are using a GX10-backed remote service, check that the specific GX10 service URL is reachable from your local machine
- Keep failures stage-specific: image generation, image-to-3D, facial rigging, and planner/model-serving should fail independently
- A GX10 failure should not stop the runtime from falling back to earlier generated assets, archetype avatars, or placeholders

## 14. GX10 Integration

The GX10 plan is documented in:

- [../docs/architecture/gx10-background-generation.md](../docs/architecture/gx10-background-generation.md)

The short version is:

- use the GX10 as a remote ARM64 GPU host
- keep `apps/web` local
- move background generation to service containers on the GX10
- preserve the current HTTP service boundaries and runtime fallbacks

---

## Project Structure (quick reference)

```
world-gen/
├── apps/web/
│   ├── app/
│   │   ├── page.tsx              # Root route — character runtime
│   │   ├── preview/page.tsx      # Deterministic compiled-scene preview shell
│   │   └── runtime/page.tsx      # Runtime alias route
│   └── src/
│       ├── app/
│       │   ├── page.tsx              # Main character scene — edit spawns and camera here
│       │   ├── providers.tsx         # Convex provider wrapper
│       │   └── api/
│       │       ├── actor-turn/       # NPC dialogue endpoint
│       │       ├── generate-scene/   # Full scene generation pipeline
│       │       └── scene-critique/   # Validate + critique a scene draft
│       ├── components/
│       │   ├── npc/
│       │   │   ├── NPCCharacter.tsx  # NPC labels, click, indicators
│       │   │   ├── CharacterAvatar.tsx # GLTF or placeholder geometry
│       │   │   └── NPCManager.tsx    # Spawns all NPCs
│       │   ├── player/
│       │   │   └── PlayerController.tsx # FPS movement (disabled by default)
│       │   ├── world/
│       │   │   ├── PhysicsWorld.tsx  # Rapier wrapper + static colliders
│       │   │   └── NavmeshDebug.tsx  # Green navmesh overlay (dev)
│       │   └── ui/
│       │       ├── DialogueOverlay.tsx # Chat UI + push-to-talk
│       │       ├── ControlsHUD.tsx   # Top-left controls hint
│       │       ├── SceneTitle.tsx    # Fade-in title card
│       │       └── WorldSelect.tsx   # Save/resume world modal (needs Convex + generated client API)
│       └── lib/
│           ├── character/            # Types, store, archetypes, GLTF, animation
│           ├── actor/                # LLM dialogue context + OpenRouter call
│           ├── voice/                # Azure Speech TTS + STT
│           ├── nav/                  # Navmesh builder, pathfinder, hook
│           ├── scene/                # Scene DSL, Director, Critic, orchestrator
│           └── persistence/          # Convex sync hook
├── packages/
│   ├── scene-schema/             # Canonical Zod types for SceneSpecDraft
│   ├── world-engine/             # validateSceneSpec + compileScene
│   └── asset-registry/           # Module + prop catalog
└── convex/                       # Persistence backend (needs npx convex dev)
```
