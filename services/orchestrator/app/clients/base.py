from abc import ABC, abstractmethod
from typing import Any

from pydantic import BaseModel, Field

from app.models.contracts import ModelMessage, PlannerProvider, ToolCall, ToolCallItem


class ModelResponse(BaseModel):
    provider: PlannerProvider
    model: str
    content: str = ""
    tool_calls: list[ToolCallItem] = Field(default_factory=list)
    raw: dict[str, Any] = Field(default_factory=dict)
    thinking: str | None = None  # K2 <think>...</think> reasoning block, if present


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
        messages: list[dict[str, Any]],
        tools: list[dict[str, Any]] | None = None,
    ) -> ModelResponse:
        raise NotImplementedError
