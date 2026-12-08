import uuid
from datetime import datetime, timezone

from sqlalchemy import (
    String,
    DateTime,
    Integer,
    ForeignKey,
    ForeignKeyConstraint,
    UniqueConstraint,
    CheckConstraint,
    Index,
)
from sqlalchemy.dialects.postgresql import UUID, JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base


class Document(Base):
    __tablename__ = "documents"

    __table_args__ = (
        UniqueConstraint(
            "manuscript_id", "id",
            name="uq_document_manuscript_id"
        ),
        ForeignKeyConstraint(
            ["manuscript_id", "parent_id"],
            ["documents.manuscript_id", "documents.id"],
            name="fk_document_parent",
            ondelete="RESTRICT"
        ),
        CheckConstraint(
            "parent_id IS NULL OR parent_id <> id",
            name="ck_document_not_own_parent"
        ),
        CheckConstraint(
            "document_type IN ('folder', 'chapter', 'scene', 'document')",
            name="ck_document_type"
        ),
        CheckConstraint(
            "version >= 1",
            name="ck_document_version"
        ),
        Index(
            "ix_document_tree",
            "manuscript_id", "parent_id", "sort_order"
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4
    )

    manuscript_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("manuscripts.id", ondelete="RESTRICT"),
        nullable=False
    )

    parent_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        nullable=True
    )

    title: Mapped[str] = mapped_column(
        String(255),
        nullable=False
    )

    document_type: Mapped[str] = mapped_column(
        String(30),
        default="chapter",
        nullable=False
    )

    content: Mapped[dict] = mapped_column(
        JSONB,
        default=lambda: {
            "type": "doc",
            "content": [{"type": "paragraph"}]
        },
        nullable=False
    )

    sort_order: Mapped[int] = mapped_column(
        Integer,
        default=0,
        nullable=False
    )

    word_count: Mapped[int] = mapped_column(
        Integer,
        default=0,
        nullable=False
    )

    version: Mapped[int] = mapped_column(
        Integer,
        default=1,
        nullable=False
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc)
    )

    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc)
    )