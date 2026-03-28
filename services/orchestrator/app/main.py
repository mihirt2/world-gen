from fastapi import FastAPI

from app.api.routes import router

app = FastAPI(
    title="world-gen orchestrator",
    version="0.0.0",
)
app.include_router(router)
