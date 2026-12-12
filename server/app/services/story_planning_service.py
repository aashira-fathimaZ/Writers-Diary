from uuid import UUID

from fastapi import HTTPException
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import IdeaNote, TimelineEvent
from app.schemas.story_planning import (
    EventCreate,
    EventMove,
    EventUpdate,
    IdeaCreate,
    IdeaUpdate,
)


class StoryPlanningService:
    def __init__(self, db: AsyncSession, project_id: UUID):
        self.db = db
        self.project_id = project_id

    async def _persist(self, item):
        self.db.add(item)
        await self.db.commit()
        await self.db.refresh(item)
        return item

    async def _get(self, model, item_id: UUID):
        item = await self.db.scalar(
            select(model).where(
                model.project_id == self.project_id,
                model.id == item_id,
            )
        )
        if item is None:
            raise HTTPException(404, "Planning item not found.")
        return item

    async def _patch(self, item, data):
        for field, value in data.model_dump(exclude_unset=True).items():
            setattr(item, field, value)
        return await self._persist(item)

    async def _delete(self, item):
        await self.db.delete(item)
        await self.db.commit()

    async def events(self):
        statement = (
            select(TimelineEvent)
            .where(TimelineEvent.project_id == self.project_id)
            .order_by(TimelineEvent.sort_order, TimelineEvent.id)
        )
        return list(await self.db.scalars(statement))

    async def event(self, event_id: UUID):
        return await self._get(TimelineEvent, event_id)

    async def create_event(self, data: EventCreate):
        highest = await self.db.scalar(
            select(func.max(TimelineEvent.sort_order))
            .where(TimelineEvent.project_id == self.project_id)
        )
        position = 0 if highest is None else highest + 1
        return await self._persist(
            TimelineEvent(
                project_id=self.project_id,
                sort_order=position,
                **data.model_dump(),
            )
        )

    async def update_event(self, event_id: UUID, data: EventUpdate):
        return await self._patch(await self.event(event_id), data)

    async def delete_event(self, event_id: UUID):
        await self._delete(await self.event(event_id))

    async def move_event(self, event_id: UUID, data: EventMove):
        ordered = await self.events()
        index = next(
            (i for i, event in enumerate(ordered) if event.id == event_id),
            None,
        )
        if index is None:
            raise HTTPException(404, "Timeline event not found.")

        neighbor = index - 1 if data.direction == "up" else index + 1
        if neighbor < 0 or neighbor >= len(ordered):
            return ordered

        ordered[index], ordered[neighbor] = ordered[neighbor], ordered[index]

        # Also handles existing rows with gaps or equal sort_order values.
        for position, event in enumerate(ordered):
            if event.sort_order != position:
                event.sort_order = position

        await self.db.commit()
        return await self.events()

    async def ideas(self):
        statement = (
            select(IdeaNote)
            .where(IdeaNote.project_id == self.project_id)
            .order_by(IdeaNote.updated_at.desc(), IdeaNote.id)
        )
        return list(await self.db.scalars(statement))

    async def idea(self, idea_id: UUID):
        return await self._get(IdeaNote, idea_id)

    async def create_idea(self, data: IdeaCreate):
        return await self._persist(
            IdeaNote(project_id=self.project_id, **data.model_dump())
        )

    async def update_idea(self, idea_id: UUID, data: IdeaUpdate):
        return await self._patch(await self.idea(idea_id), data)

    async def delete_idea(self, idea_id: UUID):
        await self._delete(await self.idea(idea_id))