from uuid import UUID

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import ProjectBoard
from app.schemas.project_board import BoardKind, BoardResponse, BoardSave
from app.services.world_entry_service import WorldEntryService


class ProjectBoardService:
    def __init__(self, db: AsyncSession):
        self.db = db
        self.projects = WorldEntryService(db)

    async def _find(self, project_id: UUID, kind: BoardKind):
        return await self.db.scalar(
            select(ProjectBoard).where(
                ProjectBoard.project_id == project_id,
                ProjectBoard.kind == kind,
            )
        )

    async def get(
        self,
        project_id: UUID,
        owner_id: UUID,
        kind: BoardKind,
    ) -> BoardResponse:
        await self.projects.require_project(project_id, owner_id)
        board = await self._find(project_id, kind)

        if board is None:
            return BoardResponse(
                project_id=project_id,
                kind=kind,
                version=0,
                content={"items": [], "connections": []},
            )

        return BoardResponse(
            project_id=board.project_id,
            kind=board.kind,
            version=board.version,
            content=board.content,
        )

    async def save(
        self,
        project_id: UUID,
        owner_id: UUID,
        kind: BoardKind,
        data: BoardSave,
    ) -> BoardResponse:
        # The project row already exists even on the very first board save.
        # Lock it before checking whether the board exists or reading its version.
        await self.projects.require_project(project_id, owner_id, lock=True)

        content = data.content
        if kind == "vision" and any(item.type == "stroke" for item in content.items):
            raise HTTPException(422, "Vision boards accept reference cards and text.")

        if kind == "whiteboard":
            if any(item.type == "reference" for item in content.items):
                raise HTTPException(422, "Whiteboards accept strokes and text.")
            if content.connections:
                raise HTTPException(422, "Connections belong on the vision board.")

        board = await self._find(project_id, kind)
        current_version = board.version if board is not None else 0

        if data.version != current_version:
            raise HTTPException(
                409,
                detail={
                    "message": "This board has a newer saved version.",
                    "current_version": current_version,
                },
            )

        # JSON mode converts UUIDs, URLs, and point tuples into JSON-compatible
        # values before SQLAlchemy sends the snapshot to PostgreSQL.
        snapshot = content.model_dump(mode="json")

        if board is None:
            board = ProjectBoard(
                project_id=project_id,
                kind=kind,
                content=snapshot,
                version=1,
            )
            self.db.add(board)
        else:
            board.content = snapshot
            board.version += 1

        result = BoardResponse(
            project_id=project_id,
            kind=kind,
            version=board.version,
            content=content,
        )
        await self.db.commit()
        return result