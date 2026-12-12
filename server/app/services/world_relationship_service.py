from uuid import UUID

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import WorldEntry, WorldRelationship
from app.schemas.world_relationship import RelationshipInput
from app.services.world_entry_service import WorldEntryService


class WorldRelationshipService:
    def __init__(self, db: AsyncSession):
        self.db = db
        self.entries = WorldEntryService(db)

    async def list_relationships(self, project_id: UUID, owner_id: UUID):
        await self.entries.require_project(project_id, owner_id)

        statement = (
            select(WorldRelationship)
            .where(WorldRelationship.project_id == project_id)
            .order_by(WorldRelationship.created_at, WorldRelationship.id)
        )
        return list(await self.db.scalars(statement))

    async def _find(self, project_id: UUID, relationship_id: UUID):
        edge = await self.db.scalar(
            select(WorldRelationship).where(
                WorldRelationship.project_id == project_id,
                WorldRelationship.id == relationship_id,
            )
        )
        if edge is None:
            raise HTTPException(404, "Relationship not found.")
        return edge

    async def _check_ancestry(
        self,
        project_id: UUID,
        data: RelationshipInput,
        replacing_id: UUID | None,
    ):
        statement = select(
            WorldRelationship.source_entry_id,
            WorldRelationship.target_entry_id,
        ).where(
            WorldRelationship.project_id == project_id,
            WorldRelationship.kind == "parent_of",
        )

        if replacing_id is not None:
            statement = statement.where(WorldRelationship.id != replacing_id)

        children: dict[UUID, list[UUID]] = {}
        for parent, child in await self.db.execute(statement):
            children.setdefault(parent, []).append(child)

        # A new parent -> child edge would create a cycle if the child
        # already has a path back to the proposed parent.
        pending = [data.target_entry_id]
        visited: set[UUID] = set()

        while pending:
            current = pending.pop()

            if current == data.source_entry_id:
                raise HTTPException(409, "This would create an ancestry cycle.")

            if current not in visited:
                visited.add(current)
                pending.extend(children.get(current, []))

    async def save(
        self,
        project_id: UUID,
        owner_id: UUID,
        data: RelationshipInput,
        relationship_id: UUID | None = None,
    ):
        # Serialize graph edits within one project. Two concurrent family
        # changes must not both pass a cycle check against the old graph.
        await self.entries.require_project(project_id, owner_id, lock=True)

        edge = None
        if relationship_id is not None:
            edge = await self._find(project_id, relationship_id)

        endpoints = list(await self.db.scalars(
            select(WorldEntry)
            .where(
                WorldEntry.project_id == project_id,
                WorldEntry.id.in_([data.source_entry_id, data.target_entry_id]),
            )
            .order_by(WorldEntry.id)
            .with_for_update()
        ))

        if len(endpoints) != 2:
            raise HTTPException(404, "One or both entries were not found.")

        if data.kind == "parent_of":
            if any(entry.kind != "character" for entry in endpoints):
                raise HTTPException(422, "Family relationships require two characters.")

            await self._check_ancestry(project_id, data, relationship_id)

        label = data.stored_label()
        duplicate = select(WorldRelationship.id).where(
            WorldRelationship.project_id == project_id,
            WorldRelationship.source_entry_id == data.source_entry_id,
            WorldRelationship.target_entry_id == data.target_entry_id,
            WorldRelationship.kind == data.kind,
            WorldRelationship.label == label,
        )
        if relationship_id is not None:
            duplicate = duplicate.where(WorldRelationship.id != relationship_id)

        if await self.db.scalar(duplicate) is not None:
            raise HTTPException(409, "This relationship already exists.")

        if edge is None:
            edge = WorldRelationship(project_id=project_id)
            self.db.add(edge)

        edge.source_entry_id = data.source_entry_id
        edge.target_entry_id = data.target_entry_id
        edge.kind = data.kind
        edge.label = label

        await self.db.commit()
        await self.db.refresh(edge)
        return edge

    async def delete(self, project_id: UUID, owner_id: UUID, relationship_id: UUID):
        await self.entries.require_project(project_id, owner_id, lock=True)
        edge = await self._find(project_id, relationship_id)
        await self.db.delete(edge)
        await self.db.commit()