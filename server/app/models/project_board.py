import uuid
from datetime import datetime, timezone

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Integer, String, UniqueConstraint
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base


def empty_board_content() -> dict:
    return {"items": [], "connections": []}


class ProjectBoard(Base):
    __tablename__ = "project_boards"

    __table_args__ = (
        UniqueConstraint(
            "project_id",
            "kind",
            name="uq_project_boards_project_kind",
        ),
        CheckConstraint(
            "kind IN ('vision', 'whiteboard')",
            name="ck_project_boards_kind",
        ),
        CheckConstraint(
            "version >= 1",
            name="ck_project_boards_version",
        ),
        CheckConstraint(
            """
            jsonb_typeof(content) = 'object'
            AND content ? 'items'
            AND jsonb_typeof(content -> 'items') = 'array'
            AND content ? 'connections'
            AND jsonb_typeof(content -> 'connections') = 'array'
            """,
            name="ck_project_boards_content_shape",
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
    )

    project_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("projects.id", ondelete="RESTRICT"),
        nullable=False,
    )

    kind: Mapped[str] = mapped_column(String(20), nullable=False)

    content: Mapped[dict] = mapped_column(
        JSONB,
        nullable=False,
        default=empty_board_content,
    )

    version: Mapped[int] = mapped_column(
        Integer,
        nullable=False,
        default=1,
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
    )

    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
    )