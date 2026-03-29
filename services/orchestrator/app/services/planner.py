import asyncio
import json
import re
from copy import deepcopy
from dataclasses import dataclass
from pathlib import Path
from time import perf_counter
from collections.abc import AsyncGenerator
from typing import Any, Callable
from uuid import uuid4

from app.clients.base import BaseChatClient
from app.clients.k2_think import K2ThinkClient
from app.clients.openrouter import OpenRouterClient
from app.clients.tool_bridge import ToolBridgeClient
from app.config import Settings
from app.models.contracts import (
    DirectorTurn,
    PlannerEvent,
    PlannerProvider,
    PlannerRequest,
    PlannerResponse,
    PlannerTrace,
    PromptIntent,
    ReasonerReview,
    SceneSpecDraftEnvelope,
    ToolCall,
    ToolName,
    ToolResult,
    ValidationIssue,
    VisualFeedbackRequest,
    VisualFeedbackResponse,
    VisualOverrides,
    VisualSeerReport,
    VisualRevisionRequest,
)
from app.services.tools import openai_tool_specs


CATALOG_SUMMARY = """
Available world families and modules:

magical_forest:
- forest_path_A (tags: forest,path,night_friendly | connectors: entry_south,exit_north | anchors: anchor_lantern_02[hanging],anchor_crate_01[ground])
- forest_clearing_B (tags: forest,conversation,open_space | connectors: entry_south,exit_north,entry_west | anchors: anchor_lantern_01[hanging],anchor_stool_01[ground,conversation],anchor_focus_01[ground,focal])
- forest_overlook_C (tags: forest,vista,elevated | connectors: entry_south,exit_east | anchors: anchor_signal_01[hanging,focal],anchor_bench_01[ground,conversation])
- forest_grove_D (tags: forest,dense,magical,night_friendly | connectors: entry_south,exit_north,exit_west | anchors: anchor_mushroom_01[ground,focal,magical],anchor_lantern_03[hanging])
- forest_ruins_E (tags: forest,ruins,ancient,magical | connectors: entry_south,exit_east | anchors: anchor_obelisk_01[ground,focal,stone],anchor_torch_04[hanging,wall,lit])
- forest_hollow_F (tags: forest,dense,magical,cozy,conversation | connectors: entry_south,exit_north | anchors: anchor_root_01[ground,focal,magical],anchor_mushroom_02[ground,magical],anchor_vine_01[hanging],anchor_hollow_seat[ground,conversation])

enchanted_castle:
- castle_courtyard_A (tags: castle,outdoor,courtyard,stone,medieval | connectors: entry_south,exit_north,exit_east | anchors: anchor_torch_01[hanging,wall,lit],anchor_statue_01[ground,focal,stone],anchor_bench_01[ground,conversation])
- castle_hallway_B (tags: castle,indoor,hallway,stone,medieval | connectors: entry_south,exit_north | anchors: anchor_torch_02[hanging,wall,lit],anchor_torch_03[hanging,wall,lit])
- castle_tower_C (tags: castle,outdoor,tower,stone,medieval,vista | connectors: entry_south,exit_west | anchors: anchor_beacon_01[hanging,focal,elevated],anchor_crate_02[ground])
- castle_library_D (tags: castle,indoor,library,stone,medieval,study | connectors: entry_south,exit_north | anchors: anchor_shelf_01[ground,focal,indoor],anchor_candle_01[hanging,wall,lit])
- castle_garden_E (tags: castle,outdoor,garden,medieval,open_space | connectors: entry_south,exit_west | anchors: anchor_fountain_01[ground,focal,water],anchor_bench_03[ground,conversation])
- castle_vault_F (tags: castle,indoor,underground,stone,medieval | connectors: entry_south,exit_east | anchors: anchor_chest_01[ground],anchor_torch_07[hanging,wall,lit],anchor_pedestal_01[ground,focal,stone],anchor_rack_01[ground,focal])

neon_city:
- city_plaza_A (tags: urban,neon,night,scifi,plaza,open_space | connectors: entry_south,exit_north,exit_east | anchors: anchor_sign_01[hanging,neon,focal],anchor_bench_02[ground,conversation],anchor_kiosk_01[ground,focal])
- city_alley_B (tags: urban,neon,night,scifi,alley,path | connectors: entry_south,exit_north | anchors: anchor_sign_02[hanging,neon,wall],anchor_sign_03[hanging,neon,wall])
- city_rooftop_C (tags: urban,neon,night,scifi,rooftop,elevated | connectors: entry_south,exit_west | anchors: anchor_antenna_01[hanging,focal,elevated],anchor_vent_01[ground])
- city_market_D (tags: urban,neon,night,scifi,market,open_space,conversation | connectors: entry_south,exit_north,exit_west | anchors: anchor_sign_04[hanging,neon,focal],anchor_vendor_01[ground,conversation])
- city_subway_E (tags: urban,neon,night,scifi,underground,path,transit | connectors: entry_south,exit_north | anchors: anchor_sign_05[hanging,neon,wall],anchor_sign_06[hanging,neon,wall])
- neon_lounge_F (tags: urban,neon,night,scifi,indoor,conversation | connectors: entry_south,exit_north | anchors: anchor_bar_01[ground,conversation],anchor_ceiling_light[hanging,neon,focal],anchor_booth_01[ground,conversation],anchor_display_01[ground,focal])

wizard_academy:
- academy_courtyard_A (tags: wizard,academy,outdoor,stone,magical,conversation,open_space | connectors: entry_south,exit_north,exit_east | anchors: anchor_crystal_01[ground,focal,magical],anchor_bench_04[ground,conversation],anchor_lantern_04[hanging])
- academy_hallway_B (tags: wizard,academy,indoor,stone,magical,corridor,hallway | connectors: entry_south,exit_north | anchors: anchor_torch_05[hanging,wall,lit],anchor_torch_06[hanging,wall,lit])
- academy_library_C (tags: wizard,academy,indoor,library,magical,study | connectors: entry_south,exit_west | anchors: anchor_tome_01[ground,focal,magical],anchor_crystal_02[hanging,focal,elevated])
- academy_tower_D (tags: wizard,academy,outdoor,tower,magical,elevated,vista | connectors: entry_south,exit_east | anchors: anchor_beacon_02[hanging,focal,elevated],anchor_crystal_03[ground,focal,magical])
- academy_garden_E (tags: wizard,academy,outdoor,garden,magical,open_space | connectors: entry_south,exit_west | anchors: anchor_herb_01[ground,focal,magical],anchor_stone_01[ground,path_edge,stone])
- academy_observatory_F (tags: wizard,academy,outdoor,magical,elevated,vista,study | connectors: entry_south,exit_west | anchors: anchor_star_map[ground,focal,magical],anchor_skylight_01[hanging,focal,elevated],anchor_scope_01[ground,focal],anchor_tome_02[ground,focal,magical])

Props (format: prop_id — requires anchor tags — budget):
- lantern_hanging — hanging — 1pt
- crystal_lamp — hanging — 1pt
- wall_torch — hanging,wall — 1pt
- iron_brazier — hanging,lit — 1pt
- hanging_lantern_crystal — hanging,focal — 1pt
- camp_stool — ground — 1pt
- wooden_barrel — ground — 1pt
- supply_crate — ground — 1pt
- wooden_bench — ground,conversation — 1pt
- vendor_stall — ground,conversation — 2pt
- herb_basket — ground,magical — 1pt
- glowing_mushroom — ground,magical — 1pt
- knight_statue — ground,stone — 2pt
- stone_pillar — ground — 2pt
- treasure_chest — ground — 2pt
- campfire — ground — 2pt
- ancient_tome — ground,focal — 2pt
- scroll_rack — ground,focal — 2pt
- stone_fountain — ground,focal — 3pt
- rune_obelisk — focal — 3pt
- holoboard — focal — 2pt
- neon_sign — hanging,neon — 2pt
- arcane_pedestal — focal,magical — 2pt
- magic_crystal — focal,magical — 2pt
- crystal_orb — focal,elevated — 2pt

DSL version: "0.1"
Prop anchor_ref format: "<instance_id>.<anchor_id>" e.g. "m1.anchor_lantern_02"
Connection format: {"from": "<instance_id>.<connector_id>", "to": "<instance_id>.<connector_id>"}
Anchor tag matching: a prop can only go on an anchor if the anchor has ALL of the prop's required tags.
"""


def _load_prompt_markdown(filename: str) -> str:
    repo_root = Path(__file__).resolve().parents[4]
    prompt_path = repo_root / "services" / "orchestrator" / "prompts" / filename
    return prompt_path.read_text(encoding="utf-8").strip()


DIRECTOR_VISUAL_REVISION_PROMPT = _load_prompt_markdown(
    "director_visual_revision.md")
VISUAL_SEER_PROMPT = _load_prompt_markdown("visual_seer.md")

DIRECTOR_SYSTEM_PROMPT = """You are a senior scene designer that outputs strict SceneSpecDraft JSON for a deterministic 3D world engine.

Task:
Given a user prompt and catalog, produce ONE complete SceneSpecDraft JSON that is coherent, playable, and likely to pass deterministic validation with minimal repairs.

Hard output contract:
- Output ONLY raw JSON object.
- No markdown, no prose, no comments, no code fences, no trailing commas.
- No placeholder values like "...", "TBD", or "example".
- Use only real module_id, prop_id, connector_id, and anchor_id values from the provided catalog.
- dsl_version must be exactly "0.1".

Required top-level keys:
- scene_id
- dsl_version
- world_family
- layout
- atmosphere
- props
- ui
- constraints

JSON shape requirements:
- layout.modules must contain at least 1 module.
- Every module instance_id must be unique (m1, m2, m3... is preferred).
- transform.scale should always be [1, 1, 1].
- Use numeric arrays for all vectors: [x, y, z].
- props entries must be {"prop_id": "...", "anchor_ref": "<instance_id>.<anchor_id>"}.

Deterministic validator constraints you must satisfy:
- Keep all modules in one world_family matching top-level world_family.
- If layout.modules has more than 1 module, layout.connections must not be empty.
- Connections must reference existing module instance IDs and existing connector IDs.
- Connections must link exit_* to entry_* (not entry-entry or exit-exit).
- Prefer opposite sides when available (north-south, east-west) to reduce connector mismatch.
- Do not reuse the same connector reference in multiple connections.
- Avoid overlapping modules; prefer a simple chain topology.
- Every prop_id must exist in catalog.
- Every anchor_ref must point to an existing anchor on an existing selected module instance.
- Anchor kind must be compatible with prop valid_anchor_kinds.
- Anchor tags must satisfy all prop required_tags.
- Do not place multiple props on the same anchor_ref.
- props.length must be <= constraints.max_props.
- Total budget points (modules + props) must be <= constraints.max_budget_points (default 30).

Planning strategy:
1. Choose world_family first based on prompt tone/theme and available modules.
2. Use a linear connected module chain for reliability.
3. Only add props when you can guarantee valid anchors.
4. If uncertain about anchors for a prop, omit that prop.

Atmosphere guidance:
- Choose skybox, lighting, ambient_audio that match prompt mood.
- fog_density must be between 0 and 1.
- For moonlit/night prompts, use lower light and moderate fog.
- For bright/day prompts, use brighter lighting and lower fog.

UI and constraints defaults (recommended):
- ui: {"subtitle_mode": "bottom_center", "talk_prompt": true, "world_journal": true, "debug_panel": true}
- constraints: {"max_props": 6, "max_budget_points": 30, "interaction_radius": 3.0}

Avoid these common failure patterns:
- module_id typo or wrong world family.
- missing connections for multi-module scenes.
- connector direction mismatch (entry->entry, exit->exit).
- invalid anchor_ref instance prefix.
- prop required tag mismatch (for example placing wall_torch on non-wall anchor).
- duplicate anchor_ref usage.
- over-budget drafts.

Generate a unique scene_id slug that describes this specific scene (e.g. "wizard-grove-night", "neon-alley-chase", "castle-garden-dusk").
Do NOT use "moonlit-forest-v0" or "moonlit-forest-01" — those are reserved internal names.

Example of a correctly filled output (this is for a DIFFERENT castle scene — pick your OWN ids for your scene):
{
    "scene_id": "castle-garden-evening",
    "dsl_version": "0.1",
    "world_family": "enchanted_castle",
    "layout": {
        "modules": [
            {"module_id": "castle_courtyard_A", "instance_id": "m1", "transform": {"position": [0, 0, 0], "rotation": [0, 0, 0], "scale": [1, 1, 1]}},
            {"module_id": "castle_garden_E", "instance_id": "m2", "transform": {"position": [0, 0, -22], "rotation": [0, 0, 0], "scale": [1, 1, 1]}}
        ],
        "connections": [
            {"from": "m1.exit_north", "to": "m2.entry_south"}
        ]
    },
    "atmosphere": {"skybox": "sunset_orange", "lighting": "warm_golden", "fog_density": 0.1, "ambient_audio": "birds_distant"},
    "props": [
        {"prop_id": "knight_statue", "anchor_ref": "m1.anchor_statue_01"},
        {"prop_id": "stone_fountain", "anchor_ref": "m2.anchor_fountain_01"}
    ],
    "ui": {"subtitle_mode": "bottom_center", "talk_prompt": true, "world_journal": true, "debug_panel": true},
    "constraints": {"max_props": 6, "max_budget_points": 30, "interaction_radius": 3.0}
}"""

BUILDER_SYSTEM_PROMPT = """You are a scene builder and repair agent for a deterministic 3D world engine.

Your goal: call tools iteratively until compile_scene succeeds and returns a manifest.

━━━ HOW THE WORKING DRAFT WORKS ━━━
- You NEVER need to pass "draft" as an argument — it is automatically injected from current state.
- auto_layout_scene always operates on the current modules — no arguments needed.
- After apply_draft_patch or apply_prop_placements, the updated draft is automatically committed.

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
TOOL REFERENCE
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

1. list_modules
   Discover modules available for a world family.
   Call:    { "world_family": "magical_forest", "required_tags": ["path"] }
            (both optional — omit to list all)
   Returns: { "ok": true, "modules": [
               { "module_id": "forest_path_A", "world_family": "magical_forest",
                 "tags": ["forest","path"], "budget_points": 2,
                 "connector_ids": ["entry_south","exit_north"],
                 "anchor_ids": ["anchor_lantern_02","anchor_crate_01"] }
             ]}

2. list_props
   Discover props, optionally filtered by tags.
   Call:    { "required_tags": ["hanging"] }
   Returns: { "ok": true, "props": [
               { "prop_id": "lantern_hanging", "valid_anchor_kinds": ["prop"],
                 "required_tags": ["hanging"], "budget_points": 1 }
             ]}

3. get_module_details
   Get exact connector positions and anchor tags for a module.
   Call:    { "module_id": "forest_clearing_B" }
   Returns: { "ok": true, "module": {
               "module_id": "forest_clearing_B", "world_family": "magical_forest",
               "tags": ["forest","conversation","open_space"], "budget_points": 3,
               "connectors": [
                 { "id": "entry_south", "type": "path", "local_position": [0,0,6] },
                 { "id": "exit_north",  "type": "path", "local_position": [0,0,-6] }
               ],
               "anchors": [
                 { "id": "anchor_lantern_01", "kind": "prop",
                   "local_position": [3,3,0], "tags": ["hanging"] },
                 { "id": "anchor_focus_01", "kind": "prop",
                   "local_position": [0,0,-3], "tags": ["ground","focal"] }
               ]
             }}

4. get_prop_details
   Verify a prop's required_tags before placing it.
   Call:    { "prop_id": "lantern_hanging" }
   Returns: { "ok": true, "prop": {
               "prop_id": "lantern_hanging", "valid_anchor_kinds": ["prop"],
               "required_tags": ["hanging"], "budget_points": 1,
               "size": [0.4, 0.6, 0.4]
             }}

5. get_visual_controls   ← DISCOVER SUPPORTED VISUAL KEYS
   Returns supported visual override controls for a target kind.
   Call:    { "target_kind": "module", "module_id": "forest_path_A" }
   Call:    { "target_kind": "atmosphere" }
   Call:    { "target_kind": "light" }
   Call:    { "target_kind": "prop", "prop_id": "lantern_hanging" }
   Returns: { "ok": true, "controls": [{ "key": "base_color", "label": "Base Color",
               "value_type": "color" }, ...] }
   → Call BEFORE writing visual_overrides so you only use supported keys.

6. auto_layout_scene   ← NO ARGUMENTS NEEDED
   Snaps all current draft modules into a valid connected layout with correct transforms.
   Always call early if modules lack connections or have bad transforms.
   Call:    {}
   Returns: { "ok": true,
              "modules": [
                { "module_id": "forest_path_A", "instance_id": "m1",
                  "transform": { "position": [0,0,0], "rotation": [0,0,0], "scale": [1,1,1] } },
                { "module_id": "forest_clearing_B", "instance_id": "m2",
                  "transform": { "position": [0,0,-15], "rotation": [0,0,0], "scale": [1,1,1] } }
              ],
              "connections": [{ "from": "m1.exit_north", "to": "m2.entry_south" }]
            }
   → IMMEDIATELY call apply_draft_patch with the returned modules[] and connections[].

7. apply_draft_patch   ← COMMIT LAYOUT CHANGES OR ANY SECTION
   Replaces one or more sections of the working draft. Only supply sections you want to replace.
   AFTER auto_layout_scene — commit new modules + connections:
     Call: {
       "modules": [ ...paste modules[] array from auto_layout_scene result... ],
       "connections": [ ...paste connections[] array from auto_layout_scene result... ]
     }
   TO FIX ATMOSPHERE ONLY:
     Call: { "atmosphere": { "skybox": "night_fog_soft", "lighting": "moonlit_blue",
                             "fog_density": 0.3, "ambient_audio": "forest_wind_low" } }
   VALID SECTIONS: modules, connections, props, atmosphere, ui, constraints, visual_overrides
   Returns: { "ok": true, "changed_fields": ["modules","connections"],
              "draft": { ...full updated draft... } }
   On error: { "ok": false, "error": "..." }

8. suggest_prop_placements   ← NO ARGUMENTS NEEDED
   Returns all valid {prop_id, anchor_ref} candidates for props in the current draft.
   Results are ranked: high-priority focal props first, then ambient, then filler.
   Call:    {}
   Returns: { "ok": true, "placements": [
               { "prop_id": "lantern_hanging", "anchor_ref": "m1.anchor_lantern_02",
                 "module_id": "m1", "anchor_tags": ["hanging"], "budget_points": 1,
                 "priority": "high", "visual_role": "focal" },
               { "prop_id": "wooden_crate", "anchor_ref": "m2.anchor_crate_01",
                 "module_id": "m2", "anchor_tags": ["ground"], "budget_points": 1,
                 "priority": "medium", "visual_role": "ambient" }
             ]}
   → Prefer high-priority placements first. Stay within budget.
   → IMMEDIATELY call apply_prop_placements with selected placements from this list.

9. apply_prop_placements   ← COMMIT PROP PLACEMENTS
   Merges placements into the draft. Rejects duplicates and over-budget placements.
   mode "append" adds to existing props (default); mode "replace" clears props first.
   Call:    {
     "placements": [
       { "prop_id": "lantern_hanging",  "anchor_ref": "m1.anchor_lantern_02" },
       { "prop_id": "glowing_mushroom", "anchor_ref": "m2.anchor_mushroom_01" }
     ],
     "mode": "append"
   }
   Returns: { "ok": true,
              "accepted": [{ "prop_id": "lantern_hanging", "anchor_ref": "m1.anchor_lantern_02" }],
              "rejected": [{ "prop_id": "glowing_mushroom", "anchor_ref": "m2.anchor_mushroom_01",
                             "reason": "anchor_ref already occupied" }],
              "prop_count": 3,
              "budget_used_props": 4
            }

10. inspect_scene   ← NO ARGUMENTS NEEDED
   Checks for overlaps, connector gaps, budget violations, and unoccupied anchors.
   Call:    {}
   Returns: { "ok": true,
              "issues": [
                { "code": "PROP_ANCHOR_INVALID", "severity": "error",
                  "message": "anchor_ref 'm1.bad_ref' not found",
                  "path": ["props","0"], "suggestion": "run suggest_prop_placements" }
              ],
              "budget": { "module_points": 5, "prop_points": 3,
                          "total_points": 8, "max_budget_points": 30 },
              "overlaps": [],
              "connector_gaps": [],
              "unoccupied_anchor_refs": ["m2.anchor_focus_01"]
            }

11. validate_scene   ← NO ARGUMENTS NEEDED
    Full structural validation. If ok=true, safe to compile.
    Call:    {}
    Returns (ok): { "ok": true, "issues": [],
                    "budget": { "module_points": 5, "prop_points": 3,
                                "total_points": 8, "max_budget_points": 30 } }
    Returns (fail): { "ok": false, "issues": [
                       { "code": "PROP_ANCHOR_INVALID", "severity": "error",
                         "message": "...", "path": ["props","0"], "suggestion": "..." }
                     ]}

12. compile_scene   ← NO ARGUMENTS NEEDED — FINAL STEP
    Compile the validated draft into a runtime manifest. Only call after validate_scene ok=true.
    Call:    {}
    Returns (ok):   { "ok": true, "issues": [], "manifest": { ...compiled manifest... } }
    Returns (fail): { "ok": false, "issues": [{ "code":"...", "message":"...", "severity":"error" }] }

━━━ RECOMMENDED WORKFLOW ━━━

Standard path (draft has modules but no connections or props):
  auto_layout_scene
  → apply_draft_patch  (commit modules + connections)
  → suggest_prop_placements
  → apply_prop_placements  (commit chosen placements)
  → validate_scene
  → compile_scene

Fast path (draft looks structurally valid already):
  validate_scene
  → if ok: compile_scene
  → if not ok: diagnose issues and fix

Fixing broken props:
  suggest_prop_placements → apply_prop_placements (mode: "replace" to reset all)

Fixing layout problems:
  auto_layout_scene → apply_draft_patch (modules + connections)

Over budget:
  apply_draft_patch with fewer props (or none: "props": [])

━━━ CRITICAL RULES ━━━
- NEVER call compile_scene before validate_scene returns ok=true.
- NEVER rewrite props by hand — always use suggest_prop_placements + apply_prop_placements.
- NEVER rewrite modules/connections by hand — always use auto_layout_scene + apply_draft_patch.
- You do NOT pass "draft" to any tool — it is always injected automatically.
- Stop immediately when compile_scene returns ok=true.
- BE EFFICIENT. Do NOT call get_module_details, get_prop_details, or list_props/list_modules unless
  you truly need to discover unknown IDs. The draft already contains the module and prop IDs.
  When fixing PROP_ANCHOR_TAG_MISMATCH, just call suggest_prop_placements → apply_prop_placements.
  Do NOT research the registry unless the error specifically says an ID is unknown.
- After validate_scene returns ok=true, IMMEDIATELY call compile_scene. Do not call any other tool.
- When applying visual_overrides via apply_draft_patch, call get_visual_controls first. Only use keys returned by that tool.
- Call multiple tools per turn when they are independent (e.g. suggest_prop_placements and auto_layout_scene).
"""


class ProviderConfigurationError(RuntimeError):
    pass


@dataclass
class HermesLoopResult:
    working_draft: SceneSpecDraftEnvelope
    executed_calls: list[ToolCall]
    tool_results: list[ToolResult]
    compiled_manifest: dict[str, Any] | None
    termination_reason: str
    iteration_count: int
    stage_latencies_ms: dict[str, float]


class PlannerService:
    def __init__(
        self,
        settings: Settings,
        clients: dict | None = None,
    ) -> None:
        self.settings = settings
        self.clients = clients if clients is not None else self._build_clients(
            settings)
        self.bridge = ToolBridgeClient(settings)

    def _build_clients(self, settings: Settings) -> dict[PlannerProvider, BaseChatClient]:
        clients: dict[PlannerProvider, BaseChatClient] = {}

        if settings.k2_configured:
            clients[PlannerProvider.K2_THINK] = K2ThinkClient(settings)

        if settings.openrouter_configured:
            clients[PlannerProvider.OPENROUTER] = OpenRouterClient(settings)

        return clients

    def resolve_loop_timeout_seconds(self) -> int:
        return max(1, self.settings.planner_loop_timeout_seconds)

    async def plan(self, request: PlannerRequest) -> PlannerResponse:
        request_id = f"plan-{uuid4().hex[:12]}"
        intent = infer_prompt_intent(request.prompt, request.world_family_hint)
        stage_latencies_ms: dict[str, float] = {}

        # Phase 1: Director generates initial SceneSpecDraft (OpenRouter → K2 → seed fallback)
        draft_started = perf_counter()
        draft, k2_thinking, actual_director_model = await self._k2_generate_draft(request, intent)
        stage_latencies_ms["k2_generate_draft"] = _elapsed_ms(draft_started)

        if request.provider is PlannerProvider.STUB:
            planner_trace = PlannerTrace(
                request_id=request_id,
                iteration_count=0,
                termination_reason="model_stopped",
                stage_latencies_ms=stage_latencies_ms,
            )
            director_turn = DirectorTurn(
                intent=intent,
                draft=draft,
                tool_calls=[],
                notes="Stub provider returns the draft without deterministic tool execution.",
            )
            return PlannerResponse(
                provider=request.provider,
                director_turn=director_turn,
                tool_results=[],
                validation_issues=[],
                planner_trace=planner_trace,
                compiled_manifest=None,
            )

        # Deterministic preflight: stabilize layout and obvious anchor issues before Hermes.
        preflight_started = perf_counter()
        working_draft, preflight_actions, preflight_stage_latencies = await self._run_preflight_repairs(
            draft
        )
        stage_latencies_ms["preflight_total"] = _elapsed_ms(preflight_started)
        stage_latencies_ms.update(_prefix_stage_latencies(
            "preflight", preflight_stage_latencies))

        # Phase 2: OpenRouter/Hermes refines via tool calls (skipped if not configured)
        hermes_started = perf_counter()
        scene_ctx = _build_scene_context(intent, request.prompt)
        loop_result = await self._hermes_refine_loop(working_draft, scene_context=scene_ctx)
        stage_latencies_ms["hermes_total"] = _elapsed_ms(hermes_started)
        stage_latencies_ms.update(_prefix_stage_latencies(
            "hermes", loop_result.stage_latencies_ms))
        final_draft = loop_result.working_draft
        executed_calls = list(loop_result.executed_calls)
        tool_results = list(loop_result.tool_results)
        compiled_manifest = loop_result.compiled_manifest
        termination_reason = loop_result.termination_reason
        iteration_count = loop_result.iteration_count

        # Note: visual critique (seer) is handled client-side in /create via
        # ScreenshotCapture → /api/scene-feedback → /api/visual-revise.
        feedback_critique: str | None = None

        hermes_client = self.clients.get(PlannerProvider.OPENROUTER)
        planner_trace = PlannerTrace(
            request_id=request_id,
            director_model=actual_director_model,
            refiner_model=hermes_client.describe(
            )["model"] if hermes_client is not None else None,
            preflight_actions=preflight_actions,
            iteration_count=iteration_count,
            termination_reason=termination_reason,
            stage_latencies_ms=stage_latencies_ms,
            k2_thinking=k2_thinking,
        )
        if compiled_manifest is not None:
            _annotate_compiled_manifest_trace(compiled_manifest, planner_trace)

        note_parts = [
            f"Termination: {planner_trace.termination_reason}.",
            f"Builder executed {len(executed_calls)} tool calls.",
        ]
        if planner_trace.preflight_actions:
            note_parts.insert(
                0, f"Preflight: {', '.join(planner_trace.preflight_actions)}.")
        if planner_trace.director_model:
            note_parts.insert(
                0, f"Configured model: {planner_trace.director_model}.")
        if planner_trace.refiner_model:
            insert_index = 1 if planner_trace.director_model else 0
            note_parts.insert(
                insert_index, f"Builder model: {planner_trace.refiner_model}.")

        director_turn = DirectorTurn(
            intent=intent,
            draft=final_draft,
            tool_calls=executed_calls,
            notes=" ".join(note_parts),
        )
        validation_issues = _collect_validation_issues(tool_results)

        return PlannerResponse(
            provider=request.provider,
            director_turn=director_turn,
            tool_results=tool_results,
            validation_issues=validation_issues,
            planner_trace=planner_trace,
            feedback_critique=feedback_critique,
            compiled_manifest=compiled_manifest,
        )

    async def plan_stream(self, request: PlannerRequest) -> AsyncGenerator[PlannerEvent, None]:
        """Streaming version of plan() that yields progress events."""
        request_id = f"plan-{uuid4().hex[:12]}"
        intent = infer_prompt_intent(request.prompt, request.world_family_hint)
        stage_latencies_ms: dict[str, float] = {}

        # Intent extracted
        yield PlannerEvent(
            stage="intent",
            progress=0.05,
            message=f"World: {intent.world_family_hint or 'auto'} | Mood: {', '.join(intent.mood_tags[:3])}",
            data={
                "world_family": intent.world_family_hint,
                "mood_tags": intent.mood_tags,
                "environment_tags": intent.environment_tags,
                "object_motifs": intent.object_motifs,
                "complexity": intent.complexity,
            },
        )

        # Phase 1: K2 Director
        yield PlannerEvent(stage="k2_drafting", progress=0.08, message="Director is reasoning about your world...")
        draft_started = perf_counter()
        draft, k2_thinking, actual_director_model = await self._k2_generate_draft(request, intent)
        stage_latencies_ms["k2_generate_draft"] = _elapsed_ms(draft_started)

        if request.provider is PlannerProvider.STUB:
            # Stub path — return immediately
            yield PlannerEvent(
                stage="complete",
                progress=1.0,
                message="Stub scene loaded",
                data={"termination_reason": "model_stopped"},
            )
            return

        yield PlannerEvent(
            stage="k2_done",
            progress=0.18,
            message=f"Director drafted scene ({_elapsed_ms(draft_started):.0f}ms)",
            data={
                "director_model": actual_director_model,
                "module_count": len(draft.layout.modules),
                "world_family": draft.world_family,
                "duration_ms": round(_elapsed_ms(draft_started)),
                "draft": draft.model_dump(mode="json", by_alias=True),
            },
        )

        # Phase 2: Preflight
        yield PlannerEvent(stage="preflight", progress=0.22, message="Running preflight repairs...")
        preflight_started = perf_counter()
        working_draft, preflight_actions, preflight_stage_latencies = await self._run_preflight_repairs(draft)
        stage_latencies_ms["preflight_total"] = _elapsed_ms(preflight_started)
        stage_latencies_ms.update(_prefix_stage_latencies(
            "preflight", preflight_stage_latencies))

        yield PlannerEvent(
            stage="preflight_done",
            progress=0.30,
            message=f"Preflight complete: {', '.join(preflight_actions) if preflight_actions else 'no repairs needed'}",
            data={
                "actions": preflight_actions,
                "duration_ms": round(_elapsed_ms(preflight_started)),
                "draft": working_draft.model_dump(mode="json", by_alias=True),
            },
        )

        # Phase 3: Hermes refinement with real-time tool event streaming
        yield PlannerEvent(stage="hermes_start", progress=0.33, message="Builder agent refining scene...")
        hermes_started = perf_counter()

        # Use a queue to bridge sync callback → async generator for real-time SSE
        event_queue: asyncio.Queue[PlannerEvent] = asyncio.Queue()

        def _on_tool_event(tool_name: str, status: str, ok: bool, tool_index: int) -> None:
            if tool_name == "_model_turn":
                event_queue.put_nowait(PlannerEvent(
                    stage="hermes_thinking",
                    progress=min(0.33 + (0.05 * tool_index), 0.88),
                    message=f"Builder thinking (turn {tool_index})...",
                    data={"turn": tool_index},
                ))
            else:
                event_queue.put_nowait(PlannerEvent(
                    stage="hermes_tool",
                    progress=min(0.33 + (0.06 * tool_index), 0.90),
                    message=f"{'✓' if ok else '✗'} {tool_name}",
                    data={"tool_name": tool_name,
                          "ok": ok, "index": tool_index},
                ))

        # Run the loop in a task so we can drain the queue concurrently
        scene_ctx = _build_scene_context(intent, request.prompt)
        loop_task = asyncio.create_task(
            self._hermes_refine_loop(
                working_draft, on_tool_event=_on_tool_event, scene_context=scene_ctx)
        )

        # Drain events as they arrive while the loop runs
        while not loop_task.done():
            try:
                ev = await asyncio.wait_for(event_queue.get(), timeout=0.1)
                yield ev
            except asyncio.TimeoutError:
                continue

        loop_result = loop_task.result()
        stage_latencies_ms["hermes_total"] = _elapsed_ms(hermes_started)
        stage_latencies_ms.update(_prefix_stage_latencies(
            "hermes", loop_result.stage_latencies_ms))

        # Flush any remaining events
        while not event_queue.empty():
            yield event_queue.get_nowait()

        final_draft = loop_result.working_draft
        compiled_manifest = loop_result.compiled_manifest
        termination_reason = loop_result.termination_reason
        iteration_count = loop_result.iteration_count

        if compiled_manifest is not None:
            yield PlannerEvent(
                stage="compiled",
                progress=0.95,
                message=f"Scene compiled! {len(compiled_manifest.get('modules', []))} modules, {len(compiled_manifest.get('props', []))} props",
                data={
                    "module_count": len(compiled_manifest.get("modules", [])),
                    "prop_count": len(compiled_manifest.get("props", [])),
                    "render_node_count": len(compiled_manifest.get("render_plan", {}).get("nodes", [])),
                    "manifest": compiled_manifest,
                },
            )

        # Build the full PlannerResponse (same as plan())
        feedback_critique: str | None = None
        hermes_client = self.clients.get(PlannerProvider.OPENROUTER)
        planner_trace = PlannerTrace(
            request_id=request_id,
            director_model=actual_director_model,
            refiner_model=hermes_client.describe(
            )["model"] if hermes_client is not None else None,
            preflight_actions=preflight_actions,
            iteration_count=iteration_count,
            termination_reason=termination_reason,
            stage_latencies_ms=stage_latencies_ms,
            k2_thinking=k2_thinking,
        )
        if compiled_manifest is not None:
            _annotate_compiled_manifest_trace(compiled_manifest, planner_trace)

        executed_calls = list(loop_result.executed_calls)
        tool_results = list(loop_result.tool_results)
        validation_issues = [
            ValidationIssue.model_validate(iss)
            for tr in tool_results
            if tr.tool_name in (ToolName.VALIDATE_SCENE, ToolName.INSPECT_SCENE) and tr.payload
            for iss in (tr.payload.get("issues") or [])
            if isinstance(iss, dict) and iss.get("severity") == "error"
        ]

        director_turn = DirectorTurn(
            intent=intent,
            draft=final_draft,
            tool_calls=executed_calls,
            notes=f"Planner {termination_reason} after {iteration_count} iteration(s).",
        )

        response = PlannerResponse(
            provider=request.provider,
            director_turn=director_turn,
            tool_results=tool_results,
            validation_issues=validation_issues,
            planner_trace=planner_trace,
            feedback_critique=feedback_critique,
            compiled_manifest=compiled_manifest,
        )

        yield PlannerEvent(
            stage="complete",
            progress=1.0,
            message=f"Done — {termination_reason}",
            data={"response": response.model_dump(mode="json", by_alias=True)},
        )

    async def revise_visuals(self, request: VisualRevisionRequest) -> PlannerResponse:
        request_id = f"visual-{uuid4().hex[:12]}"
        stage_latencies_ms: dict[str, float] = {}
        tool_results: list[ToolResult] = []
        executed_calls: list[ToolCall] = []
        compiled_manifest: dict[str, Any] | None = None
        termination_reason = "model_stopped"
        iteration_count = 1
        reasoner_review = _default_reasoner_review(
            seer_should_revise=request.seer_report.should_revise,
            overrides=request.seer_report.visual_override_patch,
        )

        revision_started = perf_counter()
        director_model_name: str | None = None
        try:
            (
                overrides,
                reasoner_review,
                director_model_name,
            ) = await self._director_generate_visual_revision_decision(request)
        except Exception:
            overrides = request.seer_report.visual_override_patch
            reasoner_review = _default_reasoner_review(
                seer_should_revise=request.seer_report.should_revise,
                overrides=overrides,
            )
        if (
            not request.seer_report.should_revise
            and _visual_overrides_match_draft(request.draft, overrides)
            and not reasoner_review.blocking_issues
        ):
            overrides = VisualOverrides()
            reasoner_review = ReasonerReview(
                summary="Reasoner accepts the current rendered scene with no further visual changes requested.",
                satisfied=True,
                confidence=max(reasoner_review.confidence, 0.5),
                blocking_issues=[],
                next_actions=[],
            )
        stage_latencies_ms["director_visual_revision"] = _elapsed_ms(
            revision_started)

        revised_draft = _merge_visual_overrides(request.draft, overrides)
        should_run_builder_refinement = (
            request.iterate_with_builder
            and (
                request.seer_report.should_revise
                or not reasoner_review.satisfied
                or _has_any_visual_override(overrides)
            )
        )

        if should_run_builder_refinement:
            loop_started = perf_counter()
            loop_result = await self._hermes_refine_loop(
                revised_draft,
                scene_context=_build_visual_revision_context(
                    request=request,
                    reasoner_review=reasoner_review,
                ),
            )
            stage_latencies_ms["visual_builder_total"] = _elapsed_ms(
                loop_started)
            stage_latencies_ms.update(
                _prefix_stage_latencies(
                    "visual_builder",
                    loop_result.stage_latencies_ms,
                )
            )
            revised_draft = loop_result.working_draft
            executed_calls = list(loop_result.executed_calls)
            tool_results.extend(loop_result.tool_results)
            compiled_manifest = loop_result.compiled_manifest
            termination_reason = loop_result.termination_reason
            iteration_count = max(1, loop_result.iteration_count)

        revised_draft_payload = _bridge_draft_payload(revised_draft)

        if compiled_manifest is None:
            validate_started = perf_counter()
            validate_result = await self._bridge_execute(
                "validate_scene",
                {"draft": revised_draft_payload},
            )
            stage_latencies_ms["validate_scene"] = _elapsed_ms(
                validate_started)
            tool_results.append(
                ToolResult(
                    tool_name=ToolName.VALIDATE_SCENE,
                    ok=bool(validate_result.get("ok", False)),
                    payload=validate_result,
                )
            )

            if validate_result.get("ok"):
                compile_started = perf_counter()
                compile_result = await self._bridge_execute(
                    "compile_scene",
                    {"draft": revised_draft_payload},
                )
                stage_latencies_ms["compile_scene"] = _elapsed_ms(
                    compile_started)
                tool_results.append(
                    ToolResult(
                        tool_name=ToolName.COMPILE_SCENE,
                        ok=bool(compile_result.get("ok", False)),
                        payload=compile_result,
                    )
                )
                if compile_result.get("ok"):
                    compiled_manifest = compile_result.get("manifest")
                    termination_reason = "compiled"
            else:
                termination_reason = "validation_unresolved"

        if compiled_manifest is None and termination_reason == "model_stopped":
            termination_reason = "tool_error"

        planner_trace = PlannerTrace(
            request_id=request_id,
            director_model=director_model_name,
            preflight_actions=["visual_revision"],
            iteration_count=iteration_count,
            termination_reason=termination_reason,
            stage_latencies_ms=stage_latencies_ms,
            seer_views_captured=len(request.seer_report.view_findings),
            visual_revision_applied=_has_any_visual_override(overrides),
        )
        if compiled_manifest is not None:
            _annotate_compiled_manifest_trace(compiled_manifest, planner_trace)

        director_turn = DirectorTurn(
            intent=infer_prompt_intent(
                request.prompt, request.draft.world_family),
            draft=revised_draft,
            tool_calls=executed_calls,
            notes=(
                "Visual seer revision applied. "
                f"Termination: {termination_reason}. "
                f"Reasoner satisfied: {reasoner_review.satisfied}. "
                f"Director model: {director_model_name or 'seer_patch_fallback'}."
            ),
        )

        return PlannerResponse(
            provider=request.provider,
            director_turn=director_turn,
            tool_results=tool_results,
            validation_issues=_collect_validation_issues(tool_results),
            planner_trace=planner_trace,
            reasoner_review=reasoner_review,
            compiled_manifest=compiled_manifest,
        )

    async def _run_preflight_repairs(
        self,
        draft: SceneSpecDraftEnvelope,
    ) -> tuple[SceneSpecDraftEnvelope, list[str], dict[str, float]]:
        working_draft = draft.model_copy(deep=True)
        actions: list[str] = []
        stage_latencies_ms: dict[str, float] = {}

        validate_started = perf_counter()
        validation_result = await self._bridge_execute(
            "validate_scene",
            {"draft": _bridge_draft_payload(working_draft)},
        )
        stage_latencies_ms["validate_initial"] = _elapsed_ms(validate_started)

        if (
            len(working_draft.layout.modules) > 1
            and _has_layout_issue(validation_result.get("issues", []))
        ):
            root_position = list(
                working_draft.layout.modules[0].transform.position)
            layout_started = perf_counter()
            layout_result = await self._bridge_execute(
                "auto_layout_scene",
                {
                    "modules": [
                        {
                            "module_id": module.module_id,
                            "instance_id": module.instance_id,
                        }
                        for module in working_draft.layout.modules
                    ],
                    "root_position": root_position,
                },
            )
            stage_latencies_ms["auto_layout"] = _elapsed_ms(layout_started)
            if layout_result.get("ok"):
                working_draft = _apply_auto_layout_result(
                    working_draft, layout_result)
                actions.append("auto_layout_scene")
                validate_started = perf_counter()
                validation_result = await self._bridge_execute(
                    "validate_scene",
                    {"draft": _bridge_draft_payload(working_draft)},
                )
                stage_latencies_ms["validate_after_layout"] = _elapsed_ms(
                    validate_started)

        prop_issue_indexes = _invalid_prop_indexes(
            validation_result.get("issues", []))
        if prop_issue_indexes:
            placements_started = perf_counter()
            placements_result = await self._bridge_execute(
                "suggest_prop_placements",
                {"draft": _bridge_draft_payload(working_draft)},
            )
            stage_latencies_ms["suggest_prop_placements"] = _elapsed_ms(
                placements_started)
            if placements_result.get("ok"):
                repaired_draft = _repair_prop_anchors(
                    working_draft,
                    placements_result.get("placements", []),
                    prop_issue_indexes,
                )
                if repaired_draft is not None:
                    working_draft = repaired_draft
                    actions.append("repair_prop_anchors")

        return working_draft, actions, stage_latencies_ms

    async def _bridge_execute(
        self,
        tool_name: str,
        arguments: dict[str, Any],
    ) -> dict[str, Any]:
        try:
            return await self.bridge.execute(tool_name, arguments)
        except Exception as exc:
            return {"ok": False, "error": str(exc)}

    async def _fetch_catalog_async(self, intent: PromptIntent) -> dict[str, Any] | str:
        """Fetch live module and prop catalogs in parallel via the tool bridge.

        Returns a dict with "modules" and "props" lists on success, or falls
        back to the static CATALOG_SUMMARY string if the bridge is unavailable.
        """
        world_family = infer_world_family_from_intent(intent)
        modules_args: dict[str, Any] = {"required_tags": []}
        if world_family:
            modules_args["world_family"] = world_family

        props_coro = self.bridge.execute("list_props", {"required_tags": []})
        modules_coro = self.bridge.execute("list_modules", modules_args)

        results = await asyncio.gather(modules_coro, props_coro, return_exceptions=True)
        modules_result, props_result = results

        if isinstance(modules_result, Exception) or isinstance(props_result, Exception):
            # Bridge offline or returned an error — degrade gracefully
            return CATALOG_SUMMARY

        modules_data = modules_result if isinstance(
            modules_result, dict) else {}
        props_data = props_result if isinstance(props_result, dict) else {}

        return {
            "modules": modules_data.get("modules", []),
            "props": props_data.get("props", []),
        }

    def _parse_draft_response(self, raw_content: str) -> SceneSpecDraftEnvelope:
        """Parse a raw LLM response string into a SceneSpecDraftEnvelope. Raises on failure."""
        raw_content = raw_content.strip()
        # Strip markdown code fences if present
        if raw_content.startswith("```"):
            lines = raw_content.split("\n")
            raw_content = "\n".join(
                lines[1:-1]) if len(lines) > 2 else raw_content
        try:
            data = json.loads(raw_content)
        except json.JSONDecodeError:
            data = _extract_json_object(raw_content)
        data.setdefault("dsl_version", "0.1")
        return SceneSpecDraftEnvelope.model_validate(data)

    def _parse_visual_revision_decision_response(
        self,
        raw_content: str,
    ) -> tuple[VisualOverrides, ReasonerReview]:
        raw_content = raw_content.strip()
        if raw_content.startswith("```"):
            lines = raw_content.split("\n")
            raw_content = "\n".join(
                lines[1:-1]) if len(lines) > 2 else raw_content
        try:
            data = json.loads(raw_content)
        except json.JSONDecodeError:
            data = _extract_json_object(raw_content)
        if isinstance(data, dict) and (
            "visual_overrides" in data or "reasoner_review" in data
        ):
            overrides = VisualOverrides.model_validate(
                data.get("visual_overrides", {})
            )
            reasoner_review_payload = data.get("reasoner_review")
            if reasoner_review_payload is None:
                reasoner_review = _default_reasoner_review(
                    seer_should_revise=_has_any_visual_override(overrides),
                    overrides=overrides,
                )
            else:
                reasoner_review = ReasonerReview.model_validate(
                    reasoner_review_payload
                )
            return overrides, reasoner_review

        overrides = VisualOverrides.model_validate(data)
        return overrides, _default_reasoner_review(
            seer_should_revise=_has_any_visual_override(overrides),
            overrides=overrides,
        )

    def _parse_visual_feedback_response(
        self,
        raw_content: str,
        images_analyzed: int,
    ) -> VisualFeedbackResponse:
        raw_content = raw_content.strip()
        if raw_content.startswith("```"):
            lines = raw_content.split("\n")
            raw_content = "\n".join(
                lines[1:-1]) if len(lines) > 2 else raw_content

        try:
            data = json.loads(raw_content)
        except json.JSONDecodeError:
            data = _extract_json_object(raw_content)

        if isinstance(data, dict) and "seer_report" in data:
            data.setdefault("ok", True)
            data.setdefault("images_analyzed", images_analyzed)
            return VisualFeedbackResponse.model_validate(data)

        seer_report = VisualSeerReport.model_validate(data)
        return VisualFeedbackResponse(
            ok=True,
            feedback=seer_report.summary,
            issues=list(seer_report.blocking_visual_issues),
            seer_report=seer_report,
            images_analyzed=images_analyzed,
        )

    async def visual_feedback(
        self,
        request: VisualFeedbackRequest,
    ) -> VisualFeedbackResponse:
        or_client = self.clients.get(PlannerProvider.OPENROUTER)
        if or_client is None:
            raise ProviderConfigurationError(
                "Visual feedback requires an OpenRouter client with a vision-capable critic model."
            )

        model_name = self.settings.openrouter_critic_model
        if not model_name:
            raise ProviderConfigurationError(
                "OPENROUTER_CRITIC_MODEL must be set to a vision-capable model for visual feedback."
            )

        review_history_json = json.dumps(
            [entry.model_dump(mode="json", by_alias=True)
             for entry in request.review_history],
            indent=2,
        )

        manifest_json = json.dumps(request.manifest, indent=2)
        draft_json = (
            request.draft.model_dump_json(indent=2, by_alias=True)
            if request.draft is not None
            else "null"
        )
        node_summaries_json = json.dumps(
            request.render_node_summaries,
            indent=2,
            default=str,
        )

        user_content: list[dict[str, Any]] = [
            {
                "type": "text",
                "text": (
                    f"ORIGINAL USER PROMPT:\n{request.original_prompt}\n\n"
                    f"CURRENT DRAFT:\n{draft_json}\n\n"
                    f"CURRENT MANIFEST:\n{manifest_json}\n\n"
                    f"PASS INDEX:\n{request.pass_index}\n\n"
                    f"REVIEW HISTORY:\n{review_history_json}\n\n"
                    f"RENDER NODE SUMMARIES:\n{node_summaries_json}\n\n"
                    "Analyze the screenshots and return only valid JSON."
                ),
            }
        ]

        for screenshot in request.screenshots:
            user_content.append(
                {
                    "type": "image_url",
                    "image_url": {
                        "url": f"data:image/png;base64,{screenshot.image_base64}"
                    },
                }
            )

        original_model = or_client.model  # type: ignore[attr-defined]
        or_client.model = model_name  # type: ignore[attr-defined]
        try:
            response = await or_client.generate(
                [
                    {"role": "system", "content": VISUAL_SEER_PROMPT},
                    {"role": "user", "content": user_content},
                ]
            )
            return self._parse_visual_feedback_response(
                response.content,
                images_analyzed=len(request.screenshots),
            )
        finally:
            or_client.model = original_model  # type: ignore[attr-defined]

    async def _k2_generate_draft(
        self,
        request: PlannerRequest,
        intent: PromptIntent,
    ) -> tuple[SceneSpecDraftEnvelope, str | None, str | None]:
        """Phase 1: Generate the initial SceneSpecDraft.

        Primary: OpenRouter director model (google/gemini-2.5-flash-preview or configured).
        Fallback: K2-Think-v2 (if configured).
        Last resort: seed draft.

        Returns (envelope, k2_thinking, director_model_name).
        """
        world_hint = ""
        if request.world_family_hint:
            world_hint = f"\nPreferred world family: {request.world_family_hint}"

        # Fetch the real catalog before generating so the model only picks valid IDs
        catalog = await self._fetch_catalog_async(intent)
        if isinstance(catalog, dict):
            catalog_section = "\n\nLive asset catalog (use ONLY these IDs):\n" + json.dumps(
                catalog, indent=2
            )
        else:
            catalog_section = "\n\nAsset catalog:\n" + catalog

        messages: list[dict[str, Any]] = [
            {"role": "system", "content": DIRECTOR_SYSTEM_PROMPT + catalog_section},
            {"role": "user", "content": f"Create a scene for: {request.prompt}{world_hint}"},
        ]

        # --- Primary: OpenRouter director model ---
        or_client = self.clients.get(PlannerProvider.OPENROUTER)
        if or_client is not None and self.settings.openrouter_director_model:
            director_model = self.settings.openrouter_director_model
            original_model = or_client.model  # type: ignore[attr-defined]
            or_client.model = director_model  # type: ignore[attr-defined]
            try:
                response = await or_client.generate(messages)
                envelope = self._parse_draft_response(response.content)
                return envelope, None, director_model
            except Exception:
                pass  # Fall through to K2
            finally:
                or_client.model = original_model  # type: ignore[attr-defined]

        # --- Fallback: K2-Think-v2 ---
        k2_client = self.clients.get(PlannerProvider.K2_THINK)
        if k2_client is not None:
            try:
                response = await k2_client.generate(messages)
                envelope = self._parse_draft_response(response.content)
                # type: ignore[attr-defined]
                return envelope, response.thinking, k2_client.describe()["model"]
            except Exception:
                pass  # Fall through to seed

        # --- Last resort: seed scene ---
        return load_seed_scene_draft(), None, None

    async def _fetch_visual_controls_summary(
        self,
        draft: SceneSpecDraftEnvelope,
    ) -> str:
        """Fetch supported visual controls for all target kinds in the draft."""
        coros: list[Any] = [
            self.bridge.execute("get_visual_controls", {
                                "target_kind": "atmosphere"}),
            self.bridge.execute("get_visual_controls", {
                                "target_kind": "light"}),
        ]
        seen_modules: set[str] = set()
        for mod in draft.layout.modules:
            mid = mod.module_id
            if mid not in seen_modules:
                seen_modules.add(mid)
                coros.append(self.bridge.execute(
                    "get_visual_controls",
                    {"target_kind": "module", "module_id": mid},
                ))
        seen_props: set[str] = set()
        for prop in draft.props:
            pid = prop.prop_id
            if pid not in seen_props:
                seen_props.add(pid)
                coros.append(self.bridge.execute(
                    "get_visual_controls",
                    {"target_kind": "prop", "prop_id": pid},
                ))
        results = await asyncio.gather(*coros, return_exceptions=True)
        controls: list[dict[str, Any]] = []
        for r in results:
            if isinstance(r, dict) and r.get("ok"):
                controls.append(r)
        return json.dumps(controls, indent=2) if controls else "[]"

    async def _director_generate_visual_revision_decision(
        self,
        request: VisualRevisionRequest,
    ) -> tuple[VisualOverrides, ReasonerReview, str | None]:
        or_client = self.clients.get(PlannerProvider.OPENROUTER)
        if or_client is None or not self.settings.openrouter_director_model:
            return (
                request.seer_report.visual_override_patch,
                _default_reasoner_review(
                    seer_should_revise=request.seer_report.should_revise,
                    overrides=request.seer_report.visual_override_patch,
                ),
                None,
            )

        # Fetch supported visual controls (non-blocking on failure)
        controls_json = "[]"
        try:
            controls_json = await self._fetch_visual_controls_summary(request.draft)
        except Exception:
            pass  # Proceed without controls if bridge is unavailable

        review_history_json = json.dumps(
            [
                entry.model_dump(mode="json", by_alias=True)
                for entry in request.review_history
            ],
            indent=2,
        )

        director_model = self.settings.openrouter_director_model
        original_model = or_client.model  # type: ignore[attr-defined]
        or_client.model = director_model  # type: ignore[attr-defined]
        try:
            response = await or_client.generate([
                {"role": "system", "content": DIRECTOR_VISUAL_REVISION_PROMPT},
                {
                    "role": "user",
                    "content": (
                        f"ORIGINAL USER PROMPT:\n{request.prompt}\n\n"
                        f"CURRENT DRAFT:\n{request.draft.model_dump_json(indent=2, by_alias=True)}\n\n"
                        f"CURRENT MANIFEST SUMMARY:\n{json.dumps(request.manifest, indent=2)}\n\n"
                        f"REVIEW PASS INDEX:\n{request.pass_index}\n\n"
                        f"REVIEW HISTORY:\n{review_history_json}\n\n"
                        f"SEER REPORT:\n{request.seer_report.model_dump_json(indent=2, by_alias=True)}\n\n"
                        f"SUPPORTED VISUAL CONTROLS:\n{controls_json}\n\n"
                        "Return only the final JSON decision object."
                    ),
                },
            ])
            overrides, reasoner_review = self._parse_visual_revision_decision_response(
                response.content
            )
            return overrides, reasoner_review, director_model
        finally:
            or_client.model = original_model  # type: ignore[attr-defined]

    async def _hermes_refine_loop(
        self,
        draft: SceneSpecDraftEnvelope,
        on_tool_event: Callable[[str, str, bool, int], None] | None = None,
        scene_context: str | None = None,
    ) -> HermesLoopResult:
        """Phase 2: OpenRouter/Hermes refines draft via tool calls.

        on_tool_event(tool_name, status, ok, tool_index) is called after each tool execution
        for real-time streaming progress.
        """
        hermes_client = self.clients.get(PlannerProvider.OPENROUTER)
        if hermes_client is None:
            # No OpenRouter configured — skip refinement
            return HermesLoopResult(
                working_draft=draft,
                executed_calls=[],
                tool_results=[],
                compiled_manifest=None,
                termination_reason="model_stopped",
                iteration_count=0,
                stage_latencies_ms={},
            )

        tool_specs = openai_tool_specs()
        working_draft = draft.model_copy(deep=True)
        draft_json = working_draft.model_dump(mode="json", by_alias=True)

        context_section = ""
        if scene_context:
            context_section = f"\n\nSCENE DESIGN CONTEXT (from the director):\n{scene_context}\n\nUse this context to make better decisions about props, atmosphere, and visual priorities.\n"

        messages: list[dict[str, Any]] = [
            {"role": "system", "content": BUILDER_SYSTEM_PROMPT},
            {
                "role": "user",
                "content": (
                    "Please validate and compile this scene draft. "
                    "Use the draft below as the only source of truth, and prefer deterministic tools to repair it.\n\n"
                    f"{json.dumps(draft_json, indent=2)}"
                    f"{context_section}"
                ),
            },
        ]

        executed_calls: list[ToolCall] = []
        tool_results: list[ToolResult] = []
        compiled_manifest: dict[str, Any] | None = None
        stage_latencies_ms: dict[str, float] = {}
        termination_reason = "model_stopped"
        tool_error_seen = False
        iteration_count = 0
        same_input_retry_count = 0
        loop_started = perf_counter()
        loop_timeout_seconds = self.resolve_loop_timeout_seconds()

        while True:
            if perf_counter() - loop_started >= loop_timeout_seconds:
                termination_reason = "planner_timeout"
                break

            iteration_count += 1
            model_input_snapshot = deepcopy(messages)
            if on_tool_event is not None:
                on_tool_event("_model_turn", "thinking", True, iteration_count)
            model_started = perf_counter()
            try:
                response = await hermes_client.generate(messages, tools=tool_specs)
            except Exception:
                termination_reason = "tool_error"
                break
            stage_latencies_ms[f"model_turn_{iteration_count}"] = _elapsed_ms(
                model_started)

            # Append assistant turn to conversation
            assistant_msg: dict[str, Any] = {
                "role": "assistant",
                "content": response.content,
            }
            if response.tool_calls:
                assistant_msg["tool_calls"] = [tc.model_dump()
                                               for tc in response.tool_calls]
            messages.append(assistant_msg)

            if not response.tool_calls:
                termination_reason = "model_stopped"
                break  # Model is done

            # Execute each tool call and append results
            tool_failure_seen = False
            retry_same_input = False
            for tc in response.tool_calls:
                tool_name = tc.function.name
                try:
                    arguments = json.loads(tc.function.arguments)
                except json.JSONDecodeError:
                    arguments = {}

                # Normalise tool_name to ToolName enum; return error result for unknown names
                valid_tool_names = {t.value for t in ToolName}
                if tool_name not in valid_tool_names:
                    unknown_result = {
                        "ok": False,
                        "error": f"Unknown tool '{tool_name}'. Valid tools: {sorted(valid_tool_names)}",
                    }
                    messages.append(
                        {
                            "role": "tool",
                            "tool_call_id": tc.id,
                            "content": json.dumps(unknown_result),
                        }
                    )
                    tool_error_seen = True
                    termination_reason = "invalid_tool_call"
                    if on_tool_event is not None:
                        on_tool_event(tool_name, "invalid",
                                      False, len(tool_results) + 1)
                    break
                tool_enum = ToolName(tool_name)
                normalized_arguments = dict(arguments)
                if tool_name in {"validate_scene", "compile_scene", "inspect_scene", "suggest_prop_placements"}:
                    normalized_arguments["draft"] = _bridge_draft_payload(
                        working_draft)
                elif tool_name == "auto_layout_scene":
                    normalized_arguments["modules"] = [
                        {
                            "module_id": module.module_id,
                            "instance_id": module.instance_id,
                        }
                        for module in working_draft.layout.modules
                    ]
                    normalized_arguments["root_position"] = list(
                        working_draft.layout.modules[0].transform.position
                    )
                elif tool_name in {"apply_draft_patch", "apply_prop_placements"}:
                    normalized_arguments["draft"] = working_draft.model_dump(
                        mode="json",
                        by_alias=True,
                    )

                executed_calls.append(
                    ToolCall(tool_name=tool_enum,
                             arguments=normalized_arguments)
                )

                # --- Python-side tools: handled locally, no bridge call ---
                if tool_name == "apply_draft_patch":
                    tool_started = perf_counter()
                    result, working_draft = _apply_draft_patch(
                        working_draft, normalized_arguments)
                    stage_latencies_ms[f"tool_{iteration_count}_{tool_name}"] = _elapsed_ms(
                        tool_started)
                elif tool_name == "apply_prop_placements":
                    tool_started = perf_counter()
                    result, working_draft = _apply_prop_placements_tool(
                        working_draft, normalized_arguments)
                    stage_latencies_ms[f"tool_{iteration_count}_{tool_name}"] = _elapsed_ms(
                        tool_started)
                else:
                    # --- Bridge tools: delegate to Next.js world-engine ---
                    tool_started = perf_counter()
                    result = await self._bridge_execute(tool_name, normalized_arguments)
                    stage_latencies_ms[f"tool_{iteration_count}_{tool_name}"] = _elapsed_ms(
                        tool_started)

                if "error" in result:
                    tool_error_seen = True

                tool_ok = bool(result.get("ok", False))
                tool_results.append(
                    ToolResult(
                        tool_name=tool_enum,
                        ok=tool_ok,
                        payload=result,
                    )
                )

                if on_tool_event is not None:
                    on_tool_event(tool_name, "done",
                                  tool_ok, len(tool_results))

                if tool_name == "auto_layout_scene" and result.get("ok"):
                    working_draft = _apply_auto_layout_result(
                        working_draft, result)

                # Safety-net: after suggest_prop_placements, auto-repair ONLY props whose
                # anchor_ref references a module instance that doesn't exist in the layout.
                # Valid placements are left untouched; use apply_prop_placements to commit new ones.
                if tool_name == "suggest_prop_placements" and result.get("ok"):
                    placements = result.get("placements", [])
                    if placements:
                        known_instances = {
                            m.instance_id for m in working_draft.layout.modules}
                        broken_indexes = [
                            i for i, p in enumerate(working_draft.props)
                            if not p.anchor_ref
                            or "." not in p.anchor_ref
                            or p.anchor_ref.split(".")[0] not in known_instances
                        ]
                        if broken_indexes:
                            repaired = _repair_prop_anchors(
                                working_draft, placements, broken_indexes)
                            if repaired is not None:
                                working_draft = repaired

                # Capture compiled manifest if compile succeeded
                if tool_name == "compile_scene" and result.get("ok"):
                    compiled_manifest = result.get("manifest")
                    termination_reason = "compiled"

                messages.append(
                    {
                        "role": "tool",
                        "tool_call_id": tc.id,
                        "content": json.dumps(result),
                    }
                )

                if not tool_ok:
                    tool_failure_seen = True
                    # Retry with same exact model input only for transient execution errors,
                    # not deterministic validation failures that the model should repair.
                    retry_same_input = bool(result.get(
                        "error")) and not bool(result.get("issues"))
                    break

            if termination_reason == "invalid_tool_call":
                break

            if tool_failure_seen:
                if retry_same_input:
                    # Retry by re-calling the model with the exact same input as before this turn.
                    messages = model_input_snapshot
                    same_input_retry_count += 1
                    if same_input_retry_count > 1:
                        termination_reason = "tool_error"
                        break
                    continue
                # Non-transient tool failures (e.g., validator issues) should be visible
                # to the model in the next turn so it can repair the draft.
                same_input_retry_count = 0
                continue

            same_input_retry_count = 0

            # Stop once we have a compiled manifest
            if compiled_manifest is not None:
                break

            if perf_counter() - loop_started >= loop_timeout_seconds:
                termination_reason = "planner_timeout"
                break

        if compiled_manifest is None and termination_reason == "model_stopped" and tool_results:
            termination_reason = "tool_error" if tool_error_seen else "validation_unresolved"

        return HermesLoopResult(
            working_draft=working_draft,
            executed_calls=executed_calls,
            tool_results=tool_results,
            compiled_manifest=compiled_manifest,
            termination_reason=termination_reason,
            iteration_count=iteration_count,
            stage_latencies_ms=stage_latencies_ms,
        )

    def _resolve_provider(self, provider: PlannerProvider) -> BaseChatClient | None:
        """Legacy helper kept for backward compatibility (test_planner_uses_configured_provider_slot)."""
        if provider is PlannerProvider.STUB:
            return None

        client = self.clients.get(provider)

        if client is None:
            raise ProviderConfigurationError(
                f"Provider '{provider.value}' is not configured in the current environment.",
            )

        return client


def infer_prompt_intent(prompt: str, world_family_hint: str | None) -> PromptIntent:
    normalized = prompt.lower()

    environment_tags = _dedupe(
        _extract_tags(normalized, [
            "forest", "castle", "cavern", "hallway", "outdoor",
            "city", "neon", "urban", "alley", "rooftop", "subway", "plaza",
        ])
        + _extract_tags_whole_word(normalized, ["wizard", "academy", "magic"]),
    )
    mood_tags = _dedupe(
        _extract_tags(normalized, [
            "moonlit", "night", "fog", "tense", "calm", "bright",
            "dark", "chase", "rain", "glow", "electric",
        ]),
    )
    object_motifs = _dedupe(
        _extract_tags(normalized, [
            "lantern", "lanterns", "ruins", "runes", "bridge", "path",
            "sign", "neon sign", "barrel", "crate", "torch",
        ]),
    )

    if not environment_tags and world_family_hint:
        environment_tags = [world_family_hint]

    interaction_tone = None
    if "tense" in normalized:
        interaction_tone = "slightly_tense"
    elif "calm" in normalized or "gentle" in normalized:
        interaction_tone = "calm"

    complexity = "high" if "complex" in normalized or "dense" in normalized else "medium"

    return PromptIntent(
        prompt=prompt,
        world_family_hint=world_family_hint,
        environment_tags=environment_tags,
        mood_tags=mood_tags,
        object_motifs=object_motifs,
        interaction_tone=interaction_tone,
        complexity=complexity,
    )


def infer_world_family_from_intent(intent: PromptIntent) -> str | None:
    """Derive a world_family slug from a PromptIntent's environment_tags.

    Priority order: forest → magical_forest, castle → enchanted_castle,
    city/neon/urban → neon_city, wizard/academy/magic → wizard_academy.
    Falls back to the first environment tag (raw) if no recognised keyword
    matches, or None when there are no tags.
    """
    tags = [t.lower() for t in intent.environment_tags]
    for tag in tags:
        if "forest" in tag:
            return "magical_forest"
        if "castle" in tag:
            return "enchanted_castle"
        if tag in ("city", "neon", "urban"):
            return "neon_city"
        if tag in ("wizard", "academy", "magic"):
            return "wizard_academy"
    # Secondary pass: check if any tag contains city/neon/urban/wizard/academy/magic as a substring
    for tag in tags:
        if "city" in tag or "neon" in tag or "urban" in tag:
            return "neon_city"
        if "wizard" in tag or "academy" in tag or "magic" in tag:
            return "wizard_academy"
    return tags[0] if tags else None


def load_seed_scene_draft() -> SceneSpecDraftEnvelope:
    repo_root = Path(__file__).resolve().parents[4]
    seed_path = repo_root / "content" / "scenes" / "moonlit-forest-v0.json"

    with seed_path.open("r", encoding="utf-8") as file:
        return SceneSpecDraftEnvelope.model_validate(deepcopy(json.load(file)))


def _extract_json_object(text: str) -> dict:
    """Extract the outermost JSON object from text that may contain surrounding prose."""
    # Find the first { and match its closing }
    start = text.find("{")
    if start == -1:
        raise ValueError("No JSON object found in content")

    depth = 0
    in_string = False
    escape_next = False

    for i, char in enumerate(text[start:], start=start):
        if escape_next:
            escape_next = False
            continue
        if char == "\\" and in_string:
            escape_next = True
            continue
        if char == '"':
            in_string = not in_string
            continue
        if in_string:
            continue
        if char == "{":
            depth += 1
        elif char == "}":
            depth -= 1
            if depth == 0:
                return json.loads(text[start: i + 1])

    raise ValueError("Unmatched braces in content")


def _extract_tags(prompt: str, candidates: list[str]) -> list[str]:
    return [candidate for candidate in candidates if candidate in prompt]


def _extract_tags_whole_word(prompt: str, candidates: list[str]) -> list[str]:
    """Like _extract_tags but requires whole-word matches (using regex word boundaries)."""
    return [candidate for candidate in candidates if re.search(rf"\b{re.escape(candidate)}\b", prompt)]


def _dedupe(values: list[str]) -> list[str]:
    seen: set[str] = set()
    deduped: list[str] = []

    for value in values:
        normalized = value.rstrip("s")

        if normalized in seen:
            continue

        seen.add(normalized)
        deduped.append(normalized)

    return deduped


def _build_scene_context(intent: PromptIntent, prompt: str) -> str:
    """Build a short design context string from the director's intent."""
    parts = [f"User prompt: {prompt}"]
    if intent.world_family_hint:
        parts.append(f"World family: {intent.world_family_hint}")
    if intent.mood_tags:
        parts.append(f"Mood: {', '.join(intent.mood_tags)}")
    if intent.environment_tags:
        parts.append(f"Environment: {', '.join(intent.environment_tags)}")
    if intent.object_motifs:
        parts.append(f"Key objects: {', '.join(intent.object_motifs)}")
    if intent.complexity:
        parts.append(f"Complexity: {intent.complexity}")
    if intent.interaction_tone:
        parts.append(f"Tone: {intent.interaction_tone}")
    return "\n".join(parts)


def _build_visual_revision_context(
    request: VisualRevisionRequest,
    reasoner_review: ReasonerReview,
) -> str:
    """Build guidance for the Hermes builder after visual seer review."""
    history_slice = request.review_history[-4:]
    lines: list[str] = [
        f"User prompt: {request.prompt}",
        f"Visual revision pass: {request.pass_index}",
        f"Seer summary: {request.seer_report.summary}",
        f"Seer should revise: {request.seer_report.should_revise}",
        f"Reasoner summary: {reasoner_review.summary}",
        f"Reasoner satisfied: {reasoner_review.satisfied}",
    ]
    if request.seer_report.blocking_visual_issues:
        lines.append(
            "Seer blocking issues: "
            + "; ".join(request.seer_report.blocking_visual_issues)
        )
    if reasoner_review.blocking_issues:
        lines.append(
            "Reasoner blocking issues: "
            + "; ".join(reasoner_review.blocking_issues)
        )
    if reasoner_review.next_actions:
        lines.append(
            "Reasoner next actions: " + "; ".join(reasoner_review.next_actions)
        )
    if request.seer_report.recommended_revisions:
        lines.append(
            "Seer recommended revisions: "
            + "; ".join(request.seer_report.recommended_revisions)
        )
    if history_slice:
        condensed = [
            {
                "pass_index": entry.pass_index,
                "seer_should_revise": entry.seer_should_revise,
                "reasoner_satisfied": entry.reasoner_satisfied,
                "seer_summary": entry.seer_summary,
                "reasoner_summary": entry.reasoner_summary,
            }
            for entry in history_slice
        ]
        lines.append("Recent review history: " + json.dumps(condensed))
    lines.append(
        "Builder instructions: address unresolved blocking visual issues first, use deterministic tools, then validate and compile when ready."
    )
    return "\n".join(lines)


def _elapsed_ms(started_at: float) -> float:
    return round((perf_counter() - started_at) * 1000, 2)


def _prefix_stage_latencies(prefix: str, latencies: dict[str, float]) -> dict[str, float]:
    return {f"{prefix}.{key}": value for key, value in latencies.items()}


def _bridge_draft_payload(draft: SceneSpecDraftEnvelope) -> dict[str, Any]:
    return draft.model_dump(mode="json", by_alias=True, exclude_none=True)


def _has_layout_issue(issues: list[dict[str, Any]]) -> bool:
    layout_issue_codes = {"CONNECTOR_GAP",
                          "MODULE_OVERLAP", "LAYOUT_DISCONNECTED"}
    return any(issue.get("code") in layout_issue_codes for issue in issues)


def _invalid_prop_indexes(issues: list[dict[str, Any]]) -> list[int]:
    invalid_indexes: list[int] = []
    prop_issue_codes = {
        "PROP_ANCHOR_INVALID",
        "PROP_ANCHOR_NOT_FOUND",
        "PROP_ANCHOR_KIND_MISMATCH",
        "PROP_ANCHOR_TAG_MISMATCH",
        "PROP_ANCHOR_OCCUPIED",
    }
    for issue in issues:
        if issue.get("code") not in prop_issue_codes:
            continue
        path = issue.get("path") or []
        if len(path) < 2 or path[0] != "props":
            continue
        try:
            index = int(path[1])
        except (TypeError, ValueError):
            continue
        if index not in invalid_indexes:
            invalid_indexes.append(index)
    return invalid_indexes


def _apply_auto_layout_result(
    draft: SceneSpecDraftEnvelope,
    layout_result: dict[str, Any],
) -> SceneSpecDraftEnvelope:
    draft_payload = draft.model_dump(mode="json", by_alias=True)
    draft_payload.setdefault("layout", {})
    draft_payload["layout"]["modules"] = layout_result.get(
        "modules", draft_payload["layout"]["modules"])
    draft_payload["layout"]["connections"] = layout_result.get(
        "connections",
        draft_payload["layout"]["connections"],
    )
    return SceneSpecDraftEnvelope.model_validate(draft_payload)


def _repair_prop_anchors(
    draft: SceneSpecDraftEnvelope,
    placements: list[dict[str, Any]],
    prop_indexes: list[int],
) -> SceneSpecDraftEnvelope | None:
    draft_payload = draft.model_dump(mode="json", by_alias=True)
    props = draft_payload.get("props", [])
    if not isinstance(props, list):
        return None

    used_anchor_refs = {
        prop.get("anchor_ref")
        for index, prop in enumerate(props)
        if isinstance(prop, dict) and index not in prop_indexes
    }
    updated = False

    for index in prop_indexes:
        if index >= len(props):
            continue
        prop_entry = props[index]
        if not isinstance(prop_entry, dict):
            continue
        prop_id = prop_entry.get("prop_id")
        if not isinstance(prop_id, str):
            continue
        candidate = next(
            (
                placement
                for placement in placements
                if placement.get("prop_id") == prop_id
                and placement.get("anchor_ref") not in used_anchor_refs
            ),
            None,
        )
        if candidate is None:
            continue
        anchor_ref = candidate.get("anchor_ref")
        if not isinstance(anchor_ref, str):
            continue
        prop_entry["anchor_ref"] = anchor_ref
        used_anchor_refs.add(anchor_ref)
        updated = True

    if not updated:
        return None

    draft_payload["props"] = props
    return SceneSpecDraftEnvelope.model_validate(draft_payload)


def _apply_draft_patch(
    draft: SceneSpecDraftEnvelope,
    arguments: dict[str, Any],
) -> tuple[dict[str, Any], SceneSpecDraftEnvelope]:
    """Python-side handler for apply_draft_patch tool.

    Applies full-section replacements to the working draft.
    Returns (tool_result, updated_draft).
    """
    payload = draft.model_dump(mode="json", by_alias=True)
    changed: list[str] = []

    if "modules" in arguments:
        payload.setdefault("layout", {})["modules"] = arguments["modules"]
        changed.append("modules")
    if "connections" in arguments:
        payload.setdefault("layout", {})[
            "connections"] = arguments["connections"]
        changed.append("connections")
    if "props" in arguments:
        payload["props"] = arguments["props"]
        changed.append("props")
    if "atmosphere" in arguments:
        payload["atmosphere"] = arguments["atmosphere"]
        changed.append("atmosphere")
    if "ui" in arguments:
        payload["ui"] = arguments["ui"]
        changed.append("ui")
    if "constraints" in arguments:
        payload["constraints"] = arguments["constraints"]
        changed.append("constraints")
    if "visual_overrides" in arguments:
        payload["visual_overrides"] = arguments["visual_overrides"]
        changed.append("visual_overrides")

    try:
        updated = SceneSpecDraftEnvelope.model_validate(payload)
    except Exception as exc:
        return {"ok": False, "error": f"Draft patch produced invalid draft: {exc}"}, draft

    result: dict[str, Any] = {
        "ok": True,
        "changed_fields": changed,
        "draft": updated.model_dump(mode="json", by_alias=True),
    }
    return result, updated


def _apply_prop_placements_tool(
    draft: SceneSpecDraftEnvelope,
    arguments: dict[str, Any],
) -> tuple[dict[str, Any], SceneSpecDraftEnvelope]:
    """Python-side handler for apply_prop_placements tool.

    Merges or replaces props in the working draft from a list of {prop_id, anchor_ref}.
    Returns (tool_result, updated_draft).
    """
    placements: list[dict[str, Any]] = arguments.get("placements", [])
    mode: str = arguments.get("mode", "append")

    payload = draft.model_dump(mode="json", by_alias=True)
    existing_props: list[dict[str, Any]] = list(payload.get("props", []))
    constraints = payload.get("constraints", {})
    max_props: int = constraints.get("max_props", 6)
    max_budget: int = constraints.get("max_budget_points", 30)

    # Build occupied anchor set from props we're keeping
    base_props = [] if mode == "replace" else existing_props
    occupied_anchors: set[str] = {
        p["anchor_ref"] for p in base_props if isinstance(p.get("anchor_ref"), str)
    }

    accepted: list[dict[str, Any]] = []
    rejected: list[dict[str, Any]] = []

    # Rough budget: count existing module points (2pt each as a heuristic)
    module_budget = len(payload.get("layout", {}).get("modules", [])) * 2
    current_prop_budget = sum(2 for _ in base_props)  # conservative estimate

    for placement in placements:
        prop_id = placement.get("prop_id")
        anchor_ref = placement.get("anchor_ref")

        if not isinstance(prop_id, str) or not isinstance(anchor_ref, str):
            rejected.append(
                {**placement, "reason": "missing prop_id or anchor_ref"})
            continue
        if anchor_ref in occupied_anchors:
            rejected.append(
                {**placement, "reason": f"anchor_ref '{anchor_ref}' already occupied"})
            continue
        if len(base_props) + len(accepted) >= max_props:
            rejected.append(
                {**placement, "reason": f"would exceed max_props ({max_props})"})
            continue
        if module_budget + current_prop_budget + 2 > max_budget:
            rejected.append(
                {**placement, "reason": f"would exceed max_budget_points ({max_budget})"})
            continue

        accepted.append({"prop_id": prop_id, "anchor_ref": anchor_ref})
        occupied_anchors.add(anchor_ref)
        current_prop_budget += 2  # assume 2pt per prop conservatively

    new_props = base_props + accepted
    payload["props"] = new_props

    try:
        updated = SceneSpecDraftEnvelope.model_validate(payload)
    except Exception as exc:
        return {"ok": False, "error": f"Prop placements produced invalid draft: {exc}"}, draft

    result: dict[str, Any] = {
        "ok": True,
        "accepted": accepted,
        "rejected": rejected,
        "prop_count": len(new_props),
        "budget_used_props": current_prop_budget,
        "draft": updated.model_dump(mode="json", by_alias=True),
    }
    return result, updated


def _merge_visual_overrides(
    draft: SceneSpecDraftEnvelope,
    overrides: VisualOverrides,
) -> SceneSpecDraftEnvelope:
    payload = draft.model_dump(mode="json", by_alias=True)
    payload["visual_overrides"] = overrides.model_dump(
        mode="json",
        by_alias=True,
        exclude_none=True,
    )
    return SceneSpecDraftEnvelope.model_validate(payload)


def _has_any_visual_override(overrides: VisualOverrides) -> bool:
    return bool(
        overrides.module_overrides
        or overrides.prop_overrides
        or overrides.light_overrides
        or overrides.atmosphere_override
    )


def _default_reasoner_review(
    seer_should_revise: bool,
    overrides: VisualOverrides,
) -> ReasonerReview:
    has_patch = _has_any_visual_override(overrides)
    if seer_should_revise or has_patch:
        return ReasonerReview(
            summary="Reasoner expects another rendered review pass after applying the current visual changes.",
            satisfied=False,
            confidence=0.35,
            blocking_issues=[],
            next_actions=[
                "Re-render the scene and run the multi-view seer review again."],
        )

    return ReasonerReview(
        summary="Reasoner sees no remaining visual blockers from the current review context.",
        satisfied=True,
        confidence=0.35,
        blocking_issues=[],
        next_actions=[],
    )


def _visual_overrides_match_draft(
    draft: SceneSpecDraftEnvelope,
    overrides: VisualOverrides,
) -> bool:
    current = draft.visual_overrides.model_dump(
        mode="json",
        by_alias=True,
        exclude_none=True,
    )
    proposed = overrides.model_dump(
        mode="json",
        by_alias=True,
        exclude_none=True,
    )
    return current == proposed


def _annotate_compiled_manifest_trace(
    compiled_manifest: dict[str, Any],
    planner_trace: PlannerTrace,
) -> None:
    trace = compiled_manifest.get("trace")
    if not isinstance(trace, dict):
        trace = {}
        compiled_manifest["trace"] = trace

    trace["request_id"] = planner_trace.request_id
    trace["snapshot_id"] = trace.get("snapshot_id", "registry-live")
    trace["director_model"] = planner_trace.director_model
    trace["refiner_model"] = planner_trace.refiner_model
    if planner_trace.seer_model is not None:
        trace["seer_model"] = planner_trace.seer_model
    trace["iteration_count"] = planner_trace.iteration_count
    trace["termination_reason"] = planner_trace.termination_reason
    trace["stage_latencies_ms"] = planner_trace.stage_latencies_ms
    trace["seer_views_captured"] = planner_trace.seer_views_captured
    trace["visual_revision_applied"] = planner_trace.visual_revision_applied


def _collect_validation_issues(tool_results: list[ToolResult]) -> list[ValidationIssue]:
    validation_issues: list[ValidationIssue] = []
    seen: set[tuple[str, str, tuple[str, ...]]] = set()

    for tool_result in tool_results:
        payload_issues = tool_result.payload.get("issues", [])
        if not isinstance(payload_issues, list):
            continue
        for issue in payload_issues:
            if not isinstance(issue, dict):
                continue
            code = issue.get("code")
            message = issue.get("message")
            if not isinstance(code, str) or not isinstance(message, str):
                continue
            path = issue.get("path") or []
            if not isinstance(path, list):
                path = []
            normalized_path = tuple(str(part) for part in path)
            issue_key = (code, message, normalized_path)
            if issue_key in seen:
                continue
            seen.add(issue_key)
            validation_issues.append(
                ValidationIssue(
                    code=code,
                    message=message,
                    severity=str(issue.get("severity") or "error"),
                    path=list(normalized_path),
                )
            )

    return validation_issues
