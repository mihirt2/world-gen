from app.config import Settings


def test_settings_load_defaults() -> None:
    settings = Settings(_env_file=None)

    assert settings.orchestrator_port == 8000
    assert settings.k2_think_model == "MBZUAI-IFM/K2-Think-v2"
    assert settings.k2_configured is False


def test_settings_accept_k2_think_api_key_slot(monkeypatch) -> None:
    monkeypatch.setenv("K2_THINK_API_KEY_2", "test-k2-key")

    settings = Settings(_env_file=None)

    assert settings.k2_think_api_key == "test-k2-key"
    assert settings.k2_configured is True
