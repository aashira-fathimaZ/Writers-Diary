from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Response
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.dependencies import get_current_user, require_trusted_origin
from app.db.session import get_db
from app.models import User
from app.schemas.world_relationship import RelationshipInput, RelationshipResponse
from app.services.world_relationship_service import WorldRelationshipService


router = APIRouter(
    prefix="/projects/{project_id}/world-relationships",
    tags=["World relationships"],
)


def get_service(db: AsyncSession = Depends(get_db)):
    return WorldRelationshipService(db)


CurrentUser = Annotated[User, Depends(get_current_user)]
Service = Annotated[WorldRelationshipService, Depends(get_service)]


@router.get("", response_model=list[RelationshipResponse])
async def list_relationships(project_id: UUID, user: CurrentUser, service: Service):
    return await service.list_relationships(project_id, user.id)


@router.post(
    "",
    status_code=201,
    response_model=RelationshipResponse,
    dependencies=[Depends(require_trusted_origin)],
)
async def create_relationship(
    project_id: UUID, data: RelationshipInput, user: CurrentUser, service: Service
):
    return await service.save(project_id, user.id, data)


@router.put(
    "/{relationship_id}",
    response_model=RelationshipResponse,
    dependencies=[Depends(require_trusted_origin)],
)
async def replace_relationship(
    project_id: UUID,
    relationship_id: UUID,
    data: RelationshipInput,
    user: CurrentUser,
    service: Service,
):
    return await service.save(project_id, user.id, data, relationship_id)


@router.delete(
    "/{relationship_id}",
    status_code=204,
    dependencies=[Depends(require_trusted_origin)],
)
async def delete_relationship(
    project_id: UUID, relationship_id: UUID, user: CurrentUser, service: Service
):
    await service.delete(project_id, user.id, relationship_id)
    return Response(status_code=204)