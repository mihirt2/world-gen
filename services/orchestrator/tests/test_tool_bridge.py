import pytest
import httpx
from unittest.mock import AsyncMock, patch, MagicMock
from app.clients.tool_bridge import ToolBridgeClient
from app.config import Settings


@pytest.fixture
def settings():
    return Settings(
        K2_THINK_API_KEY_2="test-key",
        TOOL_BRIDGE_URL="http://localhost:3000",
    )


@pytest.mark.asyncio
async def test_execute_list_modules(settings):
    mock_response_data = {
        "tool_name": "list_modules",
        "ok": True,
        "modules": [
            {
                "module_id": "forest_path_A",
                "world_family": "magical_forest",
                "tags": ["forest", "path"],
                "budget_points": 5,
                "connector_ids": ["entry_south", "exit_north"],
                "anchor_ids": ["anchor_lantern_02"],
            }
        ],
    }
    mock_response = MagicMock()
    mock_response.json.return_value = mock_response_data
    mock_response.raise_for_status = MagicMock()

    with patch("httpx.AsyncClient") as mock_client_cls:
        mock_client = AsyncMock()
        mock_client.__aenter__ = AsyncMock(return_value=mock_client)
        mock_client.__aexit__ = AsyncMock(return_value=None)
        mock_client.post = AsyncMock(return_value=mock_response)
        mock_client_cls.return_value = mock_client

        client = ToolBridgeClient(settings)
        result = await client.execute("list_modules", {"world_family": "magical_forest", "required_tags": []})

    assert result["ok"] is True
    assert result["tool_name"] == "list_modules"
    assert len(result["modules"]) == 1


@pytest.mark.asyncio
async def test_execute_raises_on_http_error(settings):
    with patch("httpx.AsyncClient") as mock_client_cls:
        mock_client = AsyncMock()
        mock_client.__aenter__ = AsyncMock(return_value=mock_client)
        mock_client.__aexit__ = AsyncMock(return_value=None)
        mock_client.post = AsyncMock(side_effect=httpx.HTTPError("Connection refused"))
        mock_client_cls.return_value = mock_client

        client = ToolBridgeClient(settings)
        with pytest.raises(httpx.HTTPError):
            await client.execute("list_modules", {})
