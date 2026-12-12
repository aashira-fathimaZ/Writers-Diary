from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Response
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.dependencies import get_current_user, require_trusted_origin
from app.db.session import get_db
from app.models import User
from app.schemas.story_planning import (
    EventCreate,
    EventMove,
    EventResponse,
    EventUpdate,
    IdeaCreate,
    IdeaResponse,
    IdeaUpdate,
)
from app.services.story_planning_service import StoryPlanningService
from app.services.world_entry_service import WorldEntryService


router = APIRouter(prefix="/projects/{project_id}", tags=["Story planning"])

CurrentUser = Annotated[User, Depends(get_current_user)]
Database = Annotated[AsyncSession, Depends(get_db)]


async def read_access(project_id: UUID, user: CurrentUser, db: Database):
    await WorldEntryService(db).require_project(project_id, user.id)
    return StoryPlanningService(db, project_id)


async def write_access(
    project_id: UUID,
    user: CurrentUser,
    db: Database,
    _origin: None = Depends(require_trusted_origin),
):
    await WorldEntryService(db).require_project(project_id, user.id, lock=True)
    return StoryPlanningService(db, project_id)


Reader = Annotated[StoryPlanningService, Depends(read_access)]
Writer = Annotated[StoryPlanningService, Depends(write_access)]


@router.get("/timeline-events", response_model=list[EventResponse])
async def list_events(service: Reader):
    return await service.events()


@router.post("/timeline-events", response_model=EventResponse, status_code=201)
async def create_event(data: EventCreate, service: Writer):
    return await service.create_event(data)


@router.get("/timeline-events/{event_id}", response_model=EventResponse)
async def get_event(event_id: UUID, service: Reader):
    return await service.event(event_id)


@router.patch("/timeline-events/{event_id}", response_model=EventResponse)
async def update_event(event_id: UUID, data: EventUpdate, service: Writer):
    return await service.update_event(event_id, data)


@router.post("/timeline-events/{event_id}/move", response_model=list[EventResponse])
async def move_event(event_id: UUID, data: EventMove, service: Writer):
    return await service.move_event(event_id, data)


@router.delete("/timeline-events/{event_id}", status_code=204)
async def delete_event(event_id: UUID, service: Writer):
    await service.delete_event(event_id)
    return Response(status_code=204)


@router.get("/ideas", response_model=list[IdeaResponse])
async def list_ideas(service: Reader):
    return await service.ideas()


@router.post("/ideas", response_model=IdeaResponse, status_code=201)
async def create_idea(data: IdeaCreate, service: Writer):
    return await service.create_idea(data)


@router.get("/ideas/{idea_id}", response_model=IdeaResponse)
async def get_idea(idea_id: UUID, service: Reader):
    return await service.idea(idea_id)


@router.patch("/ideas/{idea_id}", response_model=IdeaResponse)
async def update_idea(idea_id: UUID, data: IdeaUpdate, service: Writer):
    return await service.update_idea(idea_id, data)


@router.delete("/ideas/{idea_id}", status_code=204)
async def delete_idea(idea_id: UUID, service: Writer):
    await service.delete_idea(idea_id)
    return Response(status_code=204)