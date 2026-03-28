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
            "tool_name": ToolName.GET_MODULE_DETAILS.value,
            "description": "Get exact connector, anchor, tag, and budget details for a module_id.",
        },
        {
            "tool_name": ToolName.GET_PROP_DETAILS.value,
            "description": "Get exact required tags, valid anchor kinds, size, and budget for a prop_id.",
        },
        {
            "tool_name": ToolName.AUTO_LAYOUT_SCENE.value,
            "description": "Given an ordered list of modules, deterministically snap them into a connected layout and return transforms plus connections.",
        },
        {
            "tool_name": ToolName.SUGGEST_PROP_PLACEMENTS.value,
            "description": "Return valid candidate anchor_ref placements for props in the current draft.",
        },
        {
            "tool_name": ToolName.INSPECT_SCENE.value,
            "description": "Inspect a draft for overlaps, connector gaps, budget usage, and unoccupied anchors.",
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
    """Return OpenAI-format tool specs for the planning tools."""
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
                "name": "get_module_details",
                "description": "Get exact connector, anchor, tag, and budget details for a module_id.",
                "parameters": {
                    "type": "object",
                    "properties": {
                        "module_id": {"type": "string"},
                    },
                    "required": ["module_id"],
                },
            },
        },
        {
            "type": "function",
            "function": {
                "name": "get_prop_details",
                "description": "Get exact required tags, valid anchor kinds, size, and budget for a prop_id.",
                "parameters": {
                    "type": "object",
                    "properties": {
                        "prop_id": {"type": "string"},
                    },
                    "required": ["prop_id"],
                },
            },
        },
        {
            "type": "function",
            "function": {
                "name": "auto_layout_scene",
                "description": "Given an ordered list of modules, deterministically snap them into a connected layout and return transforms plus connections.",
                "parameters": {
                    "type": "object",
                    "properties": {
                        "modules": {
                            "type": "array",
                            "items": {
                                "type": "object",
                                "properties": {
                                    "module_id": {"type": "string"},
                                    "instance_id": {"type": "string"},
                                },
                                "required": ["module_id", "instance_id"],
                            },
                        },
                        "root_position": {
                            "type": "array",
                            "items": {"type": "number"},
                            "minItems": 3,
                            "maxItems": 3,
                        },
                    },
                    "required": ["modules"],
                },
            },
        },
        {
            "type": "function",
            "function": {
                "name": "suggest_prop_placements",
                "description": "Return valid candidate anchor_ref placements for props in the current draft.",
                "parameters": {
                    "type": "object",
                    "properties": {
                        "draft": {"type": "object"},
                    },
                    "required": ["draft"],
                },
            },
        },
        {
            "type": "function",
            "function": {
                "name": "inspect_scene",
                "description": "Inspect a draft for overlaps, connector gaps, budget usage, and unoccupied anchors.",
                "parameters": {
                    "type": "object",
                    "properties": {
                        "draft": {"type": "object"},
                    },
                    "required": ["draft"],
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
            arguments={"required_tags": []},
        ),
        ToolCall(
            tool_name=ToolName.INSPECT_SCENE,
            arguments={"draft": draft_payload},
        ),
        ToolCall(
            tool_name=ToolName.VALIDATE_SCENE,
            arguments={"draft": draft_payload},
        ),
    ]
