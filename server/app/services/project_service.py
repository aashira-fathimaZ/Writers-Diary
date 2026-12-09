from uuid import UUID

from fastapi import HTTPException
from sqlalchemy.exc import IntegrityError

from app.repositories.project_repository import ProjectRepository
from app.schemas.project import ProjectCreate, ProjectUpdate


class ProjectService:

    def __init__(self, repository: ProjectRepository):
        self.repository = repository

    async def create_project(
        self,
        owner_id: UUID,
        data: ProjectCreate
    ):

        return await self.repository.create(
            owner_id=owner_id,
            data=data.model_dump()
        )

    async def list_projects(
        self,
        owner_id: UUID,
        offset: int,
        limit: int
    ):

        return await self.repository.get_all(
            owner_id,
            offset,
            limit
        )

    async def get_project(
        self,
        project_id: UUID,
        owner_id: UUID
    ):

        project = await self.repository.get_by_id(
            project_id,
            owner_id
        )

        if not project:
            raise HTTPException(
                status_code=404,
                detail="Project not found."
            )

        return project

    async def update_project(
        self,
        project_id: UUID,
        owner_id: UUID,
        data: ProjectUpdate
    ):

        project = await self.get_project(
            project_id,
            owner_id
        )

        return await self.repository.update(
            project,
            data.model_dump(exclude_unset=True)
        )

    async def delete_project(
        self,
        project_id: UUID,
        owner_id: UUID
    ):

        project = await self.get_project(
            project_id,
            owner_id
        )

        try:
            await self.repository.delete(project)

        except IntegrityError as exc:
            await self.repository.db.rollback()

            if getattr(exc.orig, "sqlstate", None) != "23503":
                raise

            raise HTTPException(
                status_code=409,
                detail="Project contains related records and cannot be deleted."
            ) from exc