from uuid import UUID

from fastapi import APIRouter, Depends, Query, Response
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.dependencies import (
    get_current_user,
    require_trusted_origin,
)

from app.db.session import get_db
from app.models import User

from app.repositories.project_repository import ProjectRepository
from app.services.project_service import ProjectService

from app.schemas.project import (
    ProjectCreate,
    ProjectUpdate,
    ProjectResponse,
)


router = APIRouter(
    prefix="/projects",
    tags=["Projects"]
)


def get_project_service(
    db: AsyncSession = Depends(get_db)
) -> ProjectService:

    repository = ProjectRepository(db)

    return ProjectService(repository)


@router.post(
    "",
    response_model=ProjectResponse,
    status_code=201,
    dependencies=[Depends(require_trusted_origin)]
)
async def create_project(
    data: ProjectCreate,
    current_user: User = Depends(get_current_user),
    service: ProjectService = Depends(get_project_service)
):

    return await service.create_project(
        current_user.id,
        data
    )


@router.get(
    "",
    response_model=list[ProjectResponse]
)
async def list_projects(
    offset: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=100),
    current_user: User = Depends(get_current_user),
    service: ProjectService = Depends(get_project_service)
):

    return await service.list_projects(
        current_user.id,
        offset,
        limit
    )


@router.get(
    "/{project_id}",
    response_model=ProjectResponse
)
async def get_project(
    project_id: UUID,
    current_user: User = Depends(get_current_user),
    service: ProjectService = Depends(get_project_service)
):

    return await service.get_project(
        project_id,
        current_user.id
    )


@router.patch(
    "/{project_id}",
    response_model=ProjectResponse,
    dependencies=[Depends(require_trusted_origin)]
)
async def update_project(
    project_id: UUID,
    data: ProjectUpdate,
    current_user: User = Depends(get_current_user),
    service: ProjectService = Depends(get_project_service)
):

    return await service.update_project(
        project_id,
        current_user.id,
        data
    )


@router.delete(
    "/{project_id}",
    status_code=204,
    dependencies=[Depends(require_trusted_origin)]
)
async def delete_project(
    project_id: UUID,
    current_user: User = Depends(get_current_user),
    service: ProjectService = Depends(get_project_service)
):

    await service.delete_project(
        project_id,
        current_user.id
    )

    return Response(status_code=204)