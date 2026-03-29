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
            "tool_name": ToolName.APPLY_DRAFT_PATCH.value,
            "description": "Commit one or more full-section replacements to the working draft in a single call.",
        },
        {
            "tool_name": ToolName.APPLY_PROP_PLACEMENTS.value,
            "description": "Merge a list of {prop_id, anchor_ref} placements into the current draft props.",
        },
        {
            "tool_name": ToolName.COMPILE_SCENE.value,
            "description": "Compile an accepted scene draft into a runtime manifest.",
        },
        {
            "tool_name": ToolName.GET_VISUAL_CONTROLS.value,
            "description": "Return supported visual controls for a module, prop, light, or atmosphere target.",
        },
    ]


def openai_tool_specs() -> list[dict[str, Any]]:
    """Return OpenAI-format tool specs for the planning tools.

    NOTE on draft injection: the planner loop automatically injects the current
    working draft for tools that operate on it (validate_scene, compile_scene,
    inspect_scene, suggest_prop_placements, apply_draft_patch, apply_prop_placements).
    The model does NOT need to pass a 'draft' argument for these tools.

    NOTE on auto_layout_scene: the planner loop automatically injects the current
    modules from the working draft. The model calls it with no arguments.
    """
    return [
        {
            "type": "function",
            "function": {
                "name": "list_modules",
                "description": (
                    "List reusable world modules from the asset registry. "
                    "Returns: { ok, modules: [{ module_id, world_family, tags, budget_points, "
                    "connector_ids, anchor_ids }] }. "
                    "Use to discover valid module_ids for a world family before building a layout."
                ),
                "parameters": {
                    "type": "object",
                    "properties": {
                        "world_family": {
                            "type": "string",
                            "description": "Filter by world family (e.g. magical_forest, enchanted_castle, neon_city, wizard_academy)",
                        },
                        "required_tags": {
                            "type": "array",
                            "items": {"type": "string"},
                            "description": "Only return modules that have ALL of these tags (e.g. ['path', 'night_friendly'])",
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
                "description": (
                    "List reusable props from the asset registry. "
                    "Returns: { ok, props: [{ prop_id, valid_anchor_kinds, required_tags, budget_points }] }. "
                    "Use to discover valid prop_ids and their anchor tag requirements."
                ),
                "parameters": {
                    "type": "object",
                    "properties": {
                        "valid_anchor_kind": {
                            "type": "string",
                            "enum": ["prop"],
                            "description": "Filter by anchor kind (currently only 'prop' is valid)",
                        },
                        "required_tags": {
                            "type": "array",
                            "items": {"type": "string"},
                            "description": "Only return props that require ALL of these tags (e.g. ['hanging'] for ceiling props)",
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
                "description": (
                    "Get full connector and anchor details for a specific module. "
                    "Returns: { ok, module: { module_id, world_family, tags, budget_points, "
                    "connectors: [{ id, type, local_position }], "
                    "anchors: [{ id, kind, local_position, tags }] } }. "
                    "Use before building connections to verify exact connector ids, "
                    "or before placing props to see which anchor tags are available."
                ),
                "parameters": {
                    "type": "object",
                    "properties": {
                        "module_id": {
                            "type": "string",
                            "description": "The module_id to inspect (e.g. 'forest_clearing_B')",
                        },
                    },
                    "required": ["module_id"],
                },
            },
        },
        {
            "type": "function",
            "function": {
                "name": "get_prop_details",
                "description": (
                    "Get full details for a specific prop. "
                    "Returns: { ok, prop: { prop_id, valid_anchor_kinds, required_tags, budget_points, size } }. "
                    "Use to verify a prop's required_tags match the anchor you intend to place it on. "
                    "A prop can only go on an anchor that has ALL of the prop's required_tags."
                ),
                "parameters": {
                    "type": "object",
                    "properties": {
                        "prop_id": {
                            "type": "string",
                            "description": "The prop_id to inspect (e.g. 'lantern_hanging')",
                        },
                    },
                    "required": ["prop_id"],
                },
            },
        },
        {
            "type": "function",
            "function": {
                "name": "get_visual_controls",
                "description": (
                    "Return the supported visual override controls for a target. "
                    "Use this before creating or revising visual_overrides so you only touch supported keys. "
                    "For target_kind='module', pass module_id. "
                    "For target_kind='prop', pass prop_id. "
                    "For 'light' and 'atmosphere', no id is required. "
                    "Returns: { ok, controls: [{ key, label, description, target_kind, value_type, min?, max?, step?, options? }] }."
                ),
                "parameters": {
                    "type": "object",
                    "properties": {
                        "target_kind": {
                            "type": "string",
                            "enum": ["module", "prop", "light", "atmosphere"],
                        },
                        "module_id": {
                            "type": "string",
                            "description": "Required when target_kind is 'module'.",
                        },
                        "prop_id": {
                            "type": "string",
                            "description": "Required when target_kind is 'prop'.",
                        },
                    },
                    "required": ["target_kind"],
                },
            },
        },
        {
            "type": "function",
            "function": {
                "name": "auto_layout_scene",
                "description": (
                    "Deterministically snap all current draft modules into a valid connected layout. "
                    "Computes correct world-space transforms and connector-based connections automatically. "
                    "NO ARGUMENTS NEEDED — operates on the current working draft's modules. "
                    "Returns: { ok, modules: [{ module_id, instance_id, transform: { position, rotation, scale } }], "
                    "connections: [{ from, to }] }. "
                    "IMPORTANT: After this succeeds, immediately call apply_draft_patch with the "
                    "returned modules[] and connections[] to commit them."
                ),
                "parameters": {
                    "type": "object",
                    "properties": {},
                    "required": [],
                },
            },
        },
        {
            "type": "function",
            "function": {
                "name": "suggest_prop_placements",
                "description": (
                    "Return all valid {prop_id, anchor_ref} placement candidates for props in the current draft. "
                    "NO ARGUMENTS NEEDED — operates on the current working draft. "
                    "Returns: { ok, placements: [{ prop_id, anchor_ref, module_id, anchor_tags, budget_points }] }. "
                    "Use this when props have missing or invalid anchor_refs, then call apply_prop_placements "
                    "to commit selected placements. "
                    "Example result: placements: [{ prop_id: 'lantern_hanging', anchor_ref: 'm1.anchor_lantern_02', "
                    "module_id: 'm1', anchor_tags: ['hanging'], budget_points: 1 }]"
                ),
                "parameters": {
                    "type": "object",
                    "properties": {},
                    "required": [],
                },
            },
        },
        {
            "type": "function",
            "function": {
                "name": "apply_draft_patch",
                "description": (
                    "Commit one or more full-section replacements to the working draft in a single call. "
                    "Only supply the sections you want to replace — omitted sections are unchanged. "
                    "Returns: { ok, changed_fields: ['modules','connections',...], draft: { ...updated draft... } }. "
                    "PRIMARY USE: after auto_layout_scene, call with the returned modules[] and connections[]. "
                    "OTHER USES: update atmosphere, ui, constraints, or props independently. "
                    "Valid sections: modules, connections, props, atmosphere, ui, constraints, visual_overrides. "
                    "Example — commit layout: { modules: [...], connections: [...] }. "
                    "Example — fix atmosphere only: { atmosphere: { skybox: 'night_fog_soft', "
                    "lighting: 'moonlit_blue', fog_density: 0.3, ambient_audio: 'forest_wind_low' } }."
                ),
                "parameters": {
                    "type": "object",
                    "properties": {
                        "modules": {
                            "type": "array",
                            "description": "Replacement modules list — paste the modules[] from auto_layout_scene result",
                            "items": {"type": "object"},
                        },
                        "connections": {
                            "type": "array",
                            "description": "Replacement connections list — paste the connections[] from auto_layout_scene result",
                            "items": {"type": "object"},
                        },
                        "props": {
                            "type": "array",
                            "description": "Replacement props list — each item must be { prop_id, anchor_ref }",
                            "items": {"type": "object"},
                        },
                        "atmosphere": {
                            "type": "object",
                            "description": "Replacement atmosphere — { skybox, lighting, fog_density, ambient_audio }",
                        },
                        "ui": {
                            "type": "object",
                            "description": "Replacement ui — { subtitle_mode, talk_prompt, world_journal, debug_panel }",
                        },
                        "constraints": {
                            "type": "object",
                            "description": "Replacement constraints — { max_props, max_budget_points, interaction_radius }",
                        },
                        "visual_overrides": {
                            "type": "object",
                            "description": (
                                "Visual overrides — { module_overrides, prop_overrides, light_overrides, atmosphere_override }. "
                                "Call get_visual_controls first to discover supported keys."
                            ),
                        },
                    },
                    "required": [],
                },
            },
        },
        {
            "type": "function",
            "function": {
                "name": "apply_prop_placements",
                "description": (
                    "Merge a list of {prop_id, anchor_ref} placements into the current draft. "
                    "Rejects duplicate anchor usage and placements that exceed budget. "
                    "Returns: { ok, accepted: [...], rejected: [{ ...reason }], prop_count, budget_used_props }. "
                    "mode='append' adds to existing props (default); mode='replace' clears all props first. "
                    "Use placements from suggest_prop_placements — copy anchor_ref values exactly as returned. "
                    "Example: { placements: [{ prop_id: 'lantern_hanging', anchor_ref: 'm1.anchor_lantern_02' }], "
                    "mode: 'append' }. "
                    "Check rejected[] to see which placements failed and why."
                ),
                "parameters": {
                    "type": "object",
                    "properties": {
                        "placements": {
                            "type": "array",
                            "description": "List of placements to apply — each must be { prop_id, anchor_ref }",
                            "items": {
                                "type": "object",
                                "properties": {
                                    "prop_id": {"type": "string", "description": "Must match a valid prop_id"},
                                    "anchor_ref": {"type": "string", "description": "Format: '<instance_id>.<anchor_id>' e.g. 'm1.anchor_lantern_02'"},
                                },
                                "required": ["prop_id", "anchor_ref"],
                            },
                        },
                        "mode": {
                            "type": "string",
                            "enum": ["append", "replace"],
                            "description": "'append' merges with existing props (default); 'replace' clears all props and sets fresh",
                        },
                    },
                    "required": ["placements"],
                },
            },
        },
        {
            "type": "function",
            "function": {
                "name": "inspect_scene",
                "description": (
                    "Inspect the current draft for spatial problems and budget issues. "
                    "NO ARGUMENTS NEEDED — operates on the current working draft. "
                    "Returns: { ok, issues: [{ code, message, severity, path, suggestion }], "
                    "budget: { module_points, prop_points, total_points, max_budget_points }, "
                    "overlaps: [{ a, b, overlap_x, overlap_z }], "
                    "connector_gaps: [{ from, to, distance }], "
                    "unoccupied_anchor_refs: [...] }. "
                    "issues[].severity is 'error' (blocks compile) or 'warning' (advisory). "
                    "Use before validate_scene to detect spatial problems that validate_scene may not catch."
                ),
                "parameters": {
                    "type": "object",
                    "properties": {},
                    "required": [],
                },
            },
        },
        {
            "type": "function",
            "function": {
                "name": "validate_scene",
                "description": (
                    "Validate the current draft against all deterministic engine rules. "
                    "NO ARGUMENTS NEEDED — operates on the current working draft. "
                    "Returns: { ok, issues: [{ code, message, severity, path, suggestion }], "
                    "budget: { module_points, prop_points, total_points, max_budget_points } }. "
                    "ok=true means the draft is safe to compile. "
                    "ok=false: inspect issues[].code to decide how to fix: "
                    "PROP_ANCHOR_INVALID → suggest_prop_placements + apply_prop_placements; "
                    "MODULE_OVERLAP / CONNECTOR_MISSING → auto_layout_scene + apply_draft_patch; "
                    "OVER_BUDGET → apply_draft_patch with fewer props. "
                    "ALWAYS call this before compile_scene."
                ),
                "parameters": {
                    "type": "object",
                    "properties": {},
                    "required": [],
                },
            },
        },
        {
            "type": "function",
            "function": {
                "name": "compile_scene",
                "description": (
                    "Compile the validated draft into a full runtime manifest. "
                    "NO ARGUMENTS NEEDED — operates on the current working draft. "
                    "Returns: { ok, issues, manifest? }. "
                    "manifest is only present when ok=true. "
                    "ONLY call this after validate_scene returns ok=true. "
                    "When ok=true, the task is complete — stop immediately."
                ),
                "parameters": {
                    "type": "object",
                    "properties": {},
                    "required": [],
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
