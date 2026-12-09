from uuid import UUID

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Project


class ProjectRepository:

    def __init__(self, db: AsyncSession):
        self.db = db

    async def create(
        self,
        owner_id: UUID,
        data: dict
    ) -> Project:

        project = Project(
            owner_id=owner_id,
            **data
        )

        self.db.add(project)

        await self.db.commit()
        await self.db.refresh(project)

        return project

    async def get_all(
        self,
        owner_id: UUID,
        offset: int = 0,
        limit: int = 50
    ):

        result = await self.db.execute(
            select(Project)
            .where(Project.owner_id == owner_id)
            .order_by(
                Project.updated_at.desc(),
                Project.id
            )
            .offset(offset)
            .limit(limit)
        )

        return result.scalars().all()

    async def get_by_id(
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

    async def update(
        self,
        project: Project,
        data: dict
    ) -> Project:

        for key, value in data.items():
            setattr(project, key, value)

        await self.db.commit()
        await self.db.refresh(project)

        return project

    async def delete(self, project: Project):

        await self.db.delete(project)
        await self.db.commit()