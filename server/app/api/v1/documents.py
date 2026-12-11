from uuid import UUID

from fastapi import APIRouter, Depends, Response
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.dependencies import (
    get_current_user,
    require_trusted_origin,
)

from app.db.session import get_db
from app.models import User

from app.repositories.document_repository import (
    DocumentRepository
)

from app.services.document_service import (
    DocumentService
)

from app.schemas.document import (
    DocumentCreate,
    DocumentUpdate,
    DocumentResponse,
    DocumentSummary,
    ContentUpdate,
    RevisionCreate,
    RevisionResponse,
    RestoreRequest,
)


router = APIRouter(tags=["Documents"])

trusted = [Depends(require_trusted_origin)]


def get_document_service(
    db: AsyncSession = Depends(get_db)
):

    return DocumentService(
        DocumentRepository(db)
    )


@router.post(
    "/manuscripts/{manuscript_id}/documents",
    response_model=DocumentResponse,
    status_code=201,
    dependencies=trusted
)
async def create_document(
    manuscript_id: UUID,
    data: DocumentCreate,
    user: User = Depends(get_current_user),
    service: DocumentService = Depends(get_document_service)
):

    return await service.create_document(
        manuscript_id,
        user.id,
        data
    )


@router.get(
    "/manuscripts/{manuscript_id}/documents",
    response_model=list[DocumentSummary]
)
async def list_documents(
    manuscript_id: UUID,
    user: User = Depends(get_current_user),
    service: DocumentService = Depends(get_document_service)
):

    return await service.list_documents(
        manuscript_id,
        user.id
    )


@router.get(
    "/documents/{document_id}",
    response_model=DocumentResponse
)
async def get_document(
    document_id: UUID,
    user: User = Depends(get_current_user),
    service: DocumentService = Depends(get_document_service)
):

    return await service.require_document(
        document_id,
        user.id
    )


@router.patch(
    "/documents/{document_id}",
    response_model=DocumentResponse,
    dependencies=trusted
)
async def update_document(
    document_id: UUID,
    data: DocumentUpdate,
    user: User = Depends(get_current_user),
    service: DocumentService = Depends(get_document_service)
):

    return await service.update_document(
        document_id,
        user.id,
        data
    )


@router.put(
    "/documents/{document_id}/content",
    response_model=DocumentResponse,
    dependencies=trusted
)
async def save_content(
    document_id: UUID,
    data: ContentUpdate,
    user: User = Depends(get_current_user),
    service: DocumentService = Depends(get_document_service)
):

    return await service.save_content(
        document_id,
        user.id,
        data
    )


@router.delete(
    "/documents/{document_id}",
    status_code=204,
    dependencies=trusted
)
async def delete_document(
    document_id: UUID,
    user: User = Depends(get_current_user),
    service: DocumentService = Depends(get_document_service)
):

    await service.delete_document(
        document_id,
        user.id
    )

    return Response(status_code=204)


@router.post(
    "/documents/{document_id}/revisions",
    response_model=RevisionResponse,
    status_code=201,
    dependencies=trusted
)
async def create_revision(
    document_id: UUID,
    data: RevisionCreate,
    user: User = Depends(get_current_user),
    service: DocumentService = Depends(get_document_service)
):

    return await service.create_revision(
        document_id,
        user.id,
        data
    )


@router.get(
    "/documents/{document_id}/revisions",
    response_model=list[RevisionResponse]
)
async def list_revisions(
    document_id: UUID,
    user: User = Depends(get_current_user),
    service: DocumentService = Depends(get_document_service)
):

    return await service.list_revisions(
        document_id,
        user.id
    )


@router.post(
    "/documents/{document_id}/revisions/{revision_id}/restore",
    response_model=DocumentResponse,
    dependencies=trusted
)
async def restore_revision(
    document_id: UUID,
    revision_id: UUID,
    data: RestoreRequest,
    user: User = Depends(get_current_user),
    service: DocumentService = Depends(get_document_service)
):

    return await service.restore_revision(
        document_id,
        revision_id,
        user.id,
        data.version
    )