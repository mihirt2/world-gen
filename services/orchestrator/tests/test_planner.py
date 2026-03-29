import json

import pytest
from unittest.mock import AsyncMock

from app.clients.base import ModelResponse
from app.config import Settings
from app.models.contracts import PlannerProvider, PlannerRequest, VisualRevisionRequest
from app.services.planner import PlannerService

# Minimal valid SceneSpecDraft JSON for use in FakeDirectorClient responses
_VALID_DRAFT_JSON = json.dumps({
    "scene_id": "test-forest-01",
    "dsl_version": "0.1",
    "world_family": "magical_forest",
    "layout": {
        "modules": [
            {"module_id": "forest_path_A", "instance_id": "m1",
             "transform": {"position": [0, 0, 0], "rotation": [0, 0, 0], "scale": [1, 1, 1]}}
        ],
        "connections": []
    },
    "atmosphere": {"skybox": "night_fog_soft", "lighting": "moonlit_blue", "fog_density": 0.2, "ambient_audio": "forest_wind_low"},
    "props": [],
    "ui": {"subtitle_mode": "bottom_center", "talk_prompt": True, "world_journal": True, "debug_panel": True},
    "constraints": {"max_props": 6, "max_budget_points": 30, "interaction_radius": 3.0},
    "visual_overrides": {"module_overrides": [], "prop_overrides": [], "light_overrides": []},
})


class FakeClient:
    """Minimal stub that satisfies BaseChatClient's describe() contract.

    The async plan() loop calls generate() only when a client is present for
    K2_THINK or OPENROUTER.  By injecting a FakeClient under K2_THINK but NOT
    under OPENROUTER the test exercises the "configured model" note path
    without triggering any HTTP calls.  generate() is provided as an AsyncMock
    so the K2 phase can succeed (returning empty content → falls back to seed).
    """

    def __init__(self, provider: PlannerProvider, model: str) -> None:
        self.provider = provider
        self.model = model

    def describe(self) -> dict[str, str]:
        return {
            "provider": self.provider.value,
            "model": self.model,
        }

    async def generate(self, messages, tools=None):
        # Return an empty response so _k2_generate_draft falls back to seed.
        return ModelResponse(
            provider=self.provider,
            model=self.model,
            content="",
        )


def test_planner_uses_loop_timeout_setting() -> None:
    settings = Settings(_env_file=None, planner_loop_timeout_seconds=45)
    planner = PlannerService(settings=settings, clients={})

    assert planner.resolve_loop_timeout_seconds() == 45


@pytest.mark.asyncio
async def test_planner_returns_seeded_response_for_stub_provider() -> None:
    settings = Settings(_env_file=None)
    planner = PlannerService(settings=settings, clients={})

    response = await planner.plan(
        PlannerRequest(
            prompt="Moonlit magical forest with lanterns.",
            provider=PlannerProvider.STUB,
        ),
    )

    assert response.provider is PlannerProvider.STUB
    assert response.director_turn.intent.environment_tags == ["forest"]
    assert response.director_turn.draft.scene_id == "moonlit-forest-v0"
    assert response.director_turn.tool_calls == []
    assert response.planner_trace is not None
    assert response.planner_trace.termination_reason == "model_stopped"


@pytest.mark.asyncio
async def test_planner_uses_configured_provider_slot() -> None:
    """When only K2 is configured (no OpenRouter), the pipeline still completes.

    K2 FakeClient returns empty content → parse fails → falls back to seed draft.
    Response should be valid with the seed scene id and no crash.
    """
    settings = Settings(_env_file=None)
    planner = PlannerService(
        settings=settings,
        clients={
            PlannerProvider.K2_THINK: FakeClient(
                provider=PlannerProvider.K2_THINK,
                model="MBZUAI-IFM/K2-Think-v2",
            ),
        },
    )
    bridge_mock = AsyncMock()
    bridge_mock.execute = AsyncMock(return_value={"ok": True, "modules": [], "props": []})
    planner.bridge = bridge_mock

    response = await planner.plan(
        PlannerRequest(
            prompt="Moonlit magical forest with lanterns.",
            provider=PlannerProvider.K2_THINK,
        ),
    )

    assert response.provider is PlannerProvider.K2_THINK
    # Pipeline should complete even when K2 returns unusable content
    assert response.director_turn is not None
    assert response.planner_trace is not None


class FakeDirectorClient(FakeClient):
    """FakeClient variant that returns a valid SceneSpecDraft JSON response."""

    async def generate(self, messages, tools=None):
        return ModelResponse(
            provider=self.provider,
            model=self.model,
            content=_VALID_DRAFT_JSON,
        )


class FakeVisualDirectorClient(FakeClient):
    async def generate(self, messages, tools=None):
        return ModelResponse(
            provider=self.provider,
            model=self.model,
            content=json.dumps({
                "module_overrides": [],
                "prop_overrides": [
                    {
                        "node_id": "prop:m1.anchor_lantern_02",
                        "style": {
                            "emissive_color": "#ffd86b",
                            "emissive_intensity": 1.4,
                        },
                    },
                ],
                "light_overrides": [],
                "atmosphere_override": {
                    "fog_density": 0.35,
                },
            }),
        )


@pytest.mark.asyncio
async def test_openrouter_used_as_primary_director() -> None:
    """OpenRouter director model is used first when configured, before K2."""
    settings = Settings(_env_file=None, openrouter_director_model="google/gemini-2.5-pro")
    director_client = FakeDirectorClient(
        provider=PlannerProvider.OPENROUTER,
        model="google/gemini-2.5-pro",
    )
    planner = PlannerService(
        settings=settings,
        clients={PlannerProvider.OPENROUTER: director_client},
    )
    bridge_mock = AsyncMock()
    bridge_mock.execute = AsyncMock(return_value={"ok": True, "modules": [], "props": []})
    planner.bridge = bridge_mock

    response = await planner.plan(
        PlannerRequest(
            prompt="Moonlit magical forest with lanterns.",
            provider=PlannerProvider.OPENROUTER,
        ),
    )

    assert response.director_turn.draft.scene_id == "test-forest-01"
    assert response.planner_trace.director_model == "google/gemini-2.5-pro"


@pytest.mark.asyncio
async def test_visual_revision_flow_applies_overrides_and_compiles() -> None:
    settings = Settings(_env_file=None, openrouter_director_model="google/gemini-2.5-pro")
    planner = PlannerService(
        settings=settings,
        clients={
            PlannerProvider.OPENROUTER: FakeVisualDirectorClient(
                provider=PlannerProvider.OPENROUTER,
                model="google/gemini-2.5-pro",
            ),
        },
    )

    visual_controls_response = {"ok": True, "controls": []}
    bridge_mock = AsyncMock()
    bridge_mock.execute = AsyncMock(side_effect=[
        # 3 get_visual_controls calls (atmosphere, light, module:forest_path_A)
        visual_controls_response,
        visual_controls_response,
        visual_controls_response,
        # validate_scene
        {"ok": True, "issues": [], "budget": {"module_points": 5, "prop_points": 1, "total_points": 6, "max_budget_points": 30}},
        # compile_scene
        {
            "ok": True,
            "issues": [],
            "manifest": {
                "scene_id": "test-forest-01",
                "render_plan": {"nodes": []},
                "trace": {},
            },
        },
    ])
    planner.bridge = bridge_mock

    response = await planner.revise_visuals(
        VisualRevisionRequest.model_validate({
            "prompt": "Moonlit magical forest with lanterns.",
            "draft": json.loads(_VALID_DRAFT_JSON),
            "manifest": {
                "scene_id": "test-forest-01",
                "render_plan": {"nodes": []},
            },
            "seer_report": {
                "summary": "Boost the lantern glow and deepen the fog.",
                "overall_score": 0.72,
                "should_revise": True,
                "confidence": 0.8,
                "blocking_visual_issues": [],
                "recommended_revisions": ["Boost the lantern glow and deepen the fog."],
                "view_findings": [],
                "visual_override_patch": {
                    "module_overrides": [],
                    "prop_overrides": [],
                    "light_overrides": [],
                },
            },
            "iterate_with_builder": True,
        }),
    )

    assert response.planner_trace is not None
    assert response.planner_trace.visual_revision_applied is True
    assert response.planner_trace.termination_reason == "compiled"
    assert "visual_builder_total" in response.planner_trace.stage_latencies_ms
    assert response.director_turn.draft.visual_overrides.prop_overrides[0].node_id == "prop:m1.anchor_lantern_02"
    assert response.compiled_manifest is not None
