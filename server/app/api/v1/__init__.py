from fastapi import APIRouter

from app.api.v1.health import router as health_router
from app.api.v1.auth import router as auth_router
from app.api.v1.projects import router as projects_router
from app.api.v1.manuscripts import router as manuscripts_router

from app.api.v1.documents import router as documents_router

from app.api.v1.world_entries import router as world_entries_router

from app.api.v1.world_relationships import router as world_relationships_router

from app.api.v1.story_planning import router as story_planning_router

from app.api.v1.project_boards import router as project_boards_router

from app.api.v1.manuscript_exports import router as manuscript_exports_router

api_router = APIRouter(prefix="/v1")

api_router.include_router(health_router)
api_router.include_router(auth_router)
api_router.include_router(projects_router)
api_router.include_router(manuscripts_router)
api_router.include_router(documents_router)
api_router.include_router(world_entries_router)
api_router.include_router(world_relationships_router)
api_router.include_router(story_planning_router)
api_router.include_router(project_boards_router)
api_router.include_router(manuscript_exports_router)