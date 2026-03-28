from typing import Any

import httpx

from app.config import Settings


class SceneFeedbackClient:
    def __init__(self, settings: Settings) -> None:
        self.base_url = settings.tool_bridge_url.rstrip("/")
        self.timeout_seconds = 30.0

    async def get_critique(
        self,
        manifest: dict[str, Any],
        original_prompt: str,
    ) -> dict[str, Any]:
        """Call /api/scene-feedback with the compiled manifest.

        Returns a flat object:
        {
        "ok": bool,
        "feedback": str,
        "issues": list[str],
        }
        Raises on transport errors.
        """
        async with httpx.AsyncClient(timeout=self.timeout_seconds) as client:
            resp = await client.post(
                f"{self.base_url}/api/scene-feedback",
                json={
                    "screenshot_base64": None,
                    "manifest": manifest,
                    "original_prompt": original_prompt,
                },
            )
            resp.raise_for_status()
            return resp.json()
