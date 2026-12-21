from collections import defaultdict
from uuid import UUID

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Document, Manuscript, Project


def plain_text(node: dict) -> str:
    """Render the Tiptap nodes used by the manuscript editor."""
    kind = node.get("type")
    children = node.get("content") or []

    if kind == "text":
        return node.get("text", "")

    if kind == "hardBreak":
        return "\n"

    if kind == "horizontalRule":
        return "---"

    if kind in {"paragraph", "heading", "codeBlock"}:
        # Adjacent text nodes can be fragments of one word with different marks.
        return "".join(plain_text(child) for child in children)

    if kind in {"bulletList", "orderedList"}:
        lines = []
        start = (node.get("attrs") or {}).get("start", 1)
        for index, child in enumerate(children):
            prefix = "- " if kind == "bulletList" else f"{start + index}. "
            text = plain_text(child)
            lines.append(prefix + text.replace("\n", "\n" + " " * len(prefix)))
        return "\n".join(lines)

    if kind == "blockquote":
        text = "\n\n".join(plain_text(child) for child in children)
        return "\n".join(f"> {line}" if line else ">" for line in text.split("\n"))

    separator = "\n" if kind == "listItem" else "\n\n"
    return separator.join(plain_text(child) for child in children)


async def load_manuscript_export(
    db: AsyncSession,
    manuscript_id: UUID,
    owner_id: UUID,
) -> tuple[str, list[Document]]:
    """Load one owner's saved draft in manuscript outline order."""
    statement = (
        select(Manuscript.title, Document)
        .select_from(Manuscript)
        .join(Project, Project.id == Manuscript.project_id)
        .outerjoin(Document, Document.manuscript_id == Manuscript.id)
        .where(
            Manuscript.id == manuscript_id,
            Project.owner_id == owner_id,
        )
        .order_by(Document.sort_order, Document.created_at, Document.id)
    )
    rows = (await db.execute(statement)).all()

    if not rows:
        raise HTTPException(404, "Manuscript not found.")

    title = rows[0][0]
    children = defaultdict(list)

    for _, document in rows:
        if document is not None:
            children[document.parent_id].append(document)

    ordered_documents = []
    pending = list(reversed(children[None]))

    while pending:
        document = pending.pop()
        ordered_documents.append(document)
        pending.extend(reversed(children[document.id]))

    return title, ordered_documents


async def export_manuscript_text(
    db: AsyncSession,
    manuscript_id: UUID,
    owner_id: UUID,
) -> tuple[str, str]:
    title, documents = await load_manuscript_export(
        db, manuscript_id, owner_id
    )
    sections = [title]

    for document in documents:
        sections.append(document.title)

        if document.document_type != "folder":
            text = plain_text(document.content).strip("\n")
            if text:
                sections.append(text)

    return title, "\n\n".join(sections) + "\n"