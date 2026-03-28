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
7. [What the NPCs Know](#7-what-the-npcs-know)
8. [First-Person Mode](#8-first-person-mode)
9. [Developer Tools](#9-developer-tools)
10. [Adding New Characters](#10-adding-new-characters)
11. [Generating Scenes with AI](#11-generating-scenes-with-ai)
12. [API Reference](#12-api-reference)
13. [Troubleshooting](#13-troubleshooting)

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

# Optional — Convex persistence (get a project at convex.dev)
NEXT_PUBLIC_CONVEX_URL=https://your-deployment.convex.cloud
```

**Without any keys:** The scene loads but dialogue returns an error bubble.
**With OpenRouter only:** Full LLM dialogue + browser speech synthesis (robotic voice).
**With Azure too:** Neural TTS voices + viseme-driven lip sync + push-to-talk microphone.

---

## 2. Running the App

```bash
pnpm dev
```

Opens at **http://localhost:3000**

> Changes to any source file hot-reload instantly — no restart needed.
> Only `package.json` changes (new deps) require restarting.

---

## 3. The Scene

When you open the app you'll see:

- A **dark moonlit grid** with atmospheric fog
- A **"Moonlit Forest"** title card that fades after 3 seconds
- **Two NPCs** glowing in the scene with large colored name plates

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

### Orbit mode (default)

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

1. **Click any NPC** (click the capsule body, name plate, or anywhere near them — there's a wide invisible click zone)
2. The **dialogue overlay** slides up from the bottom
3. The NPC's name appears at the top with a speaking/listening indicator

### Sending a message

- **Type** in the input box at the bottom → press **Enter** or click **Send**
- The NPC will show a "thinking…" indicator, then respond
- Response appears as a chat bubble with an emotion tag in italics (e.g. `[calm_supportive]`)
- Azure TTS speaks the response aloud while the subtitle floats above the NPC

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
- Every NPC response is spoken aloud using Azure Neural TTS
- Voice: Elara uses `en-US-JennyNeural`, Aldric uses `en-US-GuyNeural`
- Lip sync: Azure sends viseme events that drive facial blend shapes on real character meshes
- While speaking: green ring pulses above the NPC

### Push-to-talk (microphone input)
1. Open a conversation with an NPC
2. Click the **🎤 button** on the left of the input bar
3. Speak clearly — Azure STT captures one utterance
4. The recognized text is submitted automatically
5. The button turns **red 🔴** while listening

**Without Azure keys:** The 🎤 button still appears but will silently fail — use the text input instead.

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

By default the scene uses orbit camera. To switch to walking around:

### Enable FPS mode

Open `apps/web/src/app/page.tsx` and find:
```tsx
<PlayerController enabled={false} spawnPosition={[0, 0.5, 4]} />
```
Change to:
```tsx
<PlayerController enabled={true} spawnPosition={[0, 0.5, 4]} />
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

### Step 2 — Add a spawn in the scene

In `apps/web/src/app/page.tsx`, add to `NPC_SPAWNS`:

```ts
{
  instanceId: 'ryven_01',
  archetypeId: 'forest_guardian',
  spawnAnchor: 'anchor_npc_03',
  position: [-2.5, 0, -3] as [number, number, number],
  sceneRole: 'guardian',
},
```

### Step 3 — Add accent color

In `apps/web/src/components/npc/NPCCharacter.tsx`, add to `ARCHETYPE_ACCENT`:

```ts
const ARCHETYPE_ACCENT: Record<string, string> = {
  young_supportive_wizard: '#3b82f6',
  ancient_scholar: '#8b5cf6',
  forest_guardian: '#22c55e',  // green
};
```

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

---

## 13. Troubleshooting

### "Error — check console and verify .env.local is set up"
The NPC responded with an error bubble. Check:
1. `apps/web/.env.local` exists (not `.env.local.example`)
2. `OPENROUTER_API_KEY` is set and valid
3. The model in `OPENROUTER_ACTOR_MODEL` is available on your OpenRouter account

### NPCs aren't visible
- Scroll out with the mouse wheel
- Right-click drag to re-center the view
- The NPCs are at positions `[0, 0, -3]` and `[2.5, 0, -2]` — directly in front of the default camera

### Clicking NPC does nothing
- Click the **glowing capsule body** or the **name plate area**
- If the click target feels too small, there's an invisible wide cylinder on each NPC — try clicking slightly wider around the character

### TTS not speaking
- Check `NEXT_PUBLIC_AZURE_SPEECH_KEY` is set in `apps/web/.env.local` (not the root `.env`)
- If no Azure key: the app falls back to browser `SpeechSynthesisUtterance` (robotic voice) — this is expected
- Check browser hasn't blocked audio — click anywhere on the page to unblock autoplay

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
Set `NEXT_PUBLIC_CONVEX_URL` in `.env.local`, or ignore — the app fully works without Convex (persistence is just disabled).

---

## Project Structure (quick reference)

```
world-gen/
├── apps/web/src/
│   ├── app/
│   │   ├── page.tsx              # Main scene — edit spawns and camera here
│   │   ├── providers.tsx         # Convex provider wrapper
│   │   └── api/
│   │       ├── actor-turn/       # NPC dialogue endpoint
│   │       ├── generate-scene/   # Full scene generation pipeline
│   │       └── scene-critique/   # Validate + critique a scene draft
│   ├── components/
│   │   ├── npc/
│   │   │   ├── NPCCharacter.tsx  # NPC labels, click, indicators
│   │   │   ├── CharacterAvatar.tsx # GLTF or placeholder geometry
│   │   │   └── NPCManager.tsx    # Spawns all NPCs
│   │   ├── player/
│   │   │   └── PlayerController.tsx # FPS movement (disabled by default)
│   │   ├── world/
│   │   │   ├── PhysicsWorld.tsx  # Rapier wrapper + static colliders
│   │   │   └── NavmeshDebug.tsx  # Green navmesh overlay (dev)
│   │   └── ui/
│   │       ├── DialogueOverlay.tsx # Chat UI + push-to-talk
│   │       ├── ControlsHUD.tsx   # Top-left controls hint
│   │       ├── SceneTitle.tsx    # Fade-in title card
│   │       └── WorldSelect.tsx   # Save/resume world modal (needs Convex)
│   └── lib/
│       ├── character/            # Types, store, archetypes, GLTF, animation
│       ├── actor/                # LLM dialogue context + OpenRouter call
│       ├── voice/                # Azure Speech TTS + STT
│       ├── nav/                  # Navmesh builder, pathfinder, hook
│       ├── scene/                # Scene DSL, Director, Critic, orchestrator
│       └── persistence/          # Convex sync hook
├── packages/
│   ├── scene-schema/             # Canonical Zod types for SceneSpecDraft
│   ├── world-engine/             # validateSceneSpec + compileScene
│   └── asset-registry/           # Module + prop catalog
└── convex/                       # Persistence backend (needs npx convex dev)
```
