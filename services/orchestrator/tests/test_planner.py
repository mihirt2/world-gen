import pytest
from unittest.mock import AsyncMock

from app.clients.base import ModelResponse
from app.config import Settings
from app.models.contracts import PlannerProvider, PlannerRequest
from app.services.planner import PlannerService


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


def test_planner_caps_iterations() -> None:
    settings = Settings(_env_file=None, planner_max_iterations=2)
    planner = PlannerService(settings=settings, clients={})

    assert planner.resolve_iteration_limit(4) == 2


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
    assert "MBZUAI-IFM/K2-Think-v2" in (response.director_turn.notes or "")
