from enum import Enum
from typing import Any, Literal, Union

from pydantic import BaseModel, ConfigDict, Field


class PlanningComplexity(str, Enum):
    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"


class PlannerProvider(str, Enum):
    STUB = "stub"
    K2_THINK = "k2_think"
    OPENROUTER = "openrouter"


class ToolName(str, Enum):
    LIST_MODULES = "list_modules"
    LIST_PROPS = "list_props"
    GET_MODULE_DETAILS = "get_module_details"
    GET_PROP_DETAILS = "get_prop_details"
    AUTO_LAYOUT_SCENE = "auto_layout_scene"
    SUGGEST_PROP_PLACEMENTS = "suggest_prop_placements"
    APPLY_DRAFT_PATCH = "apply_draft_patch"
    APPLY_PROP_PLACEMENTS = "apply_prop_placements"
    INSPECT_SCENE = "inspect_scene"
    VALIDATE_SCENE = "validate_scene"
    COMPILE_SCENE = "compile_scene"


class ValidationIssue(BaseModel):
    code: str
    message: str
    severity: str = "error"
    path: list[str] = Field(default_factory=list)


class PromptIntent(BaseModel):
    prompt: str
    world_family_hint: str | None = None
    environment_tags: list[str] = Field(default_factory=list)
    mood_tags: list[str] = Field(default_factory=list)
    object_motifs: list[str] = Field(default_factory=list)
    interaction_tone: str | None = None
    complexity: PlanningComplexity = PlanningComplexity.MEDIUM


class SceneQualityRubric(BaseModel):
    prompt_alignment: float
    mood_alignment: float
    spatial_legibility: float
    prop_balance: float
    performance_budget: float
    interaction_readiness: float
    overall_score: float


class CritiqueReport(BaseModel):
    summary: str
    blocking_issues: list[str] = Field(default_factory=list)
    suggested_revisions: list[str] = Field(default_factory=list)
    rubric: SceneQualityRubric


class ToolCall(BaseModel):
    tool_name: ToolName
    arguments: dict[str, Any] = Field(default_factory=dict)


class ToolResult(BaseModel):
    tool_name: ToolName
    ok: bool
    payload: dict[str, Any] = Field(default_factory=dict)


class Transform(BaseModel):
    position: tuple[float, float, float]
    rotation: tuple[float, float, float] = (0, 0, 0)
    scale: tuple[float, float, float] = (1, 1, 1)


class LayoutModule(BaseModel):
    module_id: str
    instance_id: str
    transform: Transform


class LayoutConnection(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    from_ref: str = Field(alias="from")
    to: str


class SceneLayout(BaseModel):
    modules: list[LayoutModule]
    connections: list[LayoutConnection] = Field(default_factory=list)


class Atmosphere(BaseModel):
    skybox: str
    lighting: str
    fog_density: float
    ambient_audio: str


class PropRequest(BaseModel):
    prop_id: str
    anchor_ref: str


class SceneUI(BaseModel):
    subtitle_mode: str = "bottom_center"
    talk_prompt: bool = True
    world_journal: bool = True
    debug_panel: bool = True


class SceneConstraints(BaseModel):
    max_props: int = 8
    max_budget_points: int = 30
    interaction_radius: float = 3.0


class SceneSpecDraftEnvelope(BaseModel):
    scene_id: str
    dsl_version: Literal["0.1"]
    world_family: str
    layout: SceneLayout
    atmosphere: Atmosphere
    props: list[PropRequest] = Field(default_factory=list)
    ui: SceneUI = Field(default_factory=SceneUI)
    constraints: SceneConstraints = Field(default_factory=SceneConstraints)


class DirectorTurn(BaseModel):
    intent: PromptIntent
    draft: SceneSpecDraftEnvelope
    tool_calls: list[ToolCall] = Field(default_factory=list)
    notes: str | None = None


class PlannerRequest(BaseModel):
    prompt: str
    world_family_hint: str | None = None
    max_iterations: int = Field(default=3, ge=1, le=4)
    budget_cap: int | None = Field(default=None, ge=1)
    provider: PlannerProvider = PlannerProvider.STUB


class PlannerTrace(BaseModel):
    request_id: str
    director_model: str | None = None
    refiner_model: str | None = None
    preflight_actions: list[str] = Field(default_factory=list)
    iteration_count: int = 0
    termination_reason: str = "model_stopped"
    stage_latencies_ms: dict[str, float] = Field(default_factory=dict)
    k2_thinking: str | None = None  # Raw <think> reasoning from K2, if present


class PlannerResponse(BaseModel):
    provider: PlannerProvider
    director_turn: DirectorTurn
    tool_results: list[ToolResult] = Field(default_factory=list)
    validation_issues: list[ValidationIssue] = Field(default_factory=list)
    planner_trace: PlannerTrace | None = None
    critique: CritiqueReport | None = None
    feedback_critique: str | None = None  # K2 visual critique text if second pass ran
    compiled_manifest: dict[str, Any] | None = None  # Final compiled scene manifest


class ModelMessage(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    role: str
    content: str


# ---------------------------------------------------------------------------
# OpenAI-compatible tool-calling message types
# ---------------------------------------------------------------------------


class FunctionSpec(BaseModel):
    name: str
    description: str
    parameters: dict[str, Any] = Field(default_factory=dict)


class ToolSpec(BaseModel):
    type: Literal["function"] = "function"
    function: FunctionSpec


class FunctionCall(BaseModel):
    name: str
    arguments: str  # JSON string


class ToolCallItem(BaseModel):
    id: str
    type: Literal["function"] = "function"
    function: FunctionCall


class AssistantMessage(BaseModel):
    role: Literal["assistant"] = "assistant"
    content: str | None = None
    tool_calls: list[ToolCallItem] | None = None


class ToolResultMessage(BaseModel):
    role: Literal["tool"] = "tool"
    tool_call_id: str
    content: str  # JSON string of tool result


class UserMessage(BaseModel):
    role: Literal["user"] = "user"
    content: str


class SystemMessage(BaseModel):
    role: Literal["system"] = "system"
    content: str


# Union for all message types in the conversation
AnyMessage = Union[SystemMessage, UserMessage, AssistantMessage, ToolResultMessage]
