from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, model_validator


RelationshipKind = Literal["general", "parent_of"]


class RelationshipInput(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    source_entry_id: UUID
    target_entry_id: UUID
    kind: RelationshipKind = "general"
    label: str | None = Field(default=None, max_length=100)

    @model_validator(mode="after")
    def validate_relationship(self):
        if self.source_entry_id == self.target_entry_id:
            raise ValueError("Choose two different entries.")

        if self.kind == "general" and not self.label:
            raise ValueError("A general relationship needs a label.")

        if self.kind == "parent_of" and self.label not in (None, "parent of"):
            raise ValueError("Use 'parent of' for a family relationship.")

        return self

    def stored_label(self) -> str:
        if self.kind == "parent_of":
            return "parent of"

        assert self.label is not None
        return self.label


class RelationshipResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    project_id: UUID
    source_entry_id: UUID
    target_entry_id: UUID
    kind: RelationshipKind
    label: str
    created_at: datetime