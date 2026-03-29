from functools import lru_cache
from pathlib import Path

from pydantic import AliasChoices, Field
from pydantic_settings import BaseSettings, SettingsConfigDict


SERVICE_ROOT = Path(__file__).resolve().parents[1]
REPO_ROOT = SERVICE_ROOT.parents[1]
DEFAULT_ENV_FILES = (
    REPO_ROOT / ".env",
    REPO_ROOT / ".env.local",
    SERVICE_ROOT / ".env",
    SERVICE_ROOT / ".env.local",
)


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=DEFAULT_ENV_FILES,
        env_file_encoding="utf-8",
        extra="ignore",
        populate_by_name=True,
    )

    orchestrator_host: str = Field(
        default="0.0.0.0", validation_alias="ORCHESTRATOR_HOST")
    orchestrator_port: int = Field(
        default=8000, validation_alias="ORCHESTRATOR_PORT")
    planner_timeout_seconds: int = Field(
        default=30, validation_alias="PLANNER_TIMEOUT_SECONDS")
    planner_loop_timeout_seconds: int = Field(
        default=180,
        validation_alias="PLANNER_LOOP_TIMEOUT_SECONDS",
    )

    k2_think_api_key: str | None = Field(
        default=None,
        validation_alias=AliasChoices(
            "K2_THINK_API_KEY_2", "K2_THINK_API_KEY"),
    )
    k2_think_base_url: str = Field(
        default="https://api.k2think.ai/v1",
        validation_alias="K2_THINK_BASE_URL",
    )
    k2_think_model: str = Field(
        default="MBZUAI-IFM/K2-Think-v2",
        validation_alias="K2_THINK_MODEL",
    )

    openrouter_api_key: str | None = Field(
        default=None, validation_alias="OPENROUTER_API_KEY")
    openrouter_base_url: str = Field(
        default="https://openrouter.ai/api/v1",
        validation_alias="OPENROUTER_BASE_URL",
    )
    openrouter_director_model: str = Field(
        default="openrouter/auto",
        validation_alias="OPENROUTER_DIRECTOR_MODEL",
    )
    openrouter_critic_model: str = Field(
        default="openrouter/auto",
        validation_alias="OPENROUTER_CRITIC_MODEL",
    )
    openrouter_builder_model: str = Field(
        default="google/gemini-3.1-flash-lite-preview",
        validation_alias=AliasChoices(
            "OPENROUTER_BUILDER_MODEL",
            "OPENROUTER_HERMES_MODEL",
        ),
    )

    tool_bridge_url: str = Field(
        default="http://localhost:3000",
        validation_alias="TOOL_BRIDGE_URL",
    )

    @property
    def k2_configured(self) -> bool:
        return bool(self.k2_think_api_key)

    @property
    def openrouter_configured(self) -> bool:
        return bool(self.openrouter_api_key)


@lru_cache
def get_settings() -> Settings:
    return Settings()
