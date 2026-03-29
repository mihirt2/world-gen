from fastapi import APIRouter, Depends, HTTPException

from app.config import get_settings
from app.models.contracts import PlannerRequest, PlannerResponse, VisualRevisionRequest
from app.services.planner import PlannerService, ProviderConfigurationError

router = APIRouter()


def get_planner_service() -> PlannerService:
    return PlannerService(settings=get_settings())


@router.get("/health")
def health() -> dict[str, object]:
    settings = get_settings()
    return {
        "status": "ok",
        "providers": {
            "k2_think": settings.k2_configured,
            "openrouter": settings.openrouter_configured,
        },
    }


@router.post("/plan", response_model=PlannerResponse)
async def plan_scene(
    request: PlannerRequest,
    planner: PlannerService = Depends(get_planner_service),
) -> PlannerResponse:
    try:
        return await planner.plan(request)
    except ProviderConfigurationError as error:
        raise HTTPException(status_code=503, detail=str(error)) from error


@router.post("/visual-revise", response_model=PlannerResponse)
async def revise_scene_visuals(
    request: VisualRevisionRequest,
    planner: PlannerService = Depends(get_planner_service),
) -> PlannerResponse:
    try:
        return await planner.revise_visuals(request)
    except ProviderConfigurationError as error:
        raise HTTPException(status_code=503, detail=str(error)) from error
