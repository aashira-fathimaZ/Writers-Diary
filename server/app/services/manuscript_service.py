from uuid import UUID

from fastapi import HTTPException
from sqlalchemy.exc import IntegrityError

from app.repositories.manuscript_repository import (
    ManuscriptRepository
)

from app.schemas.manuscript import (
    ManuscriptCreate,
    ManuscriptUpdate,
)


class ManuscriptService:

    def __init__(
        self,
        repository: ManuscriptRepository
    ):
        self.repository = repository


    async def verify_project(
        self,
        project_id: UUID,
        owner_id: UUID
    ):

        project = await self.repository.get_owned_project(
            project_id,
            owner_id
        )

        if not project:
            raise HTTPException(
                status_code=404,
                detail="Project not found."
            )

        return project


    async def create_manuscript(
        self,
        project_id: UUID,
        owner_id: UUID,
        data: ManuscriptCreate
    ):

        await self.verify_project(
            project_id,
            owner_id
        )

        return await self.repository.create(
            project_id,
            data.model_dump()
        )


    async def list_manuscripts(
        self,
        project_id: UUID,
        owner_id: UUID
    ):

        await self.verify_project(
            project_id,
            owner_id
        )

        return await self.repository.get_all(
            project_id,
            owner_id
        )


    async def get_manuscript(
        self,
        manuscript_id: UUID,
        owner_id: UUID
    ):

        manuscript = await self.repository.get_by_id(
            manuscript_id,
            owner_id
        )

        if not manuscript:
            raise HTTPException(
                status_code=404,
                detail="Manuscript not found."
            )

        return manuscript


    async def update_manuscript(
        self,
        manuscript_id: UUID,
        owner_id: UUID,
        data: ManuscriptUpdate
    ):

        manuscript = await self.get_manuscript(
            manuscript_id,
            owner_id
        )

        return await self.repository.update(
            manuscript,
            data.model_dump(exclude_unset=True)
        )


    async def delete_manuscript(
        self,
        manuscript_id: UUID,
        owner_id: UUID
    ):

        manuscript = await self.get_manuscript(
            manuscript_id,
            owner_id
        )

        try:
            await self.repository.delete(manuscript)

        except IntegrityError as exc:

            await self.repository.db.rollback()

            if getattr(exc.orig, "sqlstate", None) != "23503":
                raise

            raise HTTPException(
                status_code=409,
                detail="Cannot delete a manuscript containing documents."
            ) from exc