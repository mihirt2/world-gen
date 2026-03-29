from typing import Any

import httpx

from app.clients.base import BaseChatClient, ModelResponse
from app.config import Settings
from app.models.contracts import PlannerProvider, ToolCallItem


class OpenRouterClient(BaseChatClient):
    provider = PlannerProvider.OPENROUTER

    def __init__(self, settings: Settings) -> None:
        if not settings.openrouter_api_key:
            raise ValueError(
                "OpenRouter provider selected but no OpenRouter API key is configured.")

        self.api_key = settings.openrouter_api_key
        self.base_url = settings.openrouter_base_url.rstrip("/")
        self.model = settings.openrouter_builder_model
        self.timeout_seconds = settings.planner_timeout_seconds

    def build_headers(self) -> dict[str, str]:
        return {
            "authorization": f"Bearer {self.api_key}",
            "content-type": "application/json",
        }

    def build_payload(
        self,
        messages: list[dict[str, Any]],
        tools: list[dict[str, Any]] | None = None,
    ) -> dict[str, Any]:
        payload: dict[str, Any] = {
            "model": self.model,
            "messages": messages,
        }

        if tools:
            payload["tools"] = tools
            payload["tool_choice"] = "auto"

        return payload

    async def generate(
        self,
        messages: list[dict[str, Any]],
        tools: list[dict[str, Any]] | None = None,
    ) -> ModelResponse:
        async with httpx.AsyncClient(timeout=self.timeout_seconds) as client:
            response = await client.post(
                f"{self.base_url}/chat/completions",
                headers=self.build_headers(),
                json=self.build_payload(messages, tools),
            )
            response.raise_for_status()
            raw = response.json()

        return ModelResponse(
            provider=self.provider,
            model=self.model,
            content=_extract_message_content(raw),
            tool_calls=[ToolCallItem(**tc) for tc in _extract_tool_calls(raw)],
            raw=raw,
        )


def _extract_message_content(raw: dict[str, Any]) -> str:
    choices = raw.get("choices") or []
    first_choice = choices[0] if choices else {}
    message = first_choice.get("message") or {}
    content = message.get("content")

    if isinstance(content, str):
        return content

    if isinstance(content, list):
        parts: list[str] = []
        for item in content:
            if not isinstance(item, dict):
                continue
            text = item.get("text")
            if isinstance(text, str):
                parts.append(text)
        return "\n".join(parts).strip()

    return ""


def _extract_tool_calls(raw: dict[str, Any]) -> list[dict[str, Any]]:
    choices = raw.get("choices") or []
    first_choice = choices[0] if choices else {}
    message = first_choice.get("message") or {}
    return message.get("tool_calls") or []
