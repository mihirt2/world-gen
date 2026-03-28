from typing import Any

from app.models.contracts import PromptIntent, SceneSpecDraftEnvelope, ToolCall, ToolName


def allowed_tool_specs() -> list[dict[str, Any]]:
    return [
        {
            "tool_name": ToolName.LIST_MODULES.value,
            "description": "List reusable world modules from the deterministic registry.",
        },
        {
            "tool_name": ToolName.LIST_PROPS.value,
            "description": "List reusable props from the deterministic registry.",
        },
        {
            "tool_name": ToolName.VALIDATE_SCENE.value,
            "description": "Validate a scene draft against deterministic engine rules.",
        },
        {
            "tool_name": ToolName.COMPILE_SCENE.value,
            "description": "Compile an accepted scene draft into a runtime manifest.",
        },
    ]


def openai_tool_specs() -> list[dict[str, Any]]:
    """Return OpenAI-format tool specs for the 4 planning tools."""
    return [
        {
            "type": "function",
            "function": {
                "name": "list_modules",
                "description": (
                    "List reusable world modules from the asset registry. "
                    "Use this to discover what modules are available for a given world family and tags."
                ),
                "parameters": {
                    "type": "object",
                    "properties": {
                        "world_family": {
                            "type": "string",
                            "description": "Filter by world family (e.g. magical_forest, enchanted_castle, neon_city)",
                        },
                        "required_tags": {
                            "type": "array",
                            "items": {"type": "string"},
                            "description": "Filter modules that have ALL of these tags",
                            "default": [],
                        },
                    },
                    "required": [],
                },
            },
        },
        {
            "type": "function",
            "function": {
                "name": "list_props",
                "description": "List reusable props from the asset registry. Use this to discover props for scene decoration.",
                "parameters": {
                    "type": "object",
                    "properties": {
                        "valid_anchor_kind": {
                            "type": "string",
                            "enum": ["prop"],
                            "description": "Filter by anchor kind",
                        },
                        "required_tags": {
                            "type": "array",
                            "items": {"type": "string"},
                            "description": "Filter props that have ALL of these tags",
                            "default": [],
                        },
                    },
                    "required": [],
                },
            },
        },
        {
            "type": "function",
            "function": {
                "name": "validate_scene",
                "description": (
                    "Validate a scene draft against deterministic engine rules. "
                    "Returns issues and budget. ALWAYS call this before compile_scene."
                ),
                "parameters": {
                    "type": "object",
                    "properties": {
                        "draft": {
                            "type": "object",
                            "description": "The SceneSpecDraft JSON to validate",
                        },
                    },
                    "required": ["draft"],
                },
            },
        },
        {
            "type": "function",
            "function": {
                "name": "compile_scene",
                "description": (
                    "Compile an accepted scene draft into a runtime manifest. "
                    "Only call this after validate_scene returns no errors."
                ),
                "parameters": {
                    "type": "object",
                    "properties": {
                        "draft": {
                            "type": "object",
                            "description": "The validated SceneSpecDraft JSON to compile",
                        },
                    },
                    "required": ["draft"],
                },
            },
        },
    ]


def build_default_tool_calls(intent: PromptIntent, draft: SceneSpecDraftEnvelope) -> list[ToolCall]:
    module_filters = intent.environment_tags[:1]
    draft_payload = draft.model_dump(mode="json", by_alias=True)

    return [
        ToolCall(
            tool_name=ToolName.LIST_MODULES,
            arguments={
                "world_family": draft.world_family,
                "required_tags": module_filters,
            },
        ),
        ToolCall(
            tool_name=ToolName.LIST_PROPS,
            arguments={
                "required_tags": [],
            },
        ),
        ToolCall(
            tool_name=ToolName.VALIDATE_SCENE,
            arguments={
                "draft": draft_payload,
            },
        ),
    ]
