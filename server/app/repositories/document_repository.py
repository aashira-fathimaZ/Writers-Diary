from sqlalchemy import select
from sqlalchemy.orm import defer
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import (
    Project,
    Manuscript,
    Document,
    Revision,
)


class DocumentRepository:

    def __init__(self, db: AsyncSession):
        self.db = db


    async def get_manuscript(
        self,
        manuscript_id,
        owner_id,
        lock=False
    ):

        query = (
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

        if lock:
            query = query.with_for_update(of=Manuscript)

        result = await self.db.execute(query)

        return result.scalar_one_or_none()


    async def get_document(
        self,
        document_id,
        owner_id,
        lock=False
    ):

        query = (
            select(Document)
            .join(
                Manuscript,
                Document.manuscript_id == Manuscript.id
            )
            .join(
                Project,
                Manuscript.project_id == Project.id
            )
            .where(
                Document.id == document_id,
                Project.owner_id == owner_id
            )
        )

        if lock:
            query = (
                query
                .with_for_update(of=Document)
                .execution_options(populate_existing=True)
            )

        result = await self.db.execute(query)

        return result.scalar_one_or_none()


    async def list_documents(self, manuscript_id):

        result = await self.db.execute(
            select(Document)
            .options(defer(Document.content))
            .where(
                Document.manuscript_id == manuscript_id
            )
            .order_by(
                Document.sort_order,
                Document.created_at,
                Document.id
            )
        )

        return result.scalars().all()


    async def get_tree(self, manuscript_id):

        result = await self.db.execute(
            select(
                Document.id,
                Document.parent_id
            ).where(
                Document.manuscript_id == manuscript_id
            )
        )

        return {
            row.id: row.parent_id
            for row in result
        }


    async def list_revisions(self, document_id):

        result = await self.db.execute(
            select(Revision)
            .options(defer(Revision.content))
            .where(
                Revision.document_id == document_id
            )
            .order_by(
                Revision.created_at.desc()
            )
        )

        return result.scalars().all()


    async def get_revision(
        self,
        document_id,
        revision_id
    ):

        result = await self.db.execute(
            select(Revision).where(
                Revision.id == revision_id,
                Revision.document_id == document_id
            )
        )

        return result.scalar_one_or_none()