import asyncio
import json
import re
from copy import deepcopy
from pathlib import Path
from typing import Any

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
    PromptIntent,
    SceneSpecDraftEnvelope,
    ToolName,
    ToolResult,
    ValidationIssue,
)
from app.services.tools import build_default_tool_calls, openai_tool_specs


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

HERMES_SYSTEM_PROMPT = """You are a scene validation agent. You have a scene draft that needs to be validated and compiled.

Use the available tools in this order:
1. Call validate_scene with the draft
2. If validation fails, call list_modules or list_props to find correct assets, fix the draft, validate again
3. Once validation passes (ok: true, no errors), call compile_scene
4. Stop after compile_scene succeeds

Be methodical. Fix one issue at a time."""


class ProviderConfigurationError(RuntimeError):
    pass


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
        intent = infer_prompt_intent(request.prompt, request.world_family_hint)
        max_iters = self.resolve_iteration_limit(request.max_iterations)

        # Phase 1: K2 generates initial SceneSpecDraft (falls back to seed if not configured)
        draft = await self._k2_generate_draft(request, intent)

        # Phase 2: OpenRouter/Hermes refines via tool calls (skipped if not configured)
        tool_results, compiled_manifest = await self._hermes_refine_loop(draft, max_iters)

        # Phase 3: Visual critique (only if enabled and we got a compiled manifest)
        feedback_critique: str | None = None
        if self.feedback_client is not None and compiled_manifest is not None:
            try:
                critique_result = await self.feedback_client.get_critique(
                    manifest=compiled_manifest,
                    original_prompt=request.prompt,
                )
                if critique_result.get("ok") and critique_result.get("feedback"):
                    feedback = critique_result["feedback"]
                    feedback_critique = feedback.get("text", "")
                    issues = feedback.get("issues", [])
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
                            # Re-run the Hermes loop on the revised draft
                            revised_manifest, revised_tools = await self._hermes_refine_loop(
                                revised_envelope,
                                max_iters,
                            )
                            if revised_manifest is not None:
                                compiled_manifest = revised_manifest
                                tool_results.extend(revised_tools)
            except Exception:
                pass  # feedback loop is best-effort, never fail the main plan

        tool_calls = build_default_tool_calls(intent, draft)

        # Build notes, including configured model names for observability
        note_parts = [f"Hermes ran {len(tool_results)} tool calls."]
        k2_client = self.clients.get(PlannerProvider.K2_THINK)
        if k2_client is not None:
            note_parts.insert(0, f"Configured model: {k2_client.describe()['model']}.")
        hermes_client = self.clients.get(PlannerProvider.OPENROUTER)
        if hermes_client is not None:
            note_parts.insert(0 if k2_client is None else 1, f"Refiner model: {hermes_client.describe()['model']}.")

        director_turn = DirectorTurn(
            intent=intent,
            draft=draft,
            tool_calls=tool_calls,
            notes=" ".join(note_parts),
        )

        return PlannerResponse(
            provider=request.provider,
            director_turn=director_turn,
            tool_results=tool_results,
            validation_issues=[],
            feedback_critique=feedback_critique,
            compiled_manifest=compiled_manifest,
        )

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
    ) -> tuple[list[ToolResult], dict[str, Any] | None]:
        """Phase 2: OpenRouter/Hermes refines draft via tool calls."""
        hermes_client = self.clients.get(PlannerProvider.OPENROUTER)
        if hermes_client is None:
            # No OpenRouter configured — skip refinement
            return [], None

        tool_specs = openai_tool_specs()
        draft_json = draft.model_dump(mode="json", by_alias=True)

        messages: list[dict[str, Any]] = [
            {"role": "system", "content": HERMES_SYSTEM_PROMPT},
            {
                "role": "user",
                "content": (
                    f"Please validate and compile this scene draft:\n\n"
                    f"{json.dumps(draft_json, indent=2)}"
                ),
            },
        ]

        tool_results: list[ToolResult] = []
        compiled_manifest: dict[str, Any] | None = None

        # Allow up to max_iterations * 3 inner steps so multi-tool turns don't eat the budget
        for _ in range(max_iterations * 3):
            try:
                response = await hermes_client.generate(messages, tools=tool_specs)
            except Exception:
                break

            # Append assistant turn to conversation
            assistant_msg: dict[str, Any] = {
                "role": "assistant",
                "content": response.content,
            }
            if response.tool_calls:
                assistant_msg["tool_calls"] = [tc.model_dump() for tc in response.tool_calls]
            messages.append(assistant_msg)

            if not response.tool_calls:
                break  # Model is done

            # Execute each tool call and append results
            for tc in response.tool_calls:
                tool_name = tc.function.name
                try:
                    arguments = json.loads(tc.function.arguments)
                except json.JSONDecodeError:
                    arguments = {}

                try:
                    result = await self.bridge.execute(tool_name, arguments)
                except Exception as exc:
                    result = {"ok": False, "error": str(exc)}

                # Normalise tool_name to ToolName enum; default to VALIDATE_SCENE on unknown
                valid_tool_names = {t.value for t in ToolName}
                tool_enum = (
                    ToolName(tool_name) if tool_name in valid_tool_names else ToolName.VALIDATE_SCENE
                )
                tool_results.append(
                    ToolResult(
                        tool_name=tool_enum,
                        ok=bool(result.get("ok", False)),
                        payload=result,
                    )
                )

                # Capture compiled manifest if compile succeeded
                if tool_name == "compile_scene" and result.get("ok"):
                    compiled_manifest = result.get("manifest")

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

        return tool_results, compiled_manifest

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
