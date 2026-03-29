# Agentic Pipeline Audit

**Date:** 2026-03-28
**Based on:** Live run `plan-c387e4641310` (moonlit forest, compiled successfully in 19.4s)

---

## What The Pipeline Actually Does Today

```
User Prompt
  → K2-Think-v2          Phase 1: generate SceneSpecDraft JSON
  → Preflight            Deterministic repairs (auto_layout, prop anchor fix)
  → Hermes loop          Phase 2: tool-calling refinement until compile_scene succeeds
  → compiled_manifest    Sent to frontend → R3F renderer
```

The pipeline **compiled** on this run. That means the core plumbing works. But there are serious structural gaps that prevent it from doing what it's supposed to do. Detailed breakdown below.

---

## Issue 1: No Characters — Ever

**Severity: Critical. The scene "wizard companion" produced 0 NPCs.**

### What exists in the schema
- `AnchorKind` includes `"character_spawn"` (scene-schema `core.ts`)
- `RuntimeSocketRole` includes `"npc_spawn"` (scene-schema `core.ts`)
- The compiled manifest correctly emits `npc_spawn` sockets (e.g. `m2.npc_spawn_01` at `[0, 0, -15]`)

### What does NOT exist
- `SceneSpecDraftEnvelope` has no `characters` array — in Python contracts or TypeScript schema
- No `list_characters`, `place_character`, or any character tool in the tool spec list
- `executePlanningToolCall` switch in `world-engine/src/tools.ts` has zero character cases
- K2 system prompt (line 83 of `planner.py`) explicitly says: *"Character archetypes are a web-layer concept"* — so K2 never even tries
- Hermes has no tool to call to place a character

### What happens instead
The compiler does emit `npc_spawn` sockets from the module registry metadata (e.g. clearing_B has a built-in npc spawn point). But nothing ever populates those sockets. The frontend receives a manifest with `runtime_surfaces.sockets[role=npc_spawn]` at a world position, but no character data to put there.

### Root cause
Characters were architected (socket roles, anchor kinds) but never implemented in the generation pipeline. The DSL never declared a characters array, so neither K2 nor Hermes has a way to request one.

### Fix required
1. Add `characters` array to `SceneSpecDraftEnvelope` (Python contracts + TypeScript scene-schema)
2. Add to K2 system prompt: example of character placement with `character_archetype` and `spawn_anchor` fields
3. Add tools: `list_character_archetypes`, `place_character` (or at minimum just validate it in compile_scene)
4. Add character slot to `executePlanningToolCall`
5. Add validation rule: if prompt mentions a companion/character and no characters are in the draft, emit a warning

---

## Issue 2: Hermes Draft State Is Partially Broken

**Severity: High. Hermes calls tools with a stale draft.**

### How it works correctly
`working_draft` is updated **only** after `auto_layout_scene`:
```python
# planner.py line ~730
if tool_name == "auto_layout_scene" and result.get("ok"):
    working_draft = _apply_auto_layout_result(working_draft, result)
```

### How it breaks
For every other tool — `suggest_prop_placements`, `validate_scene`, `inspect_scene` — the result is appended to the conversation as a `tool` message, but `working_draft` is never mutated. So:

1. Hermes calls `suggest_prop_placements` → gets back `[{ prop_id: lantern_hanging, anchor_ref: m1.anchor_lantern_02 }]`
2. Hermes calls `validate_scene` next
3. `planner.py` injects `working_draft.model_dump()` into the arguments — this is the **old draft**, props unchanged
4. Hermes sees the tool response in conversation history, so it "knows" what was suggested, but the actual draft being evaluated has not changed

### Why it didn't fail this run
Gemini 3 Flash is good at reasoning through tool history and making the right next call even when state is stale. K2's draft was already clean enough that auto_layout + direct compile worked in 3 turns. But with a messier draft (wrong module IDs, broken anchors), this stale-state bug causes Hermes to loop without making real progress — which is exactly what happened with `mistral-small` (9 turns, max_iterations).

### Fix required
After `suggest_prop_placements` returns ok, apply the suggestions to `working_draft`:
```python
# After suggest_prop_placements:
if tool_name == "suggest_prop_placements" and result.get("ok"):
    working_draft = _apply_prop_suggestions(working_draft, result)
```

Write `_apply_prop_suggestions` to merge the returned placements into `working_draft.props`.

---

## Issue 3: Connector Gap — Modules Are Touching, Not Spaced

**Severity: Medium. Affects walkability and visual quality.**

### What the manifest shows
```json
"connections": [{
  "from": { "module_instance_id": "m1", "connector_id": "exit_north", "world_position": [0, 0, -6] },
  "to":   { "module_instance_id": "m2", "connector_id": "entry_south", "world_position": [0, 0, -6] }
}]
```
Both connectors are at `[0, 0, -6]`. This is technically valid (connector positions match = connected), but m1 is at `[0,0,0]` with size `[12,4,12]` and m2 is at `[0,0,-15]` with size `[18,4,18]`. The boundaries are:
- m1 south edge: z = +6, north edge: z = -6
- m2 south edge: z = -15 + 9 = -6, north edge: z = -15 - 9 = -24

So m1's north wall and m2's south wall share z = -6. They're touching (no gap, no overlap). This is actually correct spatial placement — but the connector world positions being identical is a compiler quirk, not a bug. The inspector reported `distance: 0` which means they're perfectly flush.

### Actual issue
`inspect_scene` reports `connector_gaps: [{ from: "m1.exit_north", to: "m2.entry_south", distance: 0 }]`. Distance 0 should mean "perfectly connected" but the tool is emitting it as a gap entry. This is misleading — the inspector is flagging a successful connection as an issue.

### Fix required
In `world-engine/src/tools.ts` `inspectScene()`: only emit a connector gap entry if `distance > threshold` (e.g. > 0.1). Distance 0 is a successful connection, not a gap.

---

## Issue 4: K2 Thinking Is Not Being Captured

**Severity: Low for correctness, but important for debuggability.**

### What happened
`k2_thinking: null` in the trace. K2-Think-v2 ran for 11.7 seconds but returned no `<think>` block.

### Why
K2-Think-v2 sometimes emits thinking in `<think>` tags, sometimes doesn't. The extraction in `k2_think.py` correctly looks for `<think>...</think>` but K2 may:
1. Return thinking inline (no tags)
2. Return thinking in a separate response field (not `choices[0].message.content`)
3. Not emit thinking at all for short/confident generations

### Investigation needed
Add a raw response dump to see what K2 actually returned:
```python
# In k2_think.py generate(), before parsing:
import logging
logging.getLogger("k2_think").debug("raw response: %s", json.dumps(raw)[:2000])
```
Check if K2 returns a `reasoning_content` field (some providers put thinking there instead of inline).

---

## Issue 5: Critic Loop Is Not Running

**Severity: Medium. The quality feedback loop is off by default.**

### The design
After a successful compile, the system was supposed to:
1. Screenshot the rendered scene
2. Feed the screenshot + prompt to a vision model
3. Get a critique
4. If issues found, re-run K2 with the critique
5. Re-run Hermes, get a better manifest

### Current state
- `SCENE_FEEDBACK_ENABLED` env var controls this — it's not set in `.env`, so it defaults to `False`
- Even when enabled, the critique is a free-text string (`feedback_critique`), not a structured `CritiqueReport`
- `CritiqueReport` with `SceneQualityRubric` scores is defined in contracts but never populated by the planner
- The TypeScript critic (`criticModel.ts`) is marked `@deprecated` and never called
- The visual feedback loop depends on the web app taking a screenshot and calling `/api/scene-feedback`, which only happens from the frontend after rendering — the Python orchestrator can't trigger this

### What `planner_trace` shows
```json
{ "feedback_critique": null, "critique": null }
```
Neither is populated.

### Fix required
- Either: wire up `SCENE_FEEDBACK_ENABLED` and point it at an OpenRouter vision model, or
- Implement a lightweight text-only critic (no screenshot): call a cheap model with just the manifest JSON and prompt, ask "does this scene match the intent?"
- Return a proper `CritiqueReport` with rubric scores to the frontend

---

## Issue 6: The Scene Has No "Wizard" Presence At All

**Severity: Stems from Issue 1 but worth calling out separately.**

The prompt was "moonlit forest with **a wizard companion**". The compiled scene:
- ✓ moonlit atmosphere (night_fog_soft / moonlit_blue)
- ✓ magical forest modules
- ✓ rune_obelisk prop (thematic, good)
- ✗ No character archetype for wizard
- ✗ No spawn point occupied
- ✗ No dialogue profile
- ✗ No behavior profile

The scene is spatially correct but narratively empty. This is the most visible failure from a product standpoint.

---

## Issue 7: `scene_id` Is Always `moonlit-forest-v0` (Fallback Seed)

**Severity: Low, but suspicious.**

The scene_id in this run is `moonlit-forest-v0` — that's the seed scene ID. This means either:
1. K2 returned valid JSON that happened to match the seed's scene_id (unlikely — the seed scene_id is hardcoded in `_SEED_SCENE_DRAFT` in `planner.py`)
2. K2's output was parsed but then K2 returned the seed's exact value
3. **Most likely:** K2 returned the scene_id as `moonlit-forest-v0` (from the example in the system prompt we fixed)

After the prompt fix (replacing `"..."` with real example values), K2 is now copying the example scene_id `moonlit-forest-v0`. Need to update the example to use a clearly-labeled placeholder like `"your-scene-slug-here"` or just a generic example name that doesn't look like a real scene.

---

## What Actually Works Well

- **K2 generates structurally valid JSON** — correct module IDs, valid anchor refs, correct atmosphere
- **Preflight is solid** — auto_layout fixed the positions before Hermes ran
- **Hermes + Gemini 3 Flash is fast** — 3 tool calls, 7.6 seconds, compiled on first attempt
- **Compiled manifest is complete** — render_plan with template recipes, runtime_surfaces with walkable footprints and sockets, budget metadata, full world positions
- **Tool bridge works** — Python → Next.js → world-engine roundtrip is reliable
- **The render pipeline exists** — template_id, theme_variant, scatter_layers are all present in the render plan

---

## Priority Fix List

| Priority | Issue | File(s) | Effort |
|---|---|---|---|
| P0 | Add characters to DSL + K2 prompt + Hermes tools | `contracts.py`, `planner.py`, `tools.py`, `world-engine/tools.ts`, `scene-schema/core.ts` | Large |
| P1 | Apply `suggest_prop_placements` result to `working_draft` | `planner.py` `_hermes_refine_loop` | Small |
| P2 | Fix scene_id in K2 prompt example | `planner.py` `K2_SYSTEM_PROMPT` | Trivial |
| P2 | Fix connector gap false positive in inspector | `world-engine/src/tools.ts` `inspectScene()` | Small |
| P3 | Investigate K2 thinking format (separate field?) | `k2_think.py` | Small |
| P3 | Wire up critic loop (text-only, no screenshot) | `planner.py`, new critic client | Medium |
| P4 | Remove deprecated TypeScript orchestrators | `sceneOrchestrator.ts`, `directorModel.ts`, `criticModel.ts`, `refinementLoop.ts` | Trivial |

---

## The One Thing To Fix First

**Add a `characters` array to the DSL and K2 prompt.**

Without characters, the product doesn't deliver on its core promise. Everything else (critic loop, connector gap, state management) is polish. This is the only change that makes "wizard companion" actually produce a wizard.

Minimal version:
```json
"characters": [
  {
    "character_archetype": "young_wizard",
    "spawn_anchor": "m2.npc_spawn_01",
    "behavior_profile": "follow_nearby",
    "conversation_profile": "supportive_companion_v1"
  }
]
```

This gets passed through to the compiled manifest's `characters` array, which the frontend can then use to instantiate an NPC at `m2.npc_spawn_01` world position `[0, 0, -15]`.
