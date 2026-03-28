from typing import Any

import httpx

from app.clients.web_app_urls import resolve_candidate_base_urls
from app.config import Settings


class ToolBridgeClient:
    def __init__(self, settings: Settings) -> None:
        self.base_urls = resolve_candidate_base_urls(settings.tool_bridge_url)
        self.timeout_seconds = settings.planner_timeout_seconds

    async def execute(self, tool_name: str, arguments: dict[str, Any]) -> dict[str, Any]:
        payload = {"tool_name": tool_name, "arguments": arguments}
        async with httpx.AsyncClient(timeout=self.timeout_seconds) as client:
            for index, base_url in enumerate(self.base_urls):
                try:
                    response = await client.post(
                        f"{base_url}/api/tools/execute",
                        json=payload,
                    )
                    response.raise_for_status()
                    return response.json()
                except httpx.HTTPStatusError as exc:
                    can_retry = index < len(self.base_urls) - 1 and exc.response.status_code == 404
                    if can_retry:
                        continue
                    raise
                except httpx.HTTPError:
                    if index < len(self.base_urls) - 1:
                        continue
                    raise

        raise RuntimeError("Tool bridge exhausted all candidate URLs without a response.")
