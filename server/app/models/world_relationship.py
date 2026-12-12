import uuid
from datetime import datetime, timezone

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    ForeignKeyConstraint,
    Index,
    String,
    UniqueConstraint,
)
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base


class WorldRelationship(Base):
    __tablename__ = "world_relationships"

    __table_args__ = (
        ForeignKeyConstraint(
            ["project_id", "source_entry_id"],
            ["world_entries.project_id", "world_entries.id"],
            name="fk_world_relationships_source",
            ondelete="CASCADE",
        ),
        ForeignKeyConstraint(
            ["project_id", "target_entry_id"],
            ["world_entries.project_id", "world_entries.id"],
            name="fk_world_relationships_target",
            ondelete="CASCADE",
        ),
        CheckConstraint(
            "source_entry_id <> target_entry_id",
            name="ck_world_relationships_distinct_entries",
        ),
        CheckConstraint(
            "kind IN ('general', 'parent_of')",
            name="ck_world_relationships_kind",
        ),
        CheckConstraint(
            "length(trim(label)) > 0",
            name="ck_world_relationships_label_nonblank",
        ),
        UniqueConstraint(
            "project_id",
            "source_entry_id",
            "target_entry_id",
            "kind",
            "label",
            name="uq_world_relationships_edge",
        ),
        Index(
            "ix_world_relationships_project_target",
            "project_id",
            "target_entry_id",
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
    )

    project_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        nullable=False,
    )

    source_entry_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        nullable=False,
    )

    target_entry_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        nullable=False,
    )

    kind: Mapped[str] = mapped_column(String(20), nullable=False)
    label: Mapped[str] = mapped_column(String(100), nullable=False)

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        nullable=False,
    )