from copy import deepcopy
import json
from pathlib import Path

from app.clients.base import BaseChatClient
from app.clients.k2_think import K2ThinkClient
from app.clients.openrouter import OpenRouterClient
from app.config import Settings
from app.models.contracts import (
    DirectorTurn,
    PlannerProvider,
    PlannerRequest,
    PlannerResponse,
    PromptIntent,
    SceneSpecDraftEnvelope,
)
from app.services.tools import build_default_tool_calls


class ProviderConfigurationError(RuntimeError):
    pass


class PlannerService:
    def __init__(
        self,
        settings: Settings,
        clients: dict[PlannerProvider, BaseChatClient] | None = None,
    ) -> None:
        self.settings = settings
        self.clients = clients or self._build_clients(settings)

    def _build_clients(self, settings: Settings) -> dict[PlannerProvider, BaseChatClient]:
        clients: dict[PlannerProvider, BaseChatClient] = {}

        if settings.k2_configured:
            clients[PlannerProvider.K2_THINK] = K2ThinkClient(settings)

        if settings.openrouter_configured:
            clients[PlannerProvider.OPENROUTER] = OpenRouterClient(settings)

        return clients

    def resolve_iteration_limit(self, requested_iterations: int) -> int:
        return min(requested_iterations, self.settings.planner_max_iterations)

    def plan(self, request: PlannerRequest) -> PlannerResponse:
        provider_client = self._resolve_provider(request.provider)
        intent = infer_prompt_intent(request.prompt, request.world_family_hint)
        draft = load_seed_scene_draft()
        tool_calls = build_default_tool_calls(intent, draft)

        notes = [
            f"Provider slot: {request.provider.value}.",
            f"Iteration cap: {self.resolve_iteration_limit(request.max_iterations)}.",
            "Planner currently returns the seeded scene draft while the TS tool bridge is being wired.",
        ]

        if request.budget_cap is not None:
            notes.append(f"Requested budget cap: {request.budget_cap}.")

        if provider_client is not None:
            description = provider_client.describe()
            notes.append(f"Configured model: {description['model']}.")

        director_turn = DirectorTurn(
            intent=intent,
            draft=draft,
            tool_calls=tool_calls,
            notes=" ".join(notes),
        )

        return PlannerResponse(
            provider=request.provider,
            director_turn=director_turn,
            tool_results=[],
            validation_issues=[],
        )

    def _resolve_provider(self, provider: PlannerProvider) -> BaseChatClient | None:
        if provider is PlannerProvider.STUB:
            return None

        client = self.clients.get(provider)

        if client is None:
            raise ProviderConfigurationError(
                f"Provider '{provider.value}' is not configured in the current environment.",
            )

        return client


def infer_prompt_intent(prompt: str, world_family_hint: str | None) -> PromptIntent:
    normalized = prompt.lower()

    environment_tags = _dedupe(
        _extract_tags(normalized, ["forest", "castle", "cavern", "hallway", "outdoor"]),
    )
    mood_tags = _dedupe(
        _extract_tags(normalized, ["moonlit", "night", "fog", "tense", "calm", "bright"]),
    )
    object_motifs = _dedupe(
        _extract_tags(normalized, ["lantern", "lanterns", "ruins", "runes", "bridge", "path"]),
    )

    if not environment_tags and world_family_hint:
        environment_tags = [world_family_hint]

    interaction_tone = None
    if "tense" in normalized:
        interaction_tone = "slightly_tense"
    elif "calm" in normalized or "gentle" in normalized:
        interaction_tone = "calm"

    complexity = "high" if "complex" in normalized or "dense" in normalized else "medium"

    return PromptIntent(
        prompt=prompt,
        world_family_hint=world_family_hint,
        environment_tags=environment_tags,
        mood_tags=mood_tags,
        object_motifs=object_motifs,
        interaction_tone=interaction_tone,
        complexity=complexity,
    )


def load_seed_scene_draft() -> SceneSpecDraftEnvelope:
    repo_root = Path(__file__).resolve().parents[4]
    seed_path = repo_root / "content" / "scenes" / "moonlit-forest-v0.json"

    with seed_path.open("r", encoding="utf-8") as file:
        return SceneSpecDraftEnvelope.model_validate(deepcopy(json.load(file)))


def _extract_tags(prompt: str, candidates: list[str]) -> list[str]:
    return [candidate for candidate in candidates if candidate in prompt]


def _dedupe(values: list[str]) -> list[str]:
    seen: set[str] = set()
    deduped: list[str] = []

    for value in values:
        normalized = value.rstrip("s")

        if normalized in seen:
            continue

        seen.add(normalized)
        deduped.append(normalized)

    return deduped
