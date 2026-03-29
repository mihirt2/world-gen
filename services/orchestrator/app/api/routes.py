import json

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse

from app.config import get_settings
from app.models.contracts import (
    PlannerRequest,
    PlannerResponse,
    VisualFeedbackRequest,
    VisualFeedbackResponse,
    VisualRevisionRequest,
)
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


@router.post("/plan-stream")
async def plan_scene_stream(
    request: PlannerRequest,
    planner: PlannerService = Depends(get_planner_service),
):
    async def event_generator():
        try:
            async for event in planner.plan_stream(request):
                yield f"data: {event.model_dump_json()}\n\n"
        except ProviderConfigurationError as error:
            yield f"data: {json.dumps({'stage': 'error', 'progress': 0, 'message': str(error), 'data': {}})}\n\n"
        except Exception as error:
            yield f"data: {json.dumps({'stage': 'error', 'progress': 0, 'message': str(error), 'data': {}})}\n\n"

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


@router.post("/visual-feedback", response_model=VisualFeedbackResponse)
async def scene_visual_feedback(
    request: VisualFeedbackRequest,
    planner: PlannerService = Depends(get_planner_service),
) -> VisualFeedbackResponse:
    try:
        return await planner.visual_feedback(request)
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
