from fastapi.testclient import TestClient
from unittest.mock import AsyncMock, MagicMock

from app.api.routes import get_planner_service
from app.config import Settings
from app.main import app
from app.services.planner import PlannerService


def build_test_client() -> TestClient:
    planner = PlannerService(settings=Settings(_env_file=None), clients={})
    app.dependency_overrides.clear()
    app.dependency_overrides[get_planner_service] = lambda: planner

    return TestClient(app)


def test_health_route_returns_200() -> None:
    client = build_test_client()

    response = client.get("/health")

    assert response.status_code == 200
    assert response.json()["status"] == "ok"


def test_plan_route_returns_seeded_response() -> None:
    client = build_test_client()

    response = client.post(
        "/plan",
        json={
            "prompt": "Moonlit magical forest with lanterns.",
            "provider": "stub",
        },
    )

    assert response.status_code == 200
    body = response.json()
    assert body["provider"] == "stub"
    assert body["director_turn"]["draft"]["scene_id"] == "moonlit-forest-v0"


def test_visual_revise_route_accepts_requests() -> None:
    planner = MagicMock()
    planner.revise_visuals = AsyncMock(return_value={
        "provider": "openrouter",
        "director_turn": {
            "intent": {
                "prompt": "Moonlit magical forest with lanterns.",
                "environment_tags": ["forest"],
                "mood_tags": ["moonlit"],
                "object_motifs": ["lantern"],
                "complexity": "medium",
            },
            "draft": {
                "scene_id": "test-forest-01",
                "dsl_version": "0.1",
                "world_family": "magical_forest",
                "layout": {"modules": [], "connections": []},
                "atmosphere": {
                    "skybox": "night_fog_soft",
                    "lighting": "moonlit_blue",
                    "fog_density": 0.2,
                    "ambient_audio": "forest_wind_low",
                },
                "props": [],
                "ui": {
                    "subtitle_mode": "bottom_center",
                    "talk_prompt": True,
                    "world_journal": True,
                    "debug_panel": True,
                },
                "constraints": {
                    "max_props": 6,
                    "max_budget_points": 30,
                    "interaction_radius": 3.0,
                },
                "visual_overrides": {
                    "module_overrides": [],
                    "prop_overrides": [],
                    "light_overrides": [],
                },
            },
            "tool_calls": [],
        },
        "tool_results": [],
        "validation_issues": [],
        "compiled_manifest": {"scene_id": "test-forest-01"},
    })
    app.dependency_overrides.clear()
    app.dependency_overrides[get_planner_service] = lambda: planner
    client = TestClient(app)

    response = client.post(
        "/visual-revise",
        json={
            "prompt": "Moonlit magical forest with lanterns.",
            "draft": {
                "scene_id": "test-forest-01",
                "dsl_version": "0.1",
                "world_family": "magical_forest",
                "layout": {"modules": [], "connections": []},
                "atmosphere": {
                    "skybox": "night_fog_soft",
                    "lighting": "moonlit_blue",
                    "fog_density": 0.2,
                    "ambient_audio": "forest_wind_low",
                },
                "props": [],
                "ui": {
                    "subtitle_mode": "bottom_center",
                    "talk_prompt": True,
                    "world_journal": True,
                    "debug_panel": True,
                },
                "constraints": {
                    "max_props": 6,
                    "max_budget_points": 30,
                    "interaction_radius": 3.0,
                },
                "visual_overrides": {
                    "module_overrides": [],
                    "prop_overrides": [],
                    "light_overrides": [],
                },
            },
            "manifest": {"scene_id": "test-forest-01"},
            "seer_report": {
                "summary": "Boost the lantern glow.",
                "overall_score": 0.72,
                "should_revise": True,
                "confidence": 0.8,
                "blocking_visual_issues": [],
                "recommended_revisions": ["Boost the lantern glow."],
                "view_findings": [],
                "visual_override_patch": {
                    "module_overrides": [],
                    "prop_overrides": [],
                    "light_overrides": [],
                },
            },
        },
    )

    assert response.status_code == 200
    assert response.json()["provider"] == "openrouter"
