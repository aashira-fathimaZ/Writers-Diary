from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    field_validator,
    model_validator,
)


DocumentType = Literal[
    "folder",
    "chapter",
    "scene",
    "document"
]


class DocumentCreate(BaseModel):
    model_config = ConfigDict(
        extra="forbid",
        str_strip_whitespace=True
    )

    title: str = Field(min_length=1, max_length=255)
    document_type: DocumentType = "chapter"
    parent_id: UUID | None = None
    sort_order: int = Field(default=0, ge=0)


class DocumentUpdate(BaseModel):
    model_config = ConfigDict(
        extra="forbid",
        str_strip_whitespace=True
    )

    title: str | None = Field(
        default=None,
        min_length=1,
        max_length=255
    )

    parent_id: UUID | None = None

    sort_order: int | None = Field(
        default=None,
        ge=0
    )

    @model_validator(mode="after")
    def validate_update(self):

        if not self.model_fields_set:
            raise ValueError("No changes provided.")

        for field in ("title", "sort_order"):
            if field in self.model_fields_set:
                if getattr(self, field) is None:
                    raise ValueError(f"{field} cannot be null.")

        return self


class ContentUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    content: dict
    version: int = Field(ge=1)

    @field_validator("content")
    @classmethod
    def validate_content(cls, value):

        if value.get("type") != "doc":
            raise ValueError("Invalid document format.")

        if not isinstance(value.get("content"), list):
            raise ValueError("Document content must be a list.")

        return value


class DocumentSummary(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    manuscript_id: UUID
    parent_id: UUID | None

    title: str
    document_type: str

    sort_order: int
    word_count: int
    version: int

    created_at: datetime
    updated_at: datetime


class DocumentResponse(DocumentSummary):
    content: dict


class RevisionCreate(BaseModel):
    model_config = ConfigDict(
        extra="forbid",
        str_strip_whitespace=True
    )

    label: str | None = Field(
        default=None,
        max_length=255
    )


class RevisionResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    document_id: UUID
    version: int
    title: str
    label: str | None
    created_at: datetime


class RestoreRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    version: int = Field(ge=1)