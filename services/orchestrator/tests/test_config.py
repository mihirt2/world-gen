from pathlib import Path

from pydantic_settings import SettingsConfigDict

from app.config import DEFAULT_ENV_FILES, Settings


def test_settings_load_defaults() -> None:
    settings = Settings(_env_file=None)

    assert settings.orchestrator_port == 8000
    assert settings.k2_think_model == "MBZUAI-IFM/K2-Think-v2"
    assert settings.planner_loop_timeout_seconds == 180
    assert settings.k2_configured is False


def test_settings_accept_k2_think_api_key_slot(monkeypatch) -> None:
    monkeypatch.setenv("K2_THINK_API_KEY_2", "test-k2-key")

    settings = Settings(_env_file=None)

    assert settings.k2_think_api_key == "test-k2-key"
    assert settings.k2_configured is True


def test_default_env_files_are_absolute() -> None:
    assert tuple(Path(path) for path in DEFAULT_ENV_FILES) == DEFAULT_ENV_FILES
    assert all(path.is_absolute() for path in DEFAULT_ENV_FILES)


def test_service_env_overrides_repo_env_independent_of_cwd(
    tmp_path,
    monkeypatch,
) -> None:
    for key in (
        "OPENROUTER_API_KEY",
        "OPENROUTER_BUILDER_MODEL",
        "OPENROUTER_HERMES_MODEL",
        "TOOL_BRIDGE_URL",
    ):
        monkeypatch.delenv(key, raising=False)

    repo_env = tmp_path / "repo.env"
    service_env = tmp_path / "service.env"
    repo_env.write_text(
        "\n".join(
            [
                "OPENROUTER_API_KEY=root-key",
                "OPENROUTER_BUILDER_MODEL=openrouter/auto",
                "TOOL_BRIDGE_URL=http://localhost:3000",
            ]
        ),
        encoding="utf-8",
    )
    service_env.write_text(
        "\n".join(
            [
                "OPENROUTER_API_KEY=service-key",
                "OPENROUTER_BUILDER_MODEL="
                "google/gemini-3.1-flash-lite-preview",
                "TOOL_BRIDGE_URL=http://localhost:3001",
            ]
        ),
        encoding="utf-8",
    )

    class FixtureSettings(Settings):
        model_config = SettingsConfigDict(
            env_file=(repo_env, service_env),
            env_file_encoding="utf-8",
            extra="ignore",
            populate_by_name=True,
        )

    elsewhere = tmp_path / "elsewhere"
    elsewhere.mkdir()
    monkeypatch.chdir(elsewhere)

    settings = FixtureSettings()

    assert settings.openrouter_api_key == "service-key"
    expected_builder_model = "google/gemini-3.1-flash-lite-preview"
    assert settings.openrouter_builder_model == expected_builder_model
    assert settings.tool_bridge_url == "http://localhost:3001"


def test_legacy_hermes_env_var_alias_still_supported(monkeypatch) -> None:
    monkeypatch.delenv("OPENROUTER_BUILDER_MODEL", raising=False)
    monkeypatch.setenv("OPENROUTER_HERMES_MODEL", "openrouter/legacy")

    settings = Settings(_env_file=None)

    assert settings.openrouter_builder_model == "openrouter/legacy"
