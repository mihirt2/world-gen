from typing import Any

import httpx

from app.clients.web_app_urls import resolve_candidate_base_urls
from app.config import Settings


class SceneFeedbackClient:
    def __init__(self, settings: Settings) -> None:
        self.base_urls = resolve_candidate_base_urls(settings.tool_bridge_url)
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
            for index, base_url in enumerate(self.base_urls):
                try:
                    resp = await client.post(
                        f"{base_url}/api/scene-feedback",
                        json={
                            "screenshot_base64": None,
                            "manifest": manifest,
                            "original_prompt": original_prompt,
                        },
                    )
                    resp.raise_for_status()
                    return resp.json()
                except httpx.HTTPStatusError as exc:
                    can_retry = index < len(self.base_urls) - 1 and exc.response.status_code == 404
                    if can_retry:
                        continue
                    raise
                except httpx.HTTPError:
                    if index < len(self.base_urls) - 1:
                        continue
                    raise

        raise RuntimeError("Scene feedback exhausted all candidate URLs without a response.")
