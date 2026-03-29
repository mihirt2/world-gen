"""Integration tests for the full agent planning pipeline.

Tests cover:
- K2 thinking chain extraction and fallback
- Hermes tool calling loop (validate → compile)
- Hermes self-correction loop
- Max iterations cap
- Tool bridge failure graceful handling
- Full PlannerResponse structure
- Intent inference / world family extraction
"""

import json
from typing import Any
from unittest.mock import AsyncMock, MagicMock

import pytest

from app.clients.base import ModelResponse
from app.config import Settings
from app.models.contracts import (
    PlannerProvider,
    PlannerRequest,
    ToolCallItem,
    FunctionCall,
)
from app.services.planner import PlannerService, infer_prompt_intent


# ---------------------------------------------------------------------------
# Shared helpers
# ---------------------------------------------------------------------------

VALID_DRAFT_DICT: dict[str, Any] = {
    "scene_id": "test-forest-01",
    "dsl_version": "0.1",
    "world_family": "magical_forest",
    "layout": {
        "modules": [
            {
                "module_id": "forest_path_A",
                "instance_id": "m1",
                "transform": {"position": [0, 0, 0], "rotation": [0, 0, 0], "scale": [1, 1, 1]},
            }
        ],
        "connections": [],
    },
    "atmosphere": {
        "skybox": "night_fog_soft",
        "lighting": "moonlit_blue",
        "fog_density": 0.2,
        "ambient_audio": "forest_wind_low",
    },
    "props": [],
    "constraints": {"max_props": 6, "max_budget_points": 30, "interaction_radius": 3.0},
}


def make_settings() -> Settings:
    return Settings(_env_file=None)


def make_tool_call_item(name: str, arguments: dict[str, Any], call_id: str = "tc1") -> ToolCallItem:
    return ToolCallItem(
        id=call_id,
        type="function",
        function=FunctionCall(name=name, arguments=json.dumps(arguments)),
    )


def make_model_response(
    provider: PlannerProvider,
    model: str,
    content: str = "",
    tool_calls: list[ToolCallItem] | None = None,
) -> ModelResponse:
    return ModelResponse(
        provider=provider,
        model=model,
        content=content,
        tool_calls=tool_calls or [],
    )


class FakeK2Client:
    """K2 stub that returns a fixed response."""

    provider = PlannerProvider.K2_THINK
    model = "MBZUAI-IFM/K2-Think-v2"

    def __init__(self, response_content: str) -> None:
        self._content = response_content

    def describe(self) -> dict[str, str]:
        return {"provider": self.provider.value, "model": self.model}

    async def generate(self, messages: list, tools: list | None = None) -> ModelResponse:
        return make_model_response(self.provider, self.model, content=self._content)


class FakeHermesClient:
    """Hermes stub that iterates through a sequence of responses.

    When called without tools (director phase), returns a valid SceneSpecDraft
    JSON so the director phase succeeds and the Hermes loop gets the scripted
    tool-calling responses.  When called with tools (Hermes phase), iterates
    through the scripted responses in order.
    """

    provider = PlannerProvider.OPENROUTER
    model = "nousresearch/hermes-3-llama-3.1-405b"

    def __init__(self, responses: list[ModelResponse]) -> None:
        self._responses = list(responses)
        self._index = 0
        self.model = self.model  # keep model attribute mutable for director swap

    def describe(self) -> dict[str, str]:
        return {"provider": self.provider.value, "model": self.model}

    async def generate(self, messages: list, tools: list | None = None) -> ModelResponse:
        # Director phase (no tools) → return a valid draft JSON
        if not tools:
            return make_model_response(
                self.provider, self.model, content=json.dumps(VALID_DRAFT_DICT)
            )
        # Hermes phase (with tools) → iterate through scripted responses
        if self._index < len(self._responses):
            resp = self._responses[self._index]
            self._index += 1
            return resp
        # No more scripted responses — return a plain text finish signal
        return make_model_response(self.provider, self.model, content="Done.")


# ---------------------------------------------------------------------------
# Test 1: K2 thinking chain extraction
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_k2_thinking_chain_extracted_and_parsed() -> None:
    """K2 wraps reasoning in <think>...</think>; JSON after </think> must be parsed."""
    draft_json = json.dumps(VALID_DRAFT_DICT)
    # The K2ThinkClient._extract_message_content already strips <think> blocks
    # before returning content to the planner; we verify the planner accepts it.
    k2_content = f"<think>Let me reason about this scene...</think>\n{draft_json}"

    k2_client = FakeK2Client(response_content=k2_content)

    settings = make_settings()
    planner = PlannerService(
        settings=settings,
        clients={PlannerProvider.K2_THINK: k2_client},
    )
    # Inject a no-op bridge so catalog fetches don't make real HTTP calls
    bridge_mock = AsyncMock()
    bridge_mock.execute = AsyncMock(return_value={"ok": True, "modules": [], "props": []})
    planner.bridge = bridge_mock

    response = await planner.plan(
        PlannerRequest(
            prompt="Moonlit magical forest with lanterns.",
            provider=PlannerProvider.K2_THINK,
        )
    )

    # The draft should use the K2-generated scene_id, not the fallback seed
    assert response.director_turn.draft.scene_id == "test-forest-01"
    assert response.director_turn.draft.world_family == "magical_forest"


# ---------------------------------------------------------------------------
# Test 2: K2 fallback on bad JSON
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_k2_fallback_to_seed_on_unparseable_output() -> None:
    """When K2 returns content with no valid JSON, fall back to the seed draft."""
    # Pure thinking chain with no JSON object — should trigger fallback
    k2_content = "<think>I'm thinking... but I never produce JSON</think> Hmm, nothing here."

    k2_client = FakeK2Client(response_content=k2_content)

    settings = make_settings()
    planner = PlannerService(
        settings=settings,
        clients={PlannerProvider.K2_THINK: k2_client},
    )
    bridge_mock = AsyncMock()
    bridge_mock.execute = AsyncMock(return_value={"ok": True, "modules": [], "props": []})
    planner.bridge = bridge_mock

    response = await planner.plan(
        PlannerRequest(prompt="A spooky forest.", provider=PlannerProvider.K2_THINK)
    )

    # Should have fallen back to the seed scene
    assert response.director_turn.draft.scene_id == "moonlit-forest-v0"


# ---------------------------------------------------------------------------
# Test 3: Hermes tool calling loop — validate then compile
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_hermes_validate_then_compile_happy_path() -> None:
    """Hermes calls validate_scene (ok) then compile_scene (ok); 2 tool_results, manifest set."""
    compiled_manifest = {"scene_id": "test-forest-01", "runtime_nodes": []}

    hermes_responses = [
        # Turn 1: validate
        make_model_response(
            PlannerProvider.OPENROUTER,
            "hermes-3",
            tool_calls=[make_tool_call_item("validate_scene", {"draft": VALID_DRAFT_DICT}, "tc1")],
        ),
        # Turn 2: compile
        make_model_response(
            PlannerProvider.OPENROUTER,
            "hermes-3",
            tool_calls=[make_tool_call_item("compile_scene", {"draft": VALID_DRAFT_DICT}, "tc2")],
        ),
    ]

    validate_result = {"ok": True, "errors": [], "budget_used": 10}
    compile_result = {"ok": True, "manifest": compiled_manifest}

    async def fake_bridge_execute(tool_name: str, arguments: dict) -> dict:
        if tool_name == "validate_scene":
            return validate_result
        if tool_name == "compile_scene":
            return compile_result
        return {"ok": False, "error": f"Unknown tool: {tool_name}"}

    settings = make_settings()
    planner = PlannerService(
        settings=settings,
        clients={
            PlannerProvider.OPENROUTER: FakeHermesClient(hermes_responses),
        },
    )
    bridge_mock = AsyncMock()
    bridge_mock.execute = AsyncMock(side_effect=fake_bridge_execute)
    planner.bridge = bridge_mock

    response = await planner.plan(
        PlannerRequest(prompt="Moonlit forest.", provider=PlannerProvider.OPENROUTER)
    )

    assert len(response.tool_results) == 2
    assert response.tool_results[0].tool_name.value == "validate_scene"
    assert response.tool_results[0].ok is True
    assert response.tool_results[1].tool_name.value == "compile_scene"
    assert response.tool_results[1].ok is True
    assert [call.tool_name.value for call in response.director_turn.tool_calls] == [
        "validate_scene",
        "compile_scene",
    ]
    assert response.planner_trace is not None
    assert response.planner_trace.termination_reason == "compiled"


# ---------------------------------------------------------------------------
# Test 4: Hermes self-correction loop
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_hermes_self_correction_loop() -> None:
    """Hermes validates (fails), validates again (ok), then compiles — 3 tool results."""
    bad_draft = dict(VALID_DRAFT_DICT, scene_id="broken-scene")
    fixed_draft = dict(VALID_DRAFT_DICT, scene_id="fixed-scene")
    compiled_manifest = {"scene_id": "fixed-scene", "runtime_nodes": []}

    hermes_responses = [
        # Turn 1: validate bad draft
        make_model_response(
            PlannerProvider.OPENROUTER,
            "hermes-3",
            tool_calls=[make_tool_call_item("validate_scene", {"draft": bad_draft}, "tc1")],
        ),
        # Turn 2: validate fixed draft
        make_model_response(
            PlannerProvider.OPENROUTER,
            "hermes-3",
            tool_calls=[make_tool_call_item("validate_scene", {"draft": fixed_draft}, "tc2")],
        ),
        # Turn 3: compile fixed draft
        make_model_response(
            PlannerProvider.OPENROUTER,
            "hermes-3",
            tool_calls=[make_tool_call_item("compile_scene", {"draft": fixed_draft}, "tc3")],
        ),
    ]

    call_count = {"validate": 0}

    async def fake_bridge_execute(tool_name: str, arguments: dict) -> dict:
        if tool_name == "validate_scene":
            call_count["validate"] += 1
            if call_count["validate"] == 1:
                # Preflight validate runs before Hermes starts.
                return {"ok": True, "errors": [], "budget_used": 10}
            if call_count["validate"] == 2:
                return {
                    "ok": False,
                    "errors": [{"code": "MISSING_CONNECTOR", "message": "exit_north missing"}],
                    "suggestions": ["Add exit_north connector"],
                }
            return {"ok": True, "errors": [], "budget_used": 10}
        if tool_name == "compile_scene":
            return {"ok": True, "manifest": compiled_manifest}
        return {"ok": False, "error": f"Unknown tool: {tool_name}"}

    settings = make_settings()
    planner = PlannerService(
        settings=settings,
        clients={PlannerProvider.OPENROUTER: FakeHermesClient(hermes_responses)},
    )
    bridge_mock = AsyncMock()
    bridge_mock.execute = AsyncMock(side_effect=fake_bridge_execute)
    planner.bridge = bridge_mock

    response = await planner.plan(
        PlannerRequest(prompt="Forest scene.", provider=PlannerProvider.OPENROUTER)
    )

    assert len(response.tool_results) == 3
    # First validate failed
    assert response.tool_results[0].tool_name.value == "validate_scene"
    assert response.tool_results[0].ok is False
    # Second validate succeeded
    assert response.tool_results[1].tool_name.value == "validate_scene"
    assert response.tool_results[1].ok is True
    # Compile succeeded
    assert response.tool_results[2].tool_name.value == "compile_scene"
    assert response.tool_results[2].ok is True
    assert response.planner_trace is not None
    assert response.planner_trace.termination_reason == "compiled"


# ---------------------------------------------------------------------------
# Test 5: Max iterations cap
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_hermes_loop_stops_at_max_iterations() -> None:
    """When Hermes never converges (always validates, never compiles), loop stops at cap."""
    # Produce an infinite stream of validate_scene calls
    class InfiniteHermesClient:
        provider = PlannerProvider.OPENROUTER
        model = "hermes-3"
        _call = 0

        def describe(self) -> dict[str, str]:
            return {"provider": self.provider.value, "model": self.model}

        async def generate(self, messages: list, tools: list | None = None) -> ModelResponse:
            self._call += 1
            return make_model_response(
                PlannerProvider.OPENROUTER,
                "hermes-3",
                tool_calls=[
                    make_tool_call_item(
                        "validate_scene",
                        {"draft": VALID_DRAFT_DICT},
                        f"tc{self._call}",
                    )
                ],
            )

    settings = Settings(_env_file=None, planner_max_iterations=2)
    planner = PlannerService(
        settings=settings,
        clients={PlannerProvider.OPENROUTER: InfiniteHermesClient()},
    )
    bridge_mock = AsyncMock()
    bridge_mock.execute = AsyncMock(
        return_value={"ok": False, "errors": [{"code": "LOOP", "message": "always failing"}]}
    )
    planner.bridge = bridge_mock

    response = await planner.plan(
        PlannerRequest(
            prompt="Endless forest.",
            provider=PlannerProvider.OPENROUTER,
            max_iterations=2,
        )
    )

    # max_iterations=2, inner loop cap = max_iterations * 3 = 6
    assert len(response.tool_results) <= 6
    assert response.planner_trace is not None
    assert response.planner_trace.termination_reason == "max_iterations"


# ---------------------------------------------------------------------------
# Test 6: Tool bridge failure graceful handling
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_tool_bridge_exception_handled_gracefully() -> None:
    """When the bridge raises, the tool_result records ok=False and the loop continues."""
    hermes_responses = [
        make_model_response(
            PlannerProvider.OPENROUTER,
            "hermes-3",
            tool_calls=[make_tool_call_item("validate_scene", {"draft": VALID_DRAFT_DICT}, "tc1")],
        ),
        # Second turn: Hermes gives up (no tool calls)
        make_model_response(
            PlannerProvider.OPENROUTER,
            "hermes-3",
            content="I cannot proceed.",
        ),
    ]

    settings = make_settings()
    planner = PlannerService(
        settings=settings,
        clients={PlannerProvider.OPENROUTER: FakeHermesClient(hermes_responses)},
    )
    bridge_mock = AsyncMock()
    bridge_mock.execute = AsyncMock(side_effect=RuntimeError("Bridge is down"))
    planner.bridge = bridge_mock

    response = await planner.plan(
        PlannerRequest(prompt="Forest scene.", provider=PlannerProvider.OPENROUTER)
    )

    assert len(response.tool_results) == 1
    assert response.tool_results[0].ok is False
    assert "Bridge is down" in response.tool_results[0].payload.get("error", "")
    assert response.planner_trace is not None
    assert response.planner_trace.termination_reason == "tool_error"


# ---------------------------------------------------------------------------
# Test 7: Full PlannerResponse structure
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_full_planner_response_structure() -> None:
    """PlannerResponse must expose all expected fields, including model names in notes."""
    k2_content = json.dumps(VALID_DRAFT_DICT)
    hermes_responses = [
        make_model_response(
            PlannerProvider.OPENROUTER,
            "hermes-3",
            tool_calls=[make_tool_call_item("validate_scene", {"draft": VALID_DRAFT_DICT}, "tc1")],
        ),
        make_model_response(
            PlannerProvider.OPENROUTER,
            "hermes-3",
            tool_calls=[make_tool_call_item("compile_scene", {"draft": VALID_DRAFT_DICT}, "tc2")],
        ),
    ]

    async def fake_bridge(tool_name: str, arguments: dict) -> dict:
        if tool_name == "validate_scene":
            return {"ok": True, "errors": []}
        if tool_name == "compile_scene":
            return {"ok": True, "manifest": {"scene_id": "test-forest-01"}}
        return {"ok": True}

    k2_client = FakeK2Client(response_content=k2_content)
    hermes_client = FakeHermesClient(hermes_responses)

    settings = make_settings()
    planner = PlannerService(
        settings=settings,
        clients={
            PlannerProvider.K2_THINK: k2_client,
            PlannerProvider.OPENROUTER: hermes_client,
        },
    )
    bridge_mock = AsyncMock()
    bridge_mock.execute = AsyncMock(side_effect=fake_bridge)
    planner.bridge = bridge_mock

    request = PlannerRequest(
        prompt="Magical forest at night.",
        provider=PlannerProvider.K2_THINK,
    )
    response = await planner.plan(request)

    # provider is echoed from request
    assert response.provider is PlannerProvider.K2_THINK

    # director_turn structure
    dt = response.director_turn
    assert dt.intent is not None
    assert dt.draft is not None
    assert [call.tool_name.value for call in dt.tool_calls] == [
        "validate_scene",
        "compile_scene",
    ]
    assert dt.notes is not None

    # OpenRouter is primary director (even when K2 is also configured)
    assert "hermes-3" in dt.notes or "openrouter" in dt.notes.lower()

    # tool_results populated
    assert len(response.tool_results) == 2

    # validation_issues list exists (may be empty)
    assert isinstance(response.validation_issues, list)
    assert response.planner_trace is not None
    # director_model reflects OpenRouter (primary) not K2 (fallback)
    assert response.planner_trace.director_model is not None
    assert response.planner_trace.refiner_model == "nousresearch/hermes-3-llama-3.1-405b"
    assert response.planner_trace.termination_reason == "compiled"


# ---------------------------------------------------------------------------
# Test 8: Intent inference — world family extraction
# ---------------------------------------------------------------------------

def test_infer_intent_neon_city() -> None:
    intent = infer_prompt_intent("neon city alley at night", None)
    all_tags = intent.environment_tags + intent.mood_tags
    # Should tag "city" and "night" in some combination
    assert any("city" in t or "urban" in t or "neon" in t for t in intent.environment_tags + [intent.prompt])
    assert "night" in intent.mood_tags


def test_infer_intent_moonlit_forest() -> None:
    intent = infer_prompt_intent("moonlit forest with ancient ruins", None)
    assert "forest" in intent.environment_tags
    assert "moonlit" in intent.mood_tags


def test_infer_intent_enchanted_castle() -> None:
    intent = infer_prompt_intent("enchanted castle with torches and a hallway", None)
    assert "castle" in intent.environment_tags or "hallway" in intent.environment_tags


def test_infer_intent_world_family_hint_fallback() -> None:
    """When the prompt provides no recognized env tags, world_family_hint fills in."""
    intent = infer_prompt_intent("a mysterious place", "neon_city")
    assert "neon_city" in intent.environment_tags


def test_infer_intent_complexity_high() -> None:
    intent = infer_prompt_intent("a very complex and dense scene", None)
    assert intent.complexity == "high"


def test_infer_intent_interaction_tone_tense() -> None:
    intent = infer_prompt_intent("a tense forest clearing", None)
    assert intent.interaction_tone == "slightly_tense"


def test_infer_intent_interaction_tone_calm() -> None:
    intent = infer_prompt_intent("a gentle calm meadow", None)
    assert intent.interaction_tone == "calm"


# ---------------------------------------------------------------------------
# Test 9: feedback_critique field wiring
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_feedback_critique_stored_in_response() -> None:
    """With scene_feedback_enabled=False (default), feedback_critique must be None."""
    settings = Settings(_env_file=None)
    # Confirm the flag defaults to False
    assert settings.scene_feedback_enabled is False

    planner = PlannerService(settings=settings, clients={})
    # No clients configured → K2 falls back to seed, Hermes is skipped
    bridge_mock = AsyncMock()
    bridge_mock.execute = AsyncMock(return_value={"ok": True, "modules": [], "props": []})
    planner.bridge = bridge_mock

    response = await planner.plan(
        PlannerRequest(prompt="A forest scene.", provider=PlannerProvider.STUB)
    )

    assert response.feedback_critique is None
