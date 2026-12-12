from uuid import UUID

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Project, WorldEntry
from app.schemas.world_entry import (
    WorldEntryCreate,
    WorldEntryKind,
    WorldEntryUpdate,
)
from app.models import Project, WorldEntry, WorldRelationship

class WorldEntryService:
    def __init__(self, db: AsyncSession):
        self.db = db

    async def require_project(
        self,
        project_id: UUID,
        owner_id: UUID,
        *,
        lock: bool = False,
    ) -> None:
        statement = select(Project.id).where(
            Project.id == project_id,
            Project.owner_id == owner_id,
        )

        if lock:
            statement = statement.with_for_update()

        if await self.db.scalar(statement) is None:
            raise HTTPException(status_code=404, detail="Project not found.")

    async def get_entry(
        self,
        project_id: UUID,
        entry_id: UUID,
        owner_id: UUID,
        *,
        lock: bool = False,
    ) -> WorldEntry:
        statement = (
            select(WorldEntry)
            .join(Project, Project.id == WorldEntry.project_id)
            .where(
                WorldEntry.id == entry_id,
                WorldEntry.project_id == project_id,
                Project.owner_id == owner_id,
            )
        )

        if lock:
            statement = statement.with_for_update(of=WorldEntry)

        entry = await self.db.scalar(statement)

        if entry is None:
            raise HTTPException(status_code=404, detail="World entry not found.")

        return entry

    async def list_entries(
        self,
        project_id: UUID,
        owner_id: UUID,
        kind: WorldEntryKind | None,
    ) -> list[WorldEntry]:
        await self.require_project(project_id, owner_id)

        statement = select(WorldEntry).where(
            WorldEntry.project_id == project_id
        )

        if kind is not None:
            statement = statement.where(WorldEntry.kind == kind)

        statement = statement.order_by(WorldEntry.name, WorldEntry.id)
        return list(await self.db.scalars(statement))

    async def create_entry(
        self,
        project_id: UUID,
        owner_id: UUID,
        data: WorldEntryCreate,
    ) -> WorldEntry:
        await self.require_project(project_id, owner_id, lock=True)

        entry = WorldEntry(project_id=project_id, **data.model_dump())
        self.db.add(entry)
        await self.db.commit()
        await self.db.refresh(entry)
        return entry

    async def update_entry(
        self,
        project_id: UUID,
        entry_id: UUID,
        owner_id: UUID,
        data: WorldEntryUpdate,
    ) -> WorldEntry:
        entry = await self.get_entry(project_id, entry_id, owner_id, lock=True)
        if (
            "kind" in data.model_fields_set
            and entry.kind == "character"
            and data.kind != "character"
        ):
            family_edge = await self.db.scalar(
                select(WorldRelationship.id)
                .where(
                    WorldRelationship.project_id == project_id,
                    WorldRelationship.kind == "parent_of",
                    (
                        (WorldRelationship.source_entry_id == entry_id)
                        | (WorldRelationship.target_entry_id == entry_id)
                    ),
                )
                .limit(1)
            )
            if family_edge is not None:
                raise HTTPException(
                    409,
                    "Remove this character's family relationships before changing its type.",
                )

        for field, value in data.model_dump(exclude_unset=True).items():
            setattr(entry, field, value)

        await self.db.commit()
        await self.db.refresh(entry)
        return entry

    async def delete_entry(
        self,
        project_id: UUID,
        entry_id: UUID,
        owner_id: UUID,
    ) -> None:
        entry = await self.get_entry(project_id, entry_id, owner_id, lock=True)
        await self.db.delete(entry)
        await self.db.commit()