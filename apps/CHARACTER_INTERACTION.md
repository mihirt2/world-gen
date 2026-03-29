# Character Interaction Guide

Focused runtime guide for talking to characters in `apps/web`.

Primary reference:
- [GUIDE.md](./GUIDE.md) for setup, routes, and troubleshooting

Related context:
- [PROGRESS.md](./PROGRESS.md) for implementation status
- [REVIEW.md](./REVIEW.md) for review notes and known gaps

---

## 1. Where to interact

Run the app:

```bash
pnpm dev
```

Open:

- `/` - main character runtime
- `/runtime` - alias of the same runtime
- `/preview` - deterministic preview shell, not the live character conversation flow

The runtime source of truth is:

```text
apps/web/src/app/page.tsx
```

---

## 2. What you should see

On startup, the runtime should show:

- a character setup panel before the interaction begins
- your requested NPCs in the 3D scene after setup
- a bottom-right NPC count
- a `Build a World` button
- a `Worlds` button
- a top status pill for speech mode

If avatar `.glb` files are missing, characters should still appear as placeholder bodies instead of crashing.

For generated avatars, the browser now loads them through the app's same-origin proxy route:

```text
/api/generated-avatar
```

So users should expect generated avatar loading to behave like normal app asset loading, not a direct browser fetch from a Meshy signed URL.

Before the scene starts, the runtime asks who you want to meet. You can enter:

- a recognizable movie or TV character
- a brand-new original character description

The setup flow derives:

- display name
- role label
- content summary explaining the source material or concept
- persona/system prompt describing how the character should act
- a best-fit runtime voice choice for Azure TTS and browser speech fallback

The generated-asset pipeline also keeps a local cache at:

```text
apps/web/.cache/character-pipeline-cache.json
```

That cache is:

- case-insensitive
- exact on normalized descriptions when possible
- tolerant of short, very similar character names when there is no stronger description mismatch
- defensive about stale assets: expired signed URLs and unreachable cached local-service rigged URLs can be discarded automatically before a cache hit is reused

So repeated requests for the same character can reuse the prior 3D result instead of re-running Meshy every time.

The setup screen stays visible until each requested character is actually rendered in the scene, and talk/name/status overlays stay hidden until that render gate clears.

After you press `Start scene`, the runtime stays on that first/setup screen until each requested character is visibly rendered in the world.

---

## 3. Starting a conversation

To talk to a character:

1. Use the setup panel to choose how many characters you want.
2. Enter either a known movie/TV character or an original character description for each slot.
3. Start the scene.
4. Wait for the setup screen to clear once the characters are visibly rendered.
5. Click a character body, nameplate, or nearby click zone.
6. The dialogue overlay opens at the bottom of the screen.
7. The selected character becomes the active interaction target.

The runtime currently uses click interaction only. It does not require proximity, line-of-sight, or a gameplay interaction radius.

There is also a generated-asset pipeline scaffold behind the setup flow:

```text
user description
-> prompt generation
-> fal.ai FLUX concept art
-> Meshy 3D conversion
-> facial rigging / viseme rig
-> rigging
-> animation plan
-> runtime spawn
```

If you introduce an ASUS Ascent GX10, the cleanest integration is to keep this same logical pipeline and move the heavy middle stages onto GX10-hosted services. The runtime interaction flow should not change; only the provider behind image generation, image-to-3D, or facial rigging changes.

That pipeline currently exists as server-side code and API routes. It is not yet a fully completed in-scene asset-generation UX, but generated GLBs that do load are normalized to a consistent adult height before rendering.
The concept-image prompt is also biased toward complete head-to-toe humans so the downstream 3D step is less likely to return only the upper half of a body.

For actual 3D mesh generation, the runtime now expects a Meshy API key in `apps/web/.env.local`.
If you also configure `FACIAL_RIG_SERVICE_URL`, the pipeline will try to produce a viseme-ready facial-rigged GLB before any later body-rigging step.
Rigging can still stay on the manual Mixamo path after Meshy generates the GLB.

When a generated avatar is available, the runtime proxies the upstream asset through `/api/generated-avatar` before trying to render it. If that proxy stage or the downstream GLTF load fails, the character should fall back to the placeholder avatar instead of disappearing.
The proxy only accepts approved upstream hosts, so provider changes need a matching `GENERATED_AVATAR_ALLOWED_HOSTS` update in `apps/web/.env.local`.

You can end a conversation by:

- pressing `Esc`
- clicking `End Conversation`
- clicking a different NPC, which switches the active target

Switching characters also interrupts the current speech/audio response.

---

## 4. Sending a message by text

Text input is the default and most reliable interaction path.

Flow:

1. Click an NPC.
2. Type into the input field.
3. Press `Enter` or click `Send`.
4. The overlay shows `thinking...`.
5. The runtime sends your message to `/api/actor-turn`.
6. The returned actor turn updates character state and dialogue history.
7. The character response appears in the overlay and is spoken aloud.

Text input is available even when microphone input is not configured.

If `/api/actor-turn` fails, the normal response path is aborted and the overlay shows an in-chat error message instead.

---

## 5. Using the microphone

Microphone input is optional and requires Azure Speech configuration.

Required env vars:

```env
NEXT_PUBLIC_AZURE_SPEECH_KEY=...
NEXT_PUBLIC_AZURE_SPEECH_REGION=...
```

Behavior:

- The `MIC` button is enabled only when Azure Speech is configured.
- The runtime uses one-shot speech recognition, not continuous listening.
- Press the button, speak one utterance, then wait for recognition to finish.
- The recognized text is submitted as if you had typed it.

What to expect:

- `REC` appears while listening
- the character gets a listening indicator
- active speech is cancelled before microphone capture starts

If Azure Speech is not configured:

- the mic button stays disabled
- text input still works

---

## 6. How a character response works

The runtime interaction loop is:

```text
player input
-> build dialogue context
-> POST /api/actor-turn
-> parse ActorTurn JSON
-> update character mood/action/state
-> append dialogue history
-> optionally update memory summary
-> speak the response
-> drive visemes / mouth movement
-> clear speaking state
```

The returned actor payload includes fields such as:

- `spoken_text`
- `emotion`
- `gesture`
- `movement_intent`
- `memory_write`
- `state_delta`

That means a response can do more than print text. It can also:

- change the visible emotional tone
- trigger gestures or movement behavior
- modify trust/tension internally
- write a memory entry for later turns

---

## 7. What you see during a response

When a character is responding, you may see:

- a new NPC chat bubble in the overlay
- an emotion label above the NPC message
- a speaking indicator in the overlay header
- a green speaking ring above the NPC
- floating subtitle text above the NPC
- mouth movement from Azure viseme data, preferably through speech morph targets and otherwise through a jaw-bone fallback when the avatar rig supports it

When the runtime is listening for mic input, you may see:

- a listening indicator in the header
- a purple listening ring above the NPC
- `REC` on the mic button

---

## 8. Voice output modes

There are two speech-output modes.

### Azure Speech configured

The runtime uses Azure TTS and can emit viseme timing data for lip sync.

This gives you:

- neural voice output
- Azure viseme timing tied to speech playback
- facial speech animation through morph targets when available
- jaw-bone fallback motion when the avatar has no supported speech morph targets but does expose a detectable jaw rig
- per-character runtime voice selection that tries to fit the requested character, not just the base archetype
- browser-console diagnostics that report Azure viseme delivery and avatar speech-rig detection during playback

### Azure Speech not configured

The runtime falls back to browser speech synthesis for spoken responses.

This gives you:

- spoken output without Azure
- no Azure viseme stream
- more variable browser/device behavior

So:

- text conversation needs OpenRouter
- spoken output can fall back to browser TTS
- microphone input specifically needs Azure Speech

---

## 9. Character memory and continuity

During a session, each character keeps:

- recent dialogue turns
- memory entries
- a compressed memory summary
- trust, tension, and mood state

These values shape later responses.

Important limitation:

- conversational continuity exists in the runtime store
- full save/resume persistence is still conditional and not the default guaranteed path for every local run

Do not treat the current runtime as fully persistent unless Convex is configured and the persistence flow is intentionally being used.

---

## 10. World selection and persistence

The `Worlds` button is part of the runtime surface.

If Convex is configured correctly, it is intended to support world selection and save/resume behavior.

If Convex is not configured:

- the runtime still works
- characters still spawn locally
- the UI will indicate that persistence is unavailable

This means lack of persistence should not stop basic character interaction.

---

## 11. Known current limits

Current runtime limits you should expect:

- character spawns are still defined in the runtime page, not yet driven by full scene-manifest character data
- interaction is click-driven, not proximity-driven
- microphone input is one-shot, not streaming
- browser audio behavior can vary by permission and autoplay policy
- switching conversations interrupts active speech

These are current runtime constraints, not necessarily permanent product constraints.

---

## 12. If interaction is not working

Check these in order:

### Characters do not appear

- make sure you are on `/` or `/runtime`, not `/preview`
- check the bottom-right NPC count
- hard refresh once after code changes
- the setup screen should remain visible until characters finish rendering, so if you are still on the first screen the scene is still bootstrapping
- if GLB avatars are missing or proxy loading fails, you should still see placeholder characters

### Clicking does nothing

- click the body or the space around the NPC nameplate
- verify the dialogue overlay appears
- confirm the runtime shows a nonzero NPC count

### Text gets no response

- verify `OPENROUTER_API_KEY` is set in `apps/web/.env.local`
- check the browser console and server logs
- watch for the in-chat error message from `/api/actor-turn`; it now includes the backend error message when available

### Mic input does not work

- verify Azure Speech env vars are set
- grant browser microphone permission
- use text input if the mic button is disabled

### Generated character asset pipeline does not produce a final avatar

- verify `FAL_KEY` if concept generation is enabled
- optionally set `FAL_FLUX_MODEL` if you want a different FLUX variant than the default
- verify `MESHY_API_KEY` is set if hosted image-to-3D generation is enabled
- if you want generated avatars to expose speech morph targets for Azure visemes, set `FACIAL_RIG_SERVICE_URL`
- if using `mixamo_manual`, rigging will stop at manual handoff instructions by design and no `AUTO_RIG_SERVICE_URL` is needed
- generated avatar loads now go through `/api/generated-avatar`, not a direct Meshy signed URL in the browser
- cached local facial-rigging URLs are only reused if the local service output is still reachable
- if the proxy or GLTF stage fails, runtime should continue using a placeholder or baseline archetype avatar
- if you expected a fresh generated result but got an older one, clear `apps/web/.cache/character-pipeline-cache.json` to force regeneration
- if you are using a GX10-backed remote generation stack, verify the specific GX10 service is reachable and failing independently instead of assuming the whole runtime is broken

### Speech plays but the mouth stays static

- Azure viseme lip sync prefers speech morph targets first and falls back to jaw-bone animation only when no supported speech morphs are present
- if the avatar has neither usable speech morph targets nor a detectable jaw bone, speech audio can still play without visible mouth motion
- generated avatars need a successful facial-rigging stage to expose speech morph targets consistently; set `FACIAL_RIG_SERVICE_URL` if you want the pipeline to produce that asset automatically
- generated avatars are height-normalized automatically, but lip sync still depends on the imported rig exposing either morphs or a jaw bone

### Voice output does not play

- click once in the page to satisfy browser audio policy
- confirm whether the runtime is in Azure TTS mode or browser TTS fallback mode
- switching NPCs or ending conversation can intentionally cancel speech

---

## 13. Code references

Useful files for this interaction flow:

- `apps/web/src/app/page.tsx`
- `apps/web/src/components/ui/DialogueOverlay.tsx`
- `apps/web/src/components/npc/NPCManager.tsx`
- `apps/web/src/components/npc/NPCCharacter.tsx`
- `apps/web/src/components/npc/CharacterAvatar.tsx`
- `apps/web/src/lib/actor/dialogueContext.ts`
- `apps/web/src/lib/actor/actorModel.ts`
- `apps/web/src/lib/character/store.ts`
- `apps/web/src/lib/voice/azureSpeech.ts`
- `apps/web/src/lib/persistence/useWorldSync.ts`

---

## 14. Combining With The Background 3D Project

If you are integrating this runtime with a separate background 3D rendering or generation project, the clean boundary is:

```text
interactive runtime
<-> HTTP asset-generation services
<-> generated avatar proxy
```

### What this repo should keep owning

- character setup flow
- live NPC runtime state
- dialogue and speech
- player interaction
- render gating and fallback behavior
- same-origin generated asset loading through `/api/generated-avatar`

### What the background 3D project can own

- concept rendering
- image-to-3D
- facial rigging
- offline asset cleanup
- heavy GPU processing

### Runtime contract

The runtime does not need to know how the 3D project internally works.
It only needs stable outputs:

- character setup metadata from `/api/character-setup`
- generated asset results from `/api/character-pipeline`
- a renderable GLB URL that can be proxied through `/api/generated-avatar`

### Practical flow

```text
user chooses characters
-> runtime spawns live NPCs
-> background 3D project produces generated GLBs
-> runtime proxies those GLBs through /api/generated-avatar
-> CharacterAvatar swaps to the generated mesh when valid
```

### Why this is the right split

- interaction stays responsive even while generation is running
- GPU-heavy work stays out of the browser/runtime loop
- fallback behavior remains local and predictable
- the 3D project can evolve independently as long as it keeps the output contract stable
