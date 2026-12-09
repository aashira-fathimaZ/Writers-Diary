from datetime import datetime, timezone

from fastapi import HTTPException
from sqlalchemy import update
from sqlalchemy.exc import IntegrityError

from app.models import (
    Document,
    Revision,
    Manuscript,
    Project,
)

from app.repositories.document_repository import (
    DocumentRepository
)

from app.utils.document import count_words


class DocumentService:

    def __init__(self, repository: DocumentRepository):

        self.repo = repository
        self.db = repository.db


    async def require_manuscript(
        self,
        manuscript_id,
        owner_id,
        lock=False
    ):

        manuscript = await self.repo.get_manuscript(
            manuscript_id,
            owner_id,
            lock
        )

        if not manuscript:
            raise HTTPException(
                status_code=404,
                detail="Manuscript not found."
            )

        return manuscript


    async def require_document(
        self,
        document_id,
        owner_id,
        lock=False
    ):

        document = await self.repo.get_document(
            document_id,
            owner_id,
            lock
        )

        if not document:
            raise HTTPException(
                status_code=404,
                detail="Document not found."
            )

        return document


    async def touch_manuscript(self, manuscript):

        now = datetime.now(timezone.utc)

        manuscript.updated_at = now

        await self.db.execute(
            update(Project)
            .where(Project.id == manuscript.project_id)
            .values(updated_at=now)
        )


    async def validate_parent(
        self,
        manuscript_id,
        parent_id,
        document_id=None
    ):

        if parent_id is None:
            return

        tree = await self.repo.get_tree(manuscript_id)

        if parent_id not in tree:
            raise HTTPException(
                status_code=400,
                detail="Invalid parent document."
            )

        visited = set()
        current = parent_id

        while current is not None:

            if current == document_id or current in visited:
                raise HTTPException(
                    status_code=400,
                    detail="Circular document hierarchy."
                )

            visited.add(current)

            current = tree.get(current)


    async def create_document(
        self,
        manuscript_id,
        owner_id,
        data
    ):

        manuscript = await self.require_manuscript(
            manuscript_id,
            owner_id,
            lock=True
        )

        await self.validate_parent(
            manuscript_id,
            data.parent_id
        )

        document = Document(
            manuscript_id=manuscript_id,
            **data.model_dump()
        )

        self.db.add(document)

        await self.touch_manuscript(manuscript)

        await self.db.commit()
        await self.db.refresh(document)

        return document


    async def list_documents(
        self,
        manuscript_id,
        owner_id
    ):

        await self.require_manuscript(
            manuscript_id,
            owner_id
        )

        return await self.repo.list_documents(
            manuscript_id
        )


    async def update_document(
        self,
        document_id,
        owner_id,
        data
    ):

        document = await self.require_document(
            document_id,
            owner_id
        )

        manuscript = await self.require_manuscript(
            document.manuscript_id,
            owner_id,
            lock=True
        )

        document = await self.require_document(
            document_id,
            owner_id,
            lock=True
        )

        changes = data.model_dump(exclude_unset=True)

        if "parent_id" in changes:

            await self.validate_parent(
                document.manuscript_id,
                changes["parent_id"],
                document.id
            )

        for key, value in changes.items():
            setattr(document, key, value)

        await self.touch_manuscript(manuscript)

        await self.db.commit()
        await self.db.refresh(document)

        return document


    def check_version(self, document, version):

        if document.version != version:
            raise HTTPException(
                status_code=409,
                detail={
                    "message": "A newer version exists.",
                    "current_version": document.version
                }
            )


    async def save_content(
        self,
        document_id,
        owner_id,
        data
    ):

        document = await self.require_document(
            document_id,
            owner_id
        )

        manuscript = await self.require_manuscript(
            document.manuscript_id,
            owner_id,
            lock=True
        )

        document = await self.require_document(
            document_id,
            owner_id,
            lock=True
        )

        self.check_version(
            document,
            data.version
        )

        if document.document_type == "folder":
            raise HTTPException(
                status_code=400,
                detail="Folders cannot contain writing."
            )

        try:
            words = count_words(data.content)

        except (
            AttributeError,
            TypeError,
            RecursionError
        ):
            raise HTTPException(
                status_code=422,
                detail="Invalid document content."
            )

        document.content = data.content
        document.word_count = words
        document.version += 1

        await self.touch_manuscript(manuscript)

        await self.db.commit()
        await self.db.refresh(document)

        return document


    async def delete_document(
        self,
        document_id,
        owner_id
    ):

        document = await self.require_document(
            document_id,
            owner_id
        )

        manuscript = await self.require_manuscript(
            document.manuscript_id,
            owner_id,
            lock=True
        )

        document = await self.require_document(
            document_id,
            owner_id,
            lock=True
        )

        if document.word_count > 0 or document.content != {
            "type": "doc",
            "content": [{"type": "paragraph"}]
        }:
            raise HTTPException(
                status_code=409,
                detail="Only empty documents can be deleted."
            )

        try:
            await self.db.delete(document)

            await self.touch_manuscript(manuscript)

            await self.db.commit()

        except IntegrityError as exc:

            await self.db.rollback()

            if getattr(exc.orig, "sqlstate", None) != "23503":
                raise

            raise HTTPException(
                status_code=409,
                detail="Document has children or revisions."
            ) from exc


    def build_revision(self, document, label):

        return Revision(
            document_id=document.id,
            version=document.version,
            title=document.title,
            content=document.content,
            label=label
        )


    async def create_revision(
        self,
        document_id,
        owner_id,
        data
    ):

        document = await self.require_document(
            document_id,
            owner_id,
            lock=True
        )

        revision = self.build_revision(
            document,
            data.label
        )

        self.db.add(revision)

        await self.db.commit()
        await self.db.refresh(revision)

        return revision


    async def list_revisions(
        self,
        document_id,
        owner_id
    ):

        await self.require_document(
            document_id,
            owner_id
        )

        return await self.repo.list_revisions(
            document_id
        )


    async def restore_revision(
        self,
        document_id,
        revision_id,
        owner_id,
        version
    ):

        document = await self.require_document(
            document_id,
            owner_id
        )

        manuscript = await self.require_manuscript(
            document.manuscript_id,
            owner_id,
            lock=True
        )

        document = await self.require_document(
            document_id,
            owner_id,
            lock=True
        )

        self.check_version(document, version)

        revision = await self.repo.get_revision(
            document_id,
            revision_id
        )

        if not revision:
            raise HTTPException(
                status_code=404,
                detail="Revision not found."
            )

        backup = self.build_revision(
            document,
            "Before restoring previous version"
        )

        self.db.add(backup)

        document.title = revision.title
        document.content = revision.content
        document.word_count = count_words(revision.content)

        document.version += 1

        await self.touch_manuscript(manuscript)

        await self.db.commit()
        await self.db.refresh(document)

        return document