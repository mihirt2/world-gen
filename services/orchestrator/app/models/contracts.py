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
    GET_VISUAL_CONTROLS = "get_visual_controls"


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


class VisualNodeStyle(BaseModel):
    base_color: str | None = None
    accent_color: str | None = None
    emissive_color: str | None = None
    emissive_intensity: float | None = None


class ModuleVisualOverride(BaseModel):
    node_id: str
    size: tuple[float, float, float] | None = None
    rotation: tuple[float, float, float] | None = None
    surface_id: str | None = None
    scatter_layers: list[dict[str, Any]] = Field(default_factory=list)
    style: VisualNodeStyle | None = None
    params: dict[str, Union[str, float, bool]] = Field(default_factory=dict)


class PropVisualOverride(BaseModel):
    node_id: str
    world_position: tuple[float, float, float] | None = None
    anchor_offset: tuple[float, float, float] | None = None
    rotation: tuple[float, float, float] | None = None
    scale: tuple[float, float, float] | None = None
    style: VisualNodeStyle | None = None
    params: dict[str, Union[str, float, bool]] = Field(default_factory=dict)


class LightVisualOverride(BaseModel):
    node_id: str
    position: tuple[float, float, float] | None = None
    color: str | None = None
    intensity: float | None = None
    distance: float | None = None


class AtmosphereOverride(BaseModel):
    skybox: str | None = None
    lighting: str | None = None
    fog_density: float | None = None
    ambient_audio: str | None = None


class VisualOverrides(BaseModel):
    module_overrides: list[ModuleVisualOverride] = Field(default_factory=list)
    prop_overrides: list[PropVisualOverride] = Field(default_factory=list)
    light_overrides: list[LightVisualOverride] = Field(default_factory=list)
    atmosphere_override: AtmosphereOverride | None = None


class SceneSpecDraftEnvelope(BaseModel):
    scene_id: str
    dsl_version: Literal["0.1"]
    world_family: str
    layout: SceneLayout
    atmosphere: Atmosphere
    props: list[PropRequest] = Field(default_factory=list)
    ui: SceneUI = Field(default_factory=SceneUI)
    constraints: SceneConstraints = Field(default_factory=SceneConstraints)
    visual_overrides: VisualOverrides = Field(default_factory=VisualOverrides)


class DirectorTurn(BaseModel):
    intent: PromptIntent
    draft: SceneSpecDraftEnvelope
    tool_calls: list[ToolCall] = Field(default_factory=list)
    notes: str | None = None


class PlannerRequest(BaseModel):
    prompt: str
    world_family_hint: str | None = None
    budget_cap: int | None = Field(default=None, ge=1)
    provider: PlannerProvider = PlannerProvider.STUB


class PlannerTrace(BaseModel):
    request_id: str
    director_model: str | None = None
    refiner_model: str | None = None
    seer_model: str | None = None
    preflight_actions: list[str] = Field(default_factory=list)
    iteration_count: int = 0
    termination_reason: str = "model_stopped"
    stage_latencies_ms: dict[str, float] = Field(default_factory=dict)
    k2_thinking: str | None = None  # Raw <think> reasoning from K2, if present
    seer_views_captured: int = 0
    visual_revision_applied: bool = False


class VisualViewCapture(BaseModel):
    view_id: str
    yaw_deg: float
    pitch_deg: float
    distance: float
    image_base64: str


class VisualNodeSummary(BaseModel):
    node_id: str
    kind: Literal["module_recipe", "prop_recipe", "light"]
    template_id: str | None = None
    theme_variant: str | None = None
    current_values: dict[str, Any] = Field(default_factory=dict)
    supported_controls: list[dict[str, Any]] = Field(default_factory=list)


class VisualFeedbackRequest(BaseModel):
    original_prompt: str
    manifest: dict[str, Any]
    draft: SceneSpecDraftEnvelope | None = None
    screenshots: list[VisualViewCapture]
    render_node_summaries: list[VisualNodeSummary] = Field(
        default_factory=list)
    pass_index: int = 1
    review_history: list["VisualReviewHistoryEntry"] = Field(
        default_factory=list)


class VisualFeedbackResponse(BaseModel):
    ok: bool = True
    feedback: str
    issues: list[str] = Field(default_factory=list)
    seer_report: "VisualSeerReport | None" = None
    images_analyzed: int = 0


class VisualViewFinding(BaseModel):
    view_id: str
    summary: str
    issues: list[str] = Field(default_factory=list)


class ReasonerReview(BaseModel):
    summary: str
    satisfied: bool = False
    confidence: float = 0.5
    blocking_issues: list[str] = Field(default_factory=list)
    next_actions: list[str] = Field(default_factory=list)


class VisualReviewHistoryEntry(BaseModel):
    pass_index: int
    seer_summary: str
    seer_should_revise: bool = False
    seer_blocking_issues: list[str] = Field(default_factory=list)
    reasoner_summary: str | None = None
    reasoner_satisfied: bool | None = None


class VisualSeerReport(BaseModel):
    summary: str
    overall_score: float
    should_revise: bool = False
    confidence: float = 0.5
    blocking_visual_issues: list[str] = Field(default_factory=list)
    recommended_revisions: list[str] = Field(default_factory=list)
    view_findings: list[VisualViewFinding] = Field(default_factory=list)
    visual_override_patch: VisualOverrides = Field(
        default_factory=VisualOverrides)


class VisualRevisionRequest(BaseModel):
    prompt: str
    draft: SceneSpecDraftEnvelope
    manifest: dict[str, Any]
    seer_report: VisualSeerReport
    pass_index: int = 1
    review_history: list[VisualReviewHistoryEntry] = Field(
        default_factory=list)
    iterate_with_builder: bool = False
    provider: PlannerProvider = PlannerProvider.OPENROUTER


class PlannerEvent(BaseModel):
    """Progress event emitted during streaming plan execution."""
    stage: str  # "intent", "k2_drafting", "k2_done", "preflight", "hermes_start", "hermes_tool", "hermes_iteration", "compiled", "complete", "error"
    progress: float = 0.0  # 0.0 to 1.0
    message: str = ""
    data: dict[str, Any] = Field(default_factory=dict)


class PlannerResponse(BaseModel):
    provider: PlannerProvider
    director_turn: DirectorTurn
    tool_results: list[ToolResult] = Field(default_factory=list)
    validation_issues: list[ValidationIssue] = Field(default_factory=list)
    planner_trace: PlannerTrace | None = None
    critique: CritiqueReport | None = None
    reasoner_review: ReasonerReview | None = None
    # K2 visual critique text if second pass ran
    feedback_critique: str | None = None
    # Final compiled scene manifest
    compiled_manifest: dict[str, Any] | None = None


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
AnyMessage = Union[SystemMessage, UserMessage,
                   AssistantMessage, ToolResultMessage]
