from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.dependencies import get_current_user, require_trusted_origin
from app.db.session import get_db
from app.models import User
from app.schemas.project_board import BoardKind, BoardResponse, BoardSave
from app.services.project_board_service import ProjectBoardService


router = APIRouter(
    prefix="/projects/{project_id}/boards",
    tags=["Project boards"],
)


def get_board_service(db: AsyncSession = Depends(get_db)):
    return ProjectBoardService(db)


CurrentUser = Annotated[User, Depends(get_current_user)]
BoardService = Annotated[ProjectBoardService, Depends(get_board_service)]


@router.get("/{kind}", response_model=BoardResponse)
async def get_board(
    project_id: UUID,
    kind: BoardKind,
    user: CurrentUser,
    service: BoardService,
):
    return await service.get(project_id, user.id, kind)


@router.put(
    "/{kind}",
    response_model=BoardResponse,
    dependencies=[Depends(require_trusted_origin)],
)
async def save_board(
    project_id: UUID,
    kind: BoardKind,
    data: BoardSave,
    user: CurrentUser,
    service: BoardService,
):
    return await service.save(project_id, user.id, kind, data)