from urllib.parse import quote
from uuid import UUID

from fastapi import APIRouter, Depends, Response
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.dependencies import get_current_user
from app.db.session import get_db
from app.models import User
from app.services.manuscript_export_service import (
    export_manuscript_text,
    load_manuscript_export,
)

from fastapi.responses import HTMLResponse
from app.services.manuscript_print import render_manuscript_print

router = APIRouter(tags=["Manuscript exports"])


@router.get("/manuscripts/{manuscript_id}/export/txt", response_class=Response)
async def download_txt(
    manuscript_id: UUID,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    title, text = await export_manuscript_text(db, manuscript_id, user.id)

    # Keep Unicode titles while removing path separators and characters
    # that cause problems in Windows filenames.
    safe_title = "".join(
        char if char.isprintable() and char not in '<>:"/\\|?*' else "_"
        for char in title
    ).strip(" .")[:80] or "Draft"

    filename = f"Manuscript - {safe_title}.txt"

    return Response(
        content=text.encode("utf-8"),
        media_type="text/plain; charset=utf-8",
        headers={
            "Content-Disposition": (
                "attachment; filename=\"manuscript.txt\"; "
                f"filename*=UTF-8''{quote(filename, safe='')}"
            ),
            "Cache-Control": "private, no-store",
        },
    )
@router.get("/manuscripts/{manuscript_id}/export/content")
async def get_export_content(
    manuscript_id: UUID,
    response: Response,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    title, documents = await load_manuscript_export(
        db, manuscript_id, user.id
    )

    response.headers["Cache-Control"] = "private, no-store"

    return {
        "title": title,
        "documents": [
            {
                "title": document.title,
                "document_type": document.document_type,
                "content": document.content,
            }
            for document in documents
        ],
    }

@router.get("/manuscripts/{manuscript_id}/export/print", response_class=HTMLResponse)
async def print_manuscript(
    manuscript_id: UUID,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    title, documents = await load_manuscript_export(
        db, manuscript_id, user.id
    )

    return HTMLResponse(
        content=render_manuscript_print(title, documents),
        headers={
            "Cache-Control": "private, no-store",
            "Referrer-Policy": "no-referrer",
            "Content-Security-Policy": (
                "default-src 'none'; style-src 'unsafe-inline'; "
                "base-uri 'none'; frame-ancestors 'none'"
            ),
        },
    )