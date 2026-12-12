from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Response, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.dependencies import get_current_user, require_trusted_origin
from app.db.session import get_db
from app.models import User
from app.schemas.world_entry import (
    WorldEntryCreate,
    WorldEntryKind,
    WorldEntryResponse,
    WorldEntryUpdate,
)
from app.services.world_entry_service import WorldEntryService


router = APIRouter(
    prefix="/projects/{project_id}/world-entries",
    tags=["World building"],
)


def get_world_entry_service(
    db: AsyncSession = Depends(get_db),
) -> WorldEntryService:
    return WorldEntryService(db)


CurrentUser = Annotated[User, Depends(get_current_user)]
EntryService = Annotated[WorldEntryService, Depends(get_world_entry_service)]


@router.post(
    "",
    response_model=WorldEntryResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(require_trusted_origin)],
)
async def create_entry(
    project_id: UUID,
    data: WorldEntryCreate,
    user: CurrentUser,
    service: EntryService,
):
    return await service.create_entry(project_id, user.id, data)


@router.get("", response_model=list[WorldEntryResponse])
async def list_entries(
    project_id: UUID,
    user: CurrentUser,
    service: EntryService,
    kind: WorldEntryKind | None = None,
):
    return await service.list_entries(project_id, user.id, kind)


@router.get("/{entry_id}", response_model=WorldEntryResponse)
async def get_entry(
    project_id: UUID,
    entry_id: UUID,
    user: CurrentUser,
    service: EntryService,
):
    return await service.get_entry(project_id, entry_id, user.id)


@router.patch(
    "/{entry_id}",
    response_model=WorldEntryResponse,
    dependencies=[Depends(require_trusted_origin)],
)
async def update_entry(
    project_id: UUID,
    entry_id: UUID,
    data: WorldEntryUpdate,
    user: CurrentUser,
    service: EntryService,
):
    return await service.update_entry(project_id, entry_id, user.id, data)


@router.delete(
    "/{entry_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    dependencies=[Depends(require_trusted_origin)],
)
async def delete_entry(
    project_id: UUID,
    entry_id: UUID,
    user: CurrentUser,
    service: EntryService,
):
    await service.delete_entry(project_id, entry_id, user.id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)