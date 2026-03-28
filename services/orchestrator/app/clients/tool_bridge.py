from typing import Any

import httpx

from app.config import Settings


class ToolBridgeClient:
    def __init__(self, settings: Settings) -> None:
        self.base_url = settings.tool_bridge_url.rstrip("/")
        self.timeout_seconds = settings.planner_timeout_seconds

    async def execute(self, tool_name: str, arguments: dict[str, Any]) -> dict[str, Any]:
        payload = {"tool_name": tool_name, "arguments": arguments}
        async with httpx.AsyncClient(timeout=self.timeout_seconds) as client:
            response = await client.post(
                f"{self.base_url}/api/tools/execute",
                json=payload,
            )
            response.raise_for_status()
            return response.json()
