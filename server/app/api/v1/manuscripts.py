from uuid import UUID

from fastapi import (
    APIRouter,
    Depends,
    Response,
)

from sqlalchemy.ext.asyncio import AsyncSession

from app.api.dependencies import (
    get_current_user,
    require_trusted_origin,
)

from app.db.session import get_db
from app.models import User

from app.repositories.manuscript_repository import (
    ManuscriptRepository
)

from app.services.manuscript_service import (
    ManuscriptService
)

from app.schemas.manuscript import (
    ManuscriptCreate,
    ManuscriptUpdate,
    ManuscriptResponse,
)


router = APIRouter(
    tags=["Manuscripts"]
)


def get_manuscript_service(
    db: AsyncSession = Depends(get_db)
) -> ManuscriptService:

    repository = ManuscriptRepository(db)

    return ManuscriptService(repository)


@router.post(
    "/projects/{project_id}/manuscripts",
    response_model=ManuscriptResponse,
    status_code=201,
    dependencies=[Depends(require_trusted_origin)]
)
async def create_manuscript(
    project_id: UUID,
    data: ManuscriptCreate,
    current_user: User = Depends(get_current_user),
    service: ManuscriptService = Depends(
        get_manuscript_service
    )
):

    return await service.create_manuscript(
        project_id,
        current_user.id,
        data
    )


@router.get(
    "/projects/{project_id}/manuscripts",
    response_model=list[ManuscriptResponse]
)
async def list_manuscripts(
    project_id: UUID,
    current_user: User = Depends(get_current_user),
    service: ManuscriptService = Depends(
        get_manuscript_service
    )
):

    return await service.list_manuscripts(
        project_id,
        current_user.id
    )


@router.get(
    "/manuscripts/{manuscript_id}",
    response_model=ManuscriptResponse
)
async def get_manuscript(
    manuscript_id: UUID,
    current_user: User = Depends(get_current_user),
    service: ManuscriptService = Depends(
        get_manuscript_service
    )
):

    return await service.get_manuscript(
        manuscript_id,
        current_user.id
    )


@router.patch(
    "/manuscripts/{manuscript_id}",
    response_model=ManuscriptResponse,
    dependencies=[Depends(require_trusted_origin)]
)
async def update_manuscript(
    manuscript_id: UUID,
    data: ManuscriptUpdate,
    current_user: User = Depends(get_current_user),
    service: ManuscriptService = Depends(
        get_manuscript_service
    )
):

    return await service.update_manuscript(
        manuscript_id,
        current_user.id,
        data
    )


@router.delete(
    "/manuscripts/{manuscript_id}",
    status_code=204,
    dependencies=[Depends(require_trusted_origin)]
)
async def delete_manuscript(
    manuscript_id: UUID,
    current_user: User = Depends(get_current_user),
    service: ManuscriptService = Depends(
        get_manuscript_service
    )
):

    await service.delete_manuscript(
        manuscript_id,
        current_user.id
    )

    return Response(status_code=204)