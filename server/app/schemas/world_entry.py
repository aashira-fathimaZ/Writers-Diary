from datetime import datetime
from typing import Annotated, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, model_validator


WorldEntryKind = Literal["character", "place", "group", "item", "lore"]
EntryName = Annotated[str, Field(min_length=1, max_length=255)]


class WorldEntryCreate(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    kind: WorldEntryKind
    name: EntryName
    summary: str | None = None
    notes: str | None = None


class WorldEntryUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    kind: WorldEntryKind | None = None
    name: EntryName | None = None
    summary: str | None = None
    notes: str | None = None

    @model_validator(mode="after")
    def validate_changes(self):
        if not self.model_fields_set:
            raise ValueError("Provide at least one field to update.")

        for field in ("kind", "name"):
            if field in self.model_fields_set and getattr(self, field) is None:
                raise ValueError(f"{field} cannot be null.")

        return self


class WorldEntryResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    project_id: UUID
    kind: WorldEntryKind
    name: str
    summary: str | None
    notes: str | None
    created_at: datetime
    updated_at: datetime