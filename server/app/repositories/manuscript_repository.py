from uuid import UUID

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Manuscript, Project


class ManuscriptRepository:

    def __init__(self, db: AsyncSession):
        self.db = db


    async def get_owned_project(
        self,
        project_id: UUID,
        owner_id: UUID
    ) -> Project | None:

        result = await self.db.execute(
            select(Project).where(
                Project.id == project_id,
                Project.owner_id == owner_id
            )
        )

        return result.scalar_one_or_none()


    async def create(
        self,
        project_id: UUID,
        data: dict
    ) -> Manuscript:

        manuscript = Manuscript(
            project_id=project_id,
            **data
        )

        self.db.add(manuscript)

        await self.db.commit()
        await self.db.refresh(manuscript)

        return manuscript


    async def get_all(
        self,
        project_id: UUID,
        owner_id: UUID
    ):

        result = await self.db.execute(
            select(Manuscript)
            .join(
                Project,
                Manuscript.project_id == Project.id
            )
            .where(
                Manuscript.project_id == project_id,
                Project.owner_id == owner_id
            )
            .order_by(
                Manuscript.created_at.asc(),
                Manuscript.id
            )
        )

        return result.scalars().all()


    async def get_by_id(
        self,
        manuscript_id: UUID,
        owner_id: UUID
    ) -> Manuscript | None:

        result = await self.db.execute(
            select(Manuscript)
            .join(
                Project,
                Manuscript.project_id == Project.id
            )
            .where(
                Manuscript.id == manuscript_id,
                Project.owner_id == owner_id
            )
        )

        return result.scalar_one_or_none()


    async def update(
        self,
        manuscript: Manuscript,
        data: dict
    ) -> Manuscript:

        for key, value in data.items():
            setattr(manuscript, key, value)

        await self.db.commit()
        await self.db.refresh(manuscript)

        return manuscript


    async def delete(
        self,
        manuscript: Manuscript
    ):

        await self.db.delete(manuscript)
        await self.db.commit()