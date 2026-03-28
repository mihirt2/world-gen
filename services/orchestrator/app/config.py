from functools import lru_cache

from pydantic import AliasChoices, Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
        populate_by_name=True,
    )

    orchestrator_host: str = Field(default="0.0.0.0", validation_alias="ORCHESTRATOR_HOST")
    orchestrator_port: int = Field(default=8000, validation_alias="ORCHESTRATOR_PORT")
    planner_max_iterations: int = Field(default=3, validation_alias="PLANNER_MAX_ITERATIONS")
    planner_timeout_seconds: int = Field(default=30, validation_alias="PLANNER_TIMEOUT_SECONDS")

    k2_think_api_key: str | None = Field(
        default=None,
        validation_alias=AliasChoices("K2_THINK_API_KEY_2", "K2_THINK_API_KEY"),
    )
    k2_think_base_url: str = Field(
        default="https://api.k2think.ai/v1",
        validation_alias="K2_THINK_BASE_URL",
    )
    k2_think_model: str = Field(
        default="MBZUAI-IFM/K2-Think-v2",
        validation_alias="K2_THINK_MODEL",
    )

    openrouter_api_key: str | None = Field(default=None, validation_alias="OPENROUTER_API_KEY")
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
    openrouter_hermes_model: str = Field(
        default="openrouter/auto",
        validation_alias="OPENROUTER_HERMES_MODEL",
    )

    tool_bridge_url: str = Field(
        default="http://localhost:3000",
        validation_alias="TOOL_BRIDGE_URL",
    )

    scene_feedback_enabled: bool = Field(default=False, alias="SCENE_FEEDBACK_ENABLED")

    @property
    def k2_configured(self) -> bool:
        return bool(self.k2_think_api_key)

    @property
    def openrouter_configured(self) -> bool:
        return bool(self.openrouter_api_key)


@lru_cache
def get_settings() -> Settings:
    return Settings()
