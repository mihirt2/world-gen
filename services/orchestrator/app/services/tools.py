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
