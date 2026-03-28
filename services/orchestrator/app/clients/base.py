from abc import ABC, abstractmethod
from typing import Any

from pydantic import BaseModel, Field

from app.models.contracts import ModelMessage, PlannerProvider, ToolCall


class ModelResponse(BaseModel):
    provider: PlannerProvider
    model: str
    content: str = ""
    raw: dict[str, Any] = Field(default_factory=dict)


class BaseChatClient(ABC):
    provider: PlannerProvider
    model: str

    def describe(self) -> dict[str, str]:
        return {
            "provider": self.provider.value,
            "model": self.model,
        }

    @abstractmethod
    async def generate(
        self,
        messages: list[ModelMessage],
        tools: list[ToolCall] | None = None,
    ) -> ModelResponse:
        raise NotImplementedError
