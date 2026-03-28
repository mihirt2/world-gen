from fastapi.testclient import TestClient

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
