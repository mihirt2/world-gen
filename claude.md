DISCLAIMER: I am working on the characters/voice part of the project and I need to integrate with the rest of the 3d Gen later.

CURRENT STATUS NOTE (2026-03-28):
This file is the original design brief and still contains aspirational sections.
Treat `README.md`, `docs/architecture/*.md`, and the shared package/source code as the source of truth for the current implementation state.


UI component composition spec

Build a persistent 3D runtime engine with a constrained scene DSL, then let two LLM roles collaborate over that DSL to produce and refine a scene.
 Do not let the models freely write arbitrary runtime code on every user prompt. Let them operate over a structured world description that your engine knows how to render, validate, and simulate.
The stack below is chosen because it is both modern and still clearly supported: React Three Fiber is current with React 19 support and is explicitly built for reusable interactive 3D components; Azure Speech supports speech synthesis visemes and 3D blend-shape animation output; recast-navigation-js supports runtime navmesh generation and Detour pathfinding APIs for dynamic environments; Convex is a stateful real-time sync platform; and OpenRouter exposes an OpenAI-compatible API surface with stateless request/response behavior and routing across models.
1. Product thesis
The product is not “an LLM writes a 3D app.”
 The product is a runtime world engine that supports:
user-authored scene intent
agentic scene planning and refinement
embodied characters
movement through a real 3D world
save/resume across worlds
multimodal interaction through voice and chat
The engine should behave like a small game engine specialized for:
scene composition
AI-driven characters
world-state persistence
browser delivery
The best framing is:
Prompt -> Scene Intent -> Scene DSL -> Scene Compiler -> Playable World -> Character Runtime -> Persistent World State
That is the architecture.

2. Top-level system architecture
There should be five major subsystems.
A. Client Runtime
This is the browser app that actually renders the world and handles movement, camera, UI, audio playback, lip sync, and local interaction.
B. Scene Orchestrator
This is the service layer that turns user intent into a scene plan, runs planner/critic/refiner loops, validates outputs, and emits a final compiled scene spec.
C. Asset + Module Registry
This is the catalog of all reusable world modules, prop modules, character archetypes, animation sets, anchor metadata, and scene constraints.
D. Character Service
This manages NPC persona prompts, dialogue context, memory, state updates, and mapping model outputs into movement/gesture/emotion intents.
E. World State / Persistence Layer
This stores worlds, sessions, actor memory, scene snapshots, event logs, and live state synchronization.

3. Recommended tech stack
Frontend and 3D runtime
Use:
TypeScript
Next.js
React
React Three Fiber
three.js
Tailwind CSS
zustand for client-local runtime state
framer-motion for non-3D UI polish
React Three Fiber is the right choice because it is explicitly a React renderer for three.js and is designed around reusable, self-contained, interactive components that react to state. Its docs also remain current with React 19 through the v9 line.
Physics and movement
Use:
@react-three/rapier for collisions and rigid-body integration
recast-navigation-js for navmesh generation/querying/pathfinding
optionally three-pathfinding for simpler initial authored navmesh cases
The reason to prefer recast-navigation-js over a super-thin helper alone is that it supports runtime navmesh generation and Detour APIs, which matters if you really want scene composition to be dynamic rather than fully fixed.
Voice and lip sync
Use:
Azure Speech SDK for STT
Azure Speech SDK for TTS
Azure viseme / 3D blend-shape events for facial animation
Azure is the strongest fit because Microsoft documents speech output with viseme IDs, SVG, or blend shapes, and explicitly documents 3D blend-shape animation as part of the speech synthesis workflow.
Persistence and realtime sync
Use:
Convex as the primary stateful sync layer
optionally blob/object storage for large media artifacts like cached previews, voice clips, thumbnails
Convex is a strong fit because it is explicitly positioned as a stateful sync platform with automatic real-time query updates.
LLM access layer
Use:
OpenRouter-compatible client interface
treat both K2-like planner and Hermes-like actor as model slots behind the same API abstraction
OpenRouter’s docs explicitly describe its API as very similar to the OpenAI Chat API and positioned as a normalized schema across models/providers. Its Responses API is stateless, which is useful because you should manage your own world and memory state rather than rely on opaque provider session state.
Backend/orchestration language
Use:
Python for orchestration, evaluation loops, offline content tooling, and any geometry/asset preprocessing
TypeScript for the main web runtime and Convex functions
Why split languages:
Python is still the better environment for heavier agent orchestration, evaluation, offline asset pipelines, and rapid experimentation.
TypeScript is the correct runtime language for a Next.js + R3F application and for Convex-native logic.
This is the split I would recommend:
browser and realtime app logic in TypeScript
agent orchestration and compilation services in Python

4. Repository layout
I would structure the repo like this:
repo/
 apps/
   web/                      # Next.js + R3F client
   ops-dashboard/            # internal scene/debug admin UI
 services/
   orchestrator/             # Python FastAPI service
   asset-pipeline/           # offline processing tools
 convex/
   schema.ts
   worlds.ts
   sessions.ts
   characters.ts
   events.ts
 packages/
   scene-schema/             # shared TS/JSON schema definitions
   asset-registry/           # static manifests generated offline
   ui-components/            # reusable UI widgets
   world-engine/             # client runtime modules
   npc-runtime/              # TS interfaces for actor actions
 content/
   worlds/
     magical_forest/
     castle_hallway/
   characters/
   props/
   animations/
   skyboxes/
The critical thing is that scene-schema and asset-registry become shared truth across the system.

5. The engine itself: what “UI engine” really means
The “UI engine” is not just normal UI widgets.
It is a world composition engine with these layers:
5.1 Scene DSL
This is the structured language the models operate on.
5.2 Scene Compiler
This turns a scene DSL document into a resolved, validated scene graph.
5.3 Runtime World Graph
This is the live instantiated scene in the client.
5.4 Interaction Runtime
This handles player input, NPC triggers, dialogue state, and system actions.
5.5 Presentation Layer
This is subtitles, prompts, overlays, debug panels, world select, save/resume, and session UI.
So when you say “engine,” what you are really building is a compiler + runtime + presentation shell.

6. The scene DSL
This is the most important concept in the whole project.
You need a representation that is:
expressive enough for agent planning
constrained enough for deterministic validation
easy to compile into a live scene
A good top-level schema looks like this:
{
 "scene_id": "uuid",
 "world_family": "magical_forest",
 "layout": {
   "modules": [
     {
       "module_id": "forest_path_A",
       "instance_id": "m1",
       "transform": { "position": [0,0,0], "rotation": [0,0,0], "scale": [1,1,1] }
     },
     {
       "module_id": "forest_clearing_B",
       "instance_id": "m2",
       "transform": { "position": [0,0,-18], "rotation": [0,1.57,0], "scale": [1,1,1] }
     }
   ],
   "connections": [
     { "from": "m1.exit_north", "to": "m2.entry_south" }
   ]
 },
 "atmosphere": {
   "skybox": "night_fog_soft",
   "lighting": "moonlit_blue",
   "fog_density": 0.25,
   "ambient_audio": "forest_wind_low"
 },
 "props": [
   {
     "prop_id": "lantern_hanging",
     "anchor_ref": "m1.anchor_lantern_02"
   }
 ],
 "characters": [
   {
     "character_archetype": "young_supportive_wizard",
     "spawn_anchor": "m2.anchor_npc_01",
     "behavior_profile": "follow_nearby",
     "conversation_profile": "supportive_companion_v1"
   }
 ],
 "ui": {
   "subtitle_mode": "bottom_center",
   "talk_prompt": true,
   "world_journal": true
 },
 "constraints": {
   "max_active_npcs": 3,
   "interaction_radius": 3.0
 }
}
The engine does not need arbitrary code generation if this language is rich enough.

7. Asset and module system
This is the part that makes “dynamic generation” real without requiring infinite custom code.
7.1 World modules
A world module is a reusable 3D chunk.
Each module should have:
module_id
mesh file
collision mesh
optional precomputed navmesh contribution
connector points
prop anchors
NPC anchors
lighting hooks
semantic tags
budget metadata
Example metadata:
{
 "module_id": "forest_clearing_B",
 "tags": ["forest", "conversation", "open_space", "night_friendly"],
 "connectors": [
   { "id": "entry_south", "type": "path", "localTransform": {} },
   { "id": "exit_north", "type": "path", "localTransform": {} }
 ],
 "anchors": [
   { "id": "anchor_npc_01", "type": "npc", "tags": ["conversation", "visible"] },
   { "id": "anchor_lantern_02", "type": "prop", "tags": ["hanging", "path_edge"] }
 ],
 "walkable_hints": ["central_zone", "perimeter_ring"]
}
7.2 Props
Each prop should declare:
valid anchor types
collision footprint
draw budget tier
theme tags
visual tags
7.3 Character archetypes
Each archetype is not just a mesh. It should include:
avatar asset id
skeleton compatibility
facial rig / blendshape compatibility
voice profile id
gesture set id
movement profile id
conversation profile id
7.4 Animation sets
Every humanoid character should use a shared normalized action vocabulary.
Core actions:
idle
turn_to_target
walk_to_anchor
follow_target
listen_neutral
talk_calm
talk_excited
point_forward
reassure_hand
small_step_back
look_around
This matters because the LLM should output semantic action tags, not raw animation control.

8. How the LLMs collaborate
You said you have two LLMs reachable through one API abstraction. Good. Then define roles, not free-form “agent swarm” chaos.
8.1 Role 1: Director model
This is the K2-style role.
Responsibilities:
parse user prompt
produce initial scene DSL draft
reason about high-level composition
enforce world coherence
respond to critic feedback by revising the spec
Inputs:
user prompt
target world family
module catalog summary
character catalog summary
scene constraints
prior critique list
Outputs:
candidate SceneSpecDraft
8.2 Role 2: Actor model
This is the Hermes-style role.
Responsibilities:
power NPC dialogue
output structured emotion/gesture/action tags
update character-local memory
optionally provide character-local aesthetic feedback during planning
Inputs:
actor persona
current world state summary
local scene summary
dialogue history
current player input
Outputs:
ActorTurn JSON
8.3 Role 3: Critic model
This can be either the director model reused in critic mode or a separate cheaper model.
Responsibilities:
score prompt alignment
score spatial clarity
score NPC accessibility
score visual density
flag incoherent or awkward choices
propose bounded revisions
Inputs:
scene draft
rendered preview metadata or preview image
user prompt
scene quality rubric
Outputs:
CritiqueReport
8.4 Role 4: Deterministic validator
This is not an LLM.
Responsibilities:
schema validation
asset existence
anchor compatibility
layout connectivity
walkability/path existence
scene budget
interaction safety rules
This should be normal code.
That is how collaboration avoids conflict:
Director proposes
Validator enforces hard rules
Critic scores quality
Director refines
Compiler finalizes
No shared freeform mutation of live state.

9. Scene quality evaluation
The critic agent is useless unless you define what “good” means.
You need a formal rubric. Something like:
{
 "prompt_alignment": 0.0,
 "mood_alignment": 0.0,
 "spatial_legibility": 0.0,
 "npc_accessibility": 0.0,
 "prop_balance": 0.0,
 "performance_budget": 0.0,
 "interaction_readiness": 0.0,
 "overall_score": 0.0
}
9.1 Hard failures
If any of these fail, the draft is rejected immediately:
missing assets
invalid anchors
disconnected layout
no player-to-NPC path
too many draw-heavy assets
no valid spawn area
9.2 Soft quality scores
These are optimization targets:
scene too empty
scene too cluttered
NPC too far from initial focal area
path composition is dull
atmosphere mismatched to prompt
too many competing focal props
9.3 Optional vision loop
If you want the system to “see the visual,” then do this:
compile the candidate scene
render one or more previews offscreen
pass previews plus the prompt and scene metadata to the critic model
incorporate critique into another refinement pass
That is the correct place for visual evaluation.
Do not make the critic inspect live runtime continuously. Make it inspect candidate drafts.

10. Scene generation algorithm
This is the actual algorithm from prompt to world.
Step 1: Intent extraction
The director model parses:
environment type
scene mood
desired characters
interaction tone
object motifs
complexity level
Example:
 “Moonlit magical forest, child wizard companion, glowing lanterns, slightly tense but not horror.”
Step 2: Candidate scene draft
The director outputs:
world family choice
layout motif
candidate module sequence
atmosphere preset
NPC archetypes
prop counts / categories
UI feature toggles
Step 3: Constraint validation
The deterministic validator checks:
module compatibility
connector graph validity
asset availability
budget fit
walkability
Step 4: Scene refinement
The critic scores the draft.
 The director revises.
 Repeat for at most 2 to 4 iterations.
Step 5: Resolution
The compiler resolves:
exact module instances
anchor assignments
final transforms
prop placements
NPC spawn anchors
navmesh generation or merge
Step 6: Runtime scene assembly
The client loads:
geometry
collision meshes
navmesh
props
characters
audio
skybox
UI overlays
Step 7: Runtime interaction
Player moves.
 NPCs animate and pathfind.
 Dialogue loop runs.
 State updates persist.
That is the entire engine loop.

11. Runtime scene compiler
The compiler is the heart of the system.
It should have these submodules:
11.1 Layout resolver
Given the chosen modules and connection graph:
computes world transforms
aligns connectors
detects overlap
ensures contiguous space
11.2 Anchor resolver
Given prop requests and character spawn requests:
finds compatible anchors
scores them
allocates the best options
marks occupancy
11.3 Navmesh builder/merger
If modules are authored with compatible nav data, merge them.
 If not, run runtime navmesh generation using recast-navigation-js over the resolved geometry. The library explicitly supports runtime navmesh generation and Detour querying.
11.4 Presentation resolver
Applies:
lighting preset
fog
atmosphere
subtitle style
voice mode
interaction prompts
11.5 Budget manager
Before the scene is accepted, estimate:
visible prop count
triangle budget
active NPC count
pathfinding budget
animation budget
This is where you prevent the critic from “improving” the scene into a slideshow.

12. Character system
This needs to be explicit because characters are where most projects become fake-looking.
A character is a composition of six layers.
12.1 Avatar layer
Contains:
mesh / material assets
skeleton
face rig / blendshapes
named attachment points
12.2 Animation layer
Contains:
clip library
animation graph
blending rules
motion overlays
12.3 Movement layer
Contains:
locomotion controller
pathfinding target
local avoidance policy
idle/patrol/follow behavior rules
12.4 Dialogue layer
Contains:
system persona
conversation memory
context trimming/summarization
structured response parser
12.5 Interaction layer
Contains:
interaction radius
line-of-sight checks
turn-to-face rules
talk prompt rules
12.6 State layer
Contains:
trust
current mood
last focal target
local memory
scene role
12.7 Character action vocabulary
This is how you stop things from looking stupid.
The model should only choose from a controlled action vocabulary like:
face_player
take_small_step_closer
hold_position
walk_to_anchor
look_at_object
listen_neutral
talk_calm
talk_excited
gesture_reassure
gesture_point
gesture_shrug
The runtime maps these to actual clips and motion logic.
That is how characters become dynamic without the model directly driving bones.

13. Dialogue runtime and model I/O
13.1 Actor prompt contract
The actor model should return strict JSON:
{
 "spoken_text": "Stay close. I heard it too, but it sounds farther away now.",
 "emotion": "calm_supportive",
 "gesture": "gesture_reassure",
 "movement_intent": "face_player",
 "memory_write": "Player became uneasy after hearing movement in the trees.",
 "state_delta": {
   "trust": 1,
   "tension": -0.05
 }
}
13.2 Dialogue request context
Do not send raw full history every turn.
 Send:
actor persona summary
world-local facts
last N turns
compressed memory summary
current player utterance
current scene tags
13.3 Voice path
Use Azure Speech SDK:
STT from push-to-talk or held mic
TTS from returned spoken_text
viseme/blend-shape events to drive face animation
Microsoft explicitly documents blend-shape output alongside speech synthesis for avatar animation.

14. Client runtime architecture
The web client should be split into these systems:
14.1 SceneCanvas
Owns the R3F canvas, renderer, camera, frame loop, postprocessing.
14.2 WorldRoot
Owns loaded modules, props, atmosphere, navmesh, and scene graph attachment.
14.3 PlayerController
Owns input mapping, movement, collision, camera follow, interaction detection.
14.4 NPCManager
Owns character instantiation, animation state transitions, path requests, dialogue trigger state.
14.5 DialogueOverlay
Owns subtitles, push-to-talk UI, listening indicator, streaming response UI.
14.6 WorldHUD
Owns world selector, save/resume, debug state, optional memory journal, settings.
14.7 SyncBridge
Owns Convex subscriptions, mutations, local reconciliation, and optimistic updates.

15. Persistence model
Convex should store the canonical app state.
I would define collections like:
worldTemplates
worldInstances
sceneSpecs
sceneSnapshots
playerStates
characterInstances
characterMemories
conversationTurns
worldEvents
previewArtifacts
15.1 Event-sourced plus snapshot model
Store both:
append-only event log
periodically compacted snapshot
Why:
easy resume
easy debugging
easy memory summarization
easy world versioning
15.2 World switching
If a user leaves one world and enters another:
persist the current worldInstance
close live subscriptions to that instance
open the target world instance
rehydrate scene from the latest snapshot + unresolved events
Convex’s realtime model is a good fit for this because it automatically pushes query updates to subscribed clients.

16. Agent collaboration protocol
This should be formalized so you do not get nonsense collisions.
16.1 Shared documents
Agents only collaborate through typed artifacts:
PromptIntent
SceneSpecDraft
CritiqueReport
RefinedSceneSpec
CompiledSceneManifest
16.2 Ownership model
Director can write SceneSpecDraft
Validator can reject but not creatively rewrite
Critic can score and suggest changes
Refiner can revise the spec
Compiler can only transform accepted specs into runtime manifests
Actor model can only write ActorTurn and memory deltas
That is how you avoid conflict.
16.3 Iteration policy
Do not allow open-ended loops.
Use:
max 3 to 4 planning iterations
quality threshold
hard timeout
budget cap
That makes the system predictable.

17. “How do they know what is good?”
You asked this directly, and the answer is:
They do not know unless you define:
a scene rubric
hard constraints
optional preview-based critique
The best scoring loop is:
hard structural validity from deterministic code
semantic and aesthetic scoring from an LLM critic
optional rendered preview critique from a multimodal model
This gives you a hybrid system:
code judges correctness
models judge taste and prompt alignment
That is the right split.

18. Iteration and refinement loop
This is the exact control loop I would use.
User Prompt
 -> Director
   -> Draft Scene DSL
     -> Validator
       -> if invalid: deterministic fix or return violations
     -> Preview Compiler
       -> Preview Render
         -> Critic
           -> Refiner / Director revision
             -> repeat <= 3 times
               -> Final Compiler
                 -> Runtime Scene
This is the highest-quality version of the system without collapsing into uncontrolled codegen.

19. Making scenes actually feel alive
This is not mainly an LLM problem.
A scene feels alive when:
there is pathable space
NPCs orient toward the player
there are small idle motions
talk has body animation and lip sync
atmospherics react coherently
UI is not overwhelming
scene density is balanced
So if you want the demo to be genuinely good, prioritize:
movement feel
NPC embodiment
audio atmosphere
high-confidence scene assembly
Over-prioritize those before trying to add infinite-generation bravado.

20. Feasibility and difficulty
The architecture is absolutely feasible if you scope it correctly and treat it like building a constrained engine.
What is hard:
content pipeline and metadata discipline
navmesh/runtime composition
believable character embodiment
building a good scene DSL
making the planning loop deterministic enough
What is not the hardest part:
calling the models
passing JSON around
doing basic save/resume
loading meshes in the browser
If you get the DSL and runtime boundaries right, the project becomes coherent.
If you let the models write arbitrary scene/runtime code on every prompt, the project becomes fragile.

21. Final recommended spec in one paragraph
Build a browser-based 3D world engine in TypeScript using Next.js + React Three Fiber + three.js, with Rapier for collision and recast-navigation-js for dynamic navmesh/pathfinding. Use Convex as the canonical real-time world-state store and Azure Speech SDK for speech input, speech output, and viseme/blend-shape-driven facial animation. Put a Python orchestration service in front of an OpenRouter-compatible LLM layer, where a Director model proposes and refines a typed Scene DSL, a deterministic Validator/Compiler resolves it into a runtime scene manifest, and an Actor model powers NPC dialogue and high-level embodied action tags. Keep the engine deterministic at the embodiment layer and agentic at the semantic layer. 
