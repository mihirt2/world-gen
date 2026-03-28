import asyncio
import json
import re
from copy import deepcopy
from dataclasses import dataclass
from pathlib import Path
from time import perf_counter
from typing import Any
from uuid import uuid4

from app.clients.base import BaseChatClient
from app.clients.k2_think import K2ThinkClient
from app.clients.openrouter import OpenRouterClient
from app.clients.scene_feedback import SceneFeedbackClient
from app.clients.tool_bridge import ToolBridgeClient
from app.config import Settings
from app.models.contracts import (
    DirectorTurn,
    PlannerProvider,
    PlannerRequest,
    PlannerResponse,
    PlannerTrace,
    PromptIntent,
    SceneSpecDraftEnvelope,
    ToolCall,
    ToolName,
    ToolResult,
    ValidationIssue,
)
from app.services.tools import openai_tool_specs


CATALOG_SUMMARY = """
Available world families and modules:

magical_forest:
- forest_path_A (tags: forest,path,night_friendly | connectors: entry_south,exit_north | anchors: anchor_lantern_02,anchor_crate_01)
- forest_clearing_B (tags: forest,conversation,open_space | connectors: entry_south,exit_north,entry_west | anchors: anchor_lantern_01,anchor_stool_01,anchor_focus_01)
- forest_overlook_C (tags: forest,vista,elevated | connectors: entry_south,exit_east | anchors: anchor_signal_01,anchor_bench_01)
- forest_grove_D (tags: forest,dense,magical,night_friendly | connectors: entry_south,exit_north,exit_west | anchors: anchor_mushroom_01,anchor_lantern_03)
- forest_ruins_E (tags: forest,ruins,ancient,magical | connectors: entry_south,exit_east | anchors: anchor_obelisk_01,anchor_torch_04)

enchanted_castle:
- castle_courtyard_A (tags: castle,outdoor,courtyard,stone,medieval | connectors: entry_south,exit_north,exit_east | anchors: anchor_torch_01,anchor_statue_01,anchor_bench_01)
- castle_hallway_B (tags: castle,indoor,hallway,stone,medieval | connectors: entry_south,exit_north | anchors: anchor_torch_02,anchor_torch_03)
- castle_tower_C (tags: castle,outdoor,tower,stone,medieval,vista | connectors: entry_south,exit_west | anchors: anchor_beacon_01,anchor_crate_02)
- castle_library_D (tags: castle,indoor,library,stone,medieval,study | connectors: entry_south,exit_north | anchors: anchor_shelf_01,anchor_candle_01)
- castle_garden_E (tags: castle,outdoor,garden,medieval,open_space | connectors: entry_south,exit_west | anchors: anchor_fountain_01,anchor_bench_03)

neon_city:
- city_plaza_A (tags: urban,neon,night,scifi,plaza,open_space | connectors: entry_south,exit_north,exit_east | anchors: anchor_sign_01,anchor_bench_02,anchor_kiosk_01)
- city_alley_B (tags: urban,neon,night,scifi,alley,path | connectors: entry_south,exit_north | anchors: anchor_sign_02,anchor_sign_03)
- city_rooftop_C (tags: urban,neon,night,scifi,rooftop,elevated | connectors: entry_south,exit_west | anchors: anchor_antenna_01,anchor_vent_01)
- city_market_D (tags: urban,neon,night,scifi,market,open_space,conversation | connectors: entry_south,exit_north,exit_west | anchors: anchor_sign_04,anchor_vendor_01)
- city_subway_E (tags: urban,neon,night,scifi,underground,path,transit | connectors: entry_south,exit_north | anchors: anchor_sign_05,anchor_sign_06)

wizard_academy:
- academy_courtyard_A (tags: wizard,academy,outdoor,stone,magical,conversation,open_space | connectors: entry_south,exit_north,exit_east | anchors: anchor_crystal_01,anchor_bench_04,anchor_lantern_04)
- academy_hallway_B (tags: wizard,academy,indoor,stone,magical,corridor,hallway | connectors: entry_south,exit_north | anchors: anchor_torch_05,anchor_torch_06)
- academy_library_C (tags: wizard,academy,indoor,library,magical,study | connectors: entry_south,exit_west | anchors: anchor_tome_01,anchor_crystal_02)
- academy_tower_D (tags: wizard,academy,outdoor,tower,magical,elevated,vista | connectors: entry_south,exit_east | anchors: anchor_beacon_02,anchor_crystal_03)
- academy_garden_E (tags: wizard,academy,outdoor,garden,magical,open_space | connectors: entry_south,exit_west | anchors: anchor_herb_01,anchor_stone_01)

Props:
- lantern_hanging (requires anchor tags: hanging)
- camp_stool (requires: ground)
- rune_obelisk (requires: focal)
- wall_torch (requires: hanging,wall)
- knight_statue (requires: ground,stone)
- neon_sign (requires: hanging,neon)
- holoboard (requires: focal)
- glowing_mushroom (requires: ground,magical)
- ancient_tome (requires: ground,focal)
- magic_crystal (requires: focal,magical)
- stone_fountain (requires: ground,focal)
- vendor_stall (requires: ground,conversation)
- crystal_orb (requires: focal,elevated)

DSL version: "0.1"
Prop anchor_ref format: "<instance_id>.<anchor_id>" e.g. "m1.anchor_lantern_02"
Connection format: {"from": "<instance_id>.<connector_id>", "to": "<instance_id>.<connector_id>"}
"""

K2_SYSTEM_PROMPT = """You are a 3D world scene designer for a kids' world-building app.

Given a user prompt, output a valid SceneSpecDraft JSON that creates an interesting, playable scene.

Rules:
- Use ONLY modules and props from the catalog provided
- prop anchor_ref must be "<instance_id>.<anchor_id>" where instance_id matches a module in the layout
- connections must link compatible connectors (entry_* connects to exit_*)
- max_budget_points default 30, each module and prop costs budget_points
- dsl_version must be "0.1"
- scene_id should be a short slug like "wizard-forest-01"

Output ONLY valid JSON matching this schema, no markdown, no explanation:
{
  "scene_id": "...",
  "dsl_version": "0.1",
  "world_family": "...",
  "layout": {
    "modules": [{"module_id": "...", "instance_id": "m1", "transform": {"position": [0,0,0], "rotation": [0,0,0], "scale": [1,1,1]}}],
    "connections": [{"from": "m1.exit_north", "to": "m2.entry_south"}]
  },
  "atmosphere": {"skybox": "...", "lighting": "...", "fog_density": 0.2, "ambient_audio": "..."},
  "props": [{"prop_id": "...", "anchor_ref": "m1.anchor_..."}],
  "constraints": {"max_props": 6, "max_budget_points": 30, "interaction_radius": 3.0}
}"""

HERMES_SYSTEM_PROMPT = """You are a scene builder and repair agent for a deterministic 3D world engine.

You are given a working draft, and your job is to iteratively improve it until it compiles into a coherent scene.

Use the tools in this order whenever helpful:

1. get_module_details / get_prop_details to inspect exact connectors, anchors, tags, and budgets
2. auto_layout_scene to snap selected modules into a coherent connected layout
3. suggest_prop_placements to discover valid anchor_ref choices
4. inspect_scene to detect overlaps, connector gaps, budget issues, and under-filled anchors
5. validate_scene to confirm the draft is valid
6. compile_scene only after validation succeeds

Rules:
- Treat the draft as mutable working state.
- When a tool returns improved modules/connections/placements, incorporate those into the next draft you pass to tools.
- Prefer deterministic tools over guessing transforms by hand.
- Do not stop at "valid enough" if inspect_scene still shows spatial problems.
- Stop only once compile_scene succeeds.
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
        self.clients = clients if clients is not None else self._build_clients(settings)
        self.bridge = ToolBridgeClient(settings)
        self.feedback_client: SceneFeedbackClient | None = (
            SceneFeedbackClient(settings) if settings.scene_feedback_enabled else None
        )

    def _build_clients(self, settings: Settings) -> dict[PlannerProvider, BaseChatClient]:
        clients: dict[PlannerProvider, BaseChatClient] = {}

        if settings.k2_configured:
            clients[PlannerProvider.K2_THINK] = K2ThinkClient(settings)

        if settings.openrouter_configured:
            clients[PlannerProvider.OPENROUTER] = OpenRouterClient(settings)

        return clients

    def resolve_iteration_limit(self, requested_iterations: int) -> int:
        return min(requested_iterations, self.settings.planner_max_iterations)

    async def plan(self, request: PlannerRequest) -> PlannerResponse:
        request_id = f"plan-{uuid4().hex[:12]}"
        intent = infer_prompt_intent(request.prompt, request.world_family_hint)
        max_iters = self.resolve_iteration_limit(request.max_iterations)
        stage_latencies_ms: dict[str, float] = {}

        # Phase 1: K2 generates initial SceneSpecDraft (falls back to seed if not configured)
        draft_started = perf_counter()
        draft = await self._k2_generate_draft(request, intent)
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
        stage_latencies_ms.update(_prefix_stage_latencies("preflight", preflight_stage_latencies))

        # Phase 2: OpenRouter/Hermes refines via tool calls (skipped if not configured)
        hermes_started = perf_counter()
        loop_result = await self._hermes_refine_loop(working_draft, max_iters)
        stage_latencies_ms["hermes_total"] = _elapsed_ms(hermes_started)
        stage_latencies_ms.update(_prefix_stage_latencies("hermes", loop_result.stage_latencies_ms))
        final_draft = loop_result.working_draft
        executed_calls = list(loop_result.executed_calls)
        tool_results = list(loop_result.tool_results)
        compiled_manifest = loop_result.compiled_manifest
        termination_reason = loop_result.termination_reason
        iteration_count = loop_result.iteration_count

        # Phase 3: Visual critique (only if enabled and we got a compiled manifest)
        feedback_critique: str | None = None
        if self.feedback_client is not None and compiled_manifest is not None:
            feedback_started = perf_counter()
            try:
                critique_result = await self.feedback_client.get_critique(
                    manifest=compiled_manifest,
                    original_prompt=request.prompt,
                )
                if critique_result.get("ok") and critique_result.get("feedback"):
                    feedback_critique = critique_result.get("feedback", "") or ""
                    issues = critique_result.get("issues", []) or []

                    if not isinstance(feedback_critique, str):
                        feedback_critique = ""

                    if not isinstance(issues, list):
                        issues = []
                    # If there are issues, run one more K2 revision with the critique
                    if issues and len(issues) > 0:
                        critique_prompt = (
                            f"Original prompt: {request.prompt}\n\n"
                            f"Visual critique of current scene:\n{feedback_critique}\n\n"
                            f"Specific issues to fix:\n"
                            + "\n".join(f"- {i}" for i in issues)
                            + "\n\nOutput a revised SceneSpecDraft JSON addressing these issues:"
                        )
                        revised_request = PlannerRequest(
                            prompt=critique_prompt,
                            world_family_hint=request.world_family_hint,
                            max_iterations=request.max_iterations,
                            provider=request.provider,
                        )
                        revised_intent = PromptIntent(
                            prompt=critique_prompt,
                            world_family_hint=intent.world_family_hint,
                            environment_tags=intent.environment_tags,
                            mood_tags=intent.mood_tags,
                            object_motifs=intent.object_motifs,
                            complexity=intent.complexity,
                            interaction_tone=intent.interaction_tone,
                        )
                        revised_envelope = await self._k2_generate_draft(
                            revised_request,
                            revised_intent,
                        )
                        if revised_envelope.scene_id != "moonlit-forest-v0":
                            revised_preflight_started = perf_counter()
                            revised_working_draft, revised_actions, revised_preflight_latencies = (
                                await self._run_preflight_repairs(revised_envelope)
                            )
                            stage_latencies_ms["feedback_preflight_total"] = _elapsed_ms(
                                revised_preflight_started
                            )
                            stage_latencies_ms.update(
                                _prefix_stage_latencies(
                                    "feedback_preflight", revised_preflight_latencies
                                )
                            )
                            preflight_actions.extend([f"feedback:{action}" for action in revised_actions])
                            # Re-run the Hermes loop on the revised draft
                            revised_hermes_started = perf_counter()
                            revised_loop_result = await self._hermes_refine_loop(
                                revised_working_draft,
                                max_iters,
                            )
                            stage_latencies_ms["feedback_hermes_total"] = _elapsed_ms(
                                revised_hermes_started
                            )
                            stage_latencies_ms.update(
                                _prefix_stage_latencies(
                                    "feedback_hermes", revised_loop_result.stage_latencies_ms
                                )
                            )
                            executed_calls.extend(revised_loop_result.executed_calls)
                            tool_results.extend(revised_loop_result.tool_results)
                            if revised_loop_result.compiled_manifest is not None:
                                compiled_manifest = revised_loop_result.compiled_manifest
                                final_draft = revised_loop_result.working_draft
                                termination_reason = revised_loop_result.termination_reason
                                iteration_count += revised_loop_result.iteration_count

            except Exception:
                pass  # feedback loop is best-effort, never fail the main plan
            finally:
                stage_latencies_ms["feedback_total"] = _elapsed_ms(feedback_started)

        k2_client = self.clients.get(PlannerProvider.K2_THINK)
        hermes_client = self.clients.get(PlannerProvider.OPENROUTER)
        planner_trace = PlannerTrace(
            request_id=request_id,
            director_model=k2_client.describe()["model"] if k2_client is not None else None,
            refiner_model=hermes_client.describe()["model"] if hermes_client is not None else None,
            preflight_actions=preflight_actions,
            iteration_count=iteration_count,
            termination_reason=termination_reason,
            stage_latencies_ms=stage_latencies_ms,
        )
        if compiled_manifest is not None:
            _annotate_compiled_manifest_trace(compiled_manifest, planner_trace)

        note_parts = [
            f"Termination: {planner_trace.termination_reason}.",
            f"Hermes executed {len(executed_calls)} tool calls.",
        ]
        if planner_trace.preflight_actions:
            note_parts.insert(0, f"Preflight: {', '.join(planner_trace.preflight_actions)}.")
        if planner_trace.director_model:
            note_parts.insert(0, f"Configured model: {planner_trace.director_model}.")
        if planner_trace.refiner_model:
            insert_index = 1 if planner_trace.director_model else 0
            note_parts.insert(insert_index, f"Refiner model: {planner_trace.refiner_model}.")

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
            {"draft": working_draft.model_dump(mode="json", by_alias=True)},
        )
        stage_latencies_ms["validate_initial"] = _elapsed_ms(validate_started)

        if (
            len(working_draft.layout.modules) > 1
            and _has_layout_issue(validation_result.get("issues", []))
        ):
            root_position = list(working_draft.layout.modules[0].transform.position)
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
                working_draft = _apply_auto_layout_result(working_draft, layout_result)
                actions.append("auto_layout_scene")
                validate_started = perf_counter()
                validation_result = await self._bridge_execute(
                    "validate_scene",
                    {"draft": working_draft.model_dump(mode="json", by_alias=True)},
                )
                stage_latencies_ms["validate_after_layout"] = _elapsed_ms(validate_started)

        prop_issue_indexes = _invalid_prop_indexes(validation_result.get("issues", []))
        if prop_issue_indexes:
            placements_started = perf_counter()
            placements_result = await self._bridge_execute(
                "suggest_prop_placements",
                {"draft": working_draft.model_dump(mode="json", by_alias=True)},
            )
            stage_latencies_ms["suggest_prop_placements"] = _elapsed_ms(placements_started)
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

        modules_data = modules_result if isinstance(modules_result, dict) else {}
        props_data = props_result if isinstance(props_result, dict) else {}

        return {
            "modules": modules_data.get("modules", []),
            "props": props_data.get("props", []),
        }

    async def _k2_generate_draft(
        self,
        request: PlannerRequest,
        intent: PromptIntent,
    ) -> SceneSpecDraftEnvelope:
        """Phase 1: Ask K2 to reason about the prompt and output a SceneSpecDraft."""
        k2_client = self.clients.get(PlannerProvider.K2_THINK)
        if k2_client is None:
            # No K2 configured — fall back to seed draft
            return load_seed_scene_draft()

        world_hint = ""
        if request.world_family_hint:
            world_hint = f"\nPreferred world family: {request.world_family_hint}"

        # Fetch the real catalog before K2 generates so it only picks valid IDs
        catalog = await self._fetch_catalog_async(intent)
        if isinstance(catalog, dict):
            catalog_section = "\n\nLive asset catalog (use ONLY these IDs):\n" + json.dumps(
                catalog, indent=2
            )
        else:
            # Fell back to static summary string
            catalog_section = "\n\nAsset catalog:\n" + catalog

        messages: list[dict[str, Any]] = [
            {
                "role": "system",
                "content": K2_SYSTEM_PROMPT + catalog_section,
            },
            {
                "role": "user",
                "content": f"Create a scene for: {request.prompt}{world_hint}",
            },
        ]

        try:
            response = await k2_client.generate(messages)
            raw_content = response.content.strip()

            # Strip markdown code fences if present
            if raw_content.startswith("```"):
                lines = raw_content.split("\n")
                raw_content = "\n".join(lines[1:-1]) if len(lines) > 2 else raw_content

            # Try direct parse first; if that fails, extract the largest JSON object
            try:
                data = json.loads(raw_content)
            except json.JSONDecodeError:
                data = _extract_json_object(raw_content)

            data.setdefault("dsl_version", "0.1")
            return SceneSpecDraftEnvelope.model_validate(data)
        except Exception:
            # K2 output was unparseable — fall back to seed draft
            return load_seed_scene_draft()

    async def _hermes_refine_loop(
        self,
        draft: SceneSpecDraftEnvelope,
        max_iterations: int,
    ) -> HermesLoopResult:
        """Phase 2: OpenRouter/Hermes refines draft via tool calls."""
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

        messages: list[dict[str, Any]] = [
            {"role": "system", "content": HERMES_SYSTEM_PROMPT},
            {
                "role": "user",
                "content": (
                    "Please validate and compile this scene draft. "
                    "Use the draft below as the only source of truth, and prefer deterministic tools to repair it.\n\n"
                    f"{json.dumps(draft_json, indent=2)}"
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

        # Allow up to max_iterations * 3 inner steps so multi-tool turns don't eat the budget
        for iteration in range(max_iterations * 3):
            iteration_count = iteration + 1
            model_started = perf_counter()
            try:
                response = await hermes_client.generate(messages, tools=tool_specs)
            except Exception:
                termination_reason = "tool_error"
                break
            stage_latencies_ms[f"model_turn_{iteration_count}"] = _elapsed_ms(model_started)

            # Append assistant turn to conversation
            assistant_msg: dict[str, Any] = {
                "role": "assistant",
                "content": response.content,
            }
            if response.tool_calls:
                assistant_msg["tool_calls"] = [tc.model_dump() for tc in response.tool_calls]
            messages.append(assistant_msg)

            if not response.tool_calls:
                termination_reason = "model_stopped"
                break  # Model is done

            # Execute each tool call and append results
            for tc in response.tool_calls:
                tool_name = tc.function.name
                try:
                    arguments = json.loads(tc.function.arguments)
                except json.JSONDecodeError:
                    arguments = {}

                # Normalise tool_name to ToolName enum; default to VALIDATE_SCENE on unknown
                valid_tool_names = {t.value for t in ToolName}
                tool_enum = (
                    ToolName(tool_name) if tool_name in valid_tool_names else ToolName.VALIDATE_SCENE
                )
                normalized_arguments = dict(arguments)
                if tool_name in {"validate_scene", "compile_scene", "inspect_scene", "suggest_prop_placements"}:
                    normalized_arguments["draft"] = working_draft.model_dump(
                        mode="json",
                        by_alias=True,
                    )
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
                executed_calls.append(
                    ToolCall(tool_name=tool_enum, arguments=normalized_arguments)
                )

                tool_started = perf_counter()
                result = await self._bridge_execute(tool_name, normalized_arguments)
                stage_latencies_ms[f"tool_{iteration_count}_{tool_name}"] = _elapsed_ms(tool_started)
                if "error" in result:
                    tool_error_seen = True

                tool_results.append(
                    ToolResult(
                        tool_name=tool_enum,
                        ok=bool(result.get("ok", False)),
                        payload=result,
                    )
                )

                if tool_name == "auto_layout_scene" and result.get("ok"):
                    working_draft = _apply_auto_layout_result(working_draft, result)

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

            # Stop once we have a compiled manifest
            if compiled_manifest is not None:
                break
        else:
            termination_reason = "max_iterations"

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
        _extract_tags(normalized, ["forest", "castle", "cavern", "hallway", "outdoor"])
        + _extract_tags_whole_word(normalized, ["wizard", "academy", "magic"]),
    )
    mood_tags = _dedupe(
        _extract_tags(normalized, ["moonlit", "night", "fog", "tense", "calm", "bright"]),
    )
    object_motifs = _dedupe(
        _extract_tags(normalized, ["lantern", "lanterns", "ruins", "runes", "bridge", "path"]),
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
                return json.loads(text[start : i + 1])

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


def _elapsed_ms(started_at: float) -> float:
    return round((perf_counter() - started_at) * 1000, 2)


def _prefix_stage_latencies(prefix: str, latencies: dict[str, float]) -> dict[str, float]:
    return {f"{prefix}.{key}": value for key, value in latencies.items()}


def _has_layout_issue(issues: list[dict[str, Any]]) -> bool:
    layout_issue_codes = {"CONNECTOR_GAP", "MODULE_OVERLAP", "LAYOUT_DISCONNECTED"}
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
    draft_payload["layout"]["modules"] = layout_result.get("modules", draft_payload["layout"]["modules"])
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
    trace["iteration_count"] = planner_trace.iteration_count
    trace["termination_reason"] = planner_trace.termination_reason
    trace["stage_latencies_ms"] = planner_trace.stage_latencies_ms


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
