from typing import Any

import httpx

from app.clients.base import BaseChatClient, ModelResponse
from app.config import Settings
from app.models.contracts import PlannerProvider, ToolCallItem


class K2ThinkClient(BaseChatClient):
    provider = PlannerProvider.K2_THINK

    def __init__(self, settings: Settings) -> None:
        if not settings.k2_think_api_key:
            raise ValueError(
                "K2 Think provider selected but no K2 API key is configured.")

        self.api_key = settings.k2_think_api_key
        self.base_url = settings.k2_think_base_url.rstrip("/")
        self.model = settings.k2_think_model
        self.timeout_seconds = settings.planner_timeout_seconds

    def build_headers(self) -> dict[str, str]:
        return {
            "accept": "application/json",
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
            "stream": False,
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

        content, thinking = _extract_message_content(raw)
        return ModelResponse(
            provider=self.provider,
            model=self.model,
            content=content,
            tool_calls=[ToolCallItem(**tc) for tc in _extract_tool_calls(raw)],
            raw=raw,
            thinking=thinking,
        )


def _extract_message_content(raw: dict[str, Any]) -> tuple[str, str | None]:
    """Returns (content, thinking) where thinking is the <think> block if present."""
    choices = raw.get("choices") or []
    first_choice = choices[0] if choices else {}
    message = first_choice.get("message") or {}
    content = message.get("content")

    if isinstance(content, list):
        parts: list[str] = []
        for item in content:
            if not isinstance(item, dict):
                continue
            text = item.get("text")
            if isinstance(text, str):
                parts.append(text)
        content = "\n".join(parts).strip()

    if not isinstance(content, str):
        return "", None

    thinking: str | None = None
    think_start = content.find("<think>")
    think_end = content.rfind("</think>")
    if think_start != -1 and think_end != -1:
        thinking = content[think_start + len("<think>"):think_end].strip()
        content = content[think_end + len("</think>"):].strip()

    return content, thinking


def _extract_tool_calls(raw: dict[str, Any]) -> list[dict[str, Any]]:
    choices = raw.get("choices") or []
    first_choice = choices[0] if choices else {}
    message = first_choice.get("message") or {}
    return message.get("tool_calls") or []
