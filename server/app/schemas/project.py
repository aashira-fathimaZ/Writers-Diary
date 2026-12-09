import uuid
from datetime import datetime

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    model_validator,
)


class ProjectCreate(BaseModel):
    model_config = ConfigDict(
        extra="forbid",
        str_strip_whitespace=True
    )

    title: str = Field(min_length=1, max_length=255)

    description: str | None = Field(
        default=None,
        max_length=10000
    )

    genre: str | None = Field(
        default=None,
        max_length=100
    )

    cover_id: int = Field(
        default=0,
        ge=0,
        le=5
    )


class ProjectUpdate(BaseModel):
    model_config = ConfigDict(
        extra="forbid",
        str_strip_whitespace=True
    )

    title: str | None = Field(
        default=None,
        min_length=1,
        max_length=255
    )

    description: str | None = Field(
        default=None,
        max_length=10000
    )

    genre: str | None = Field(
        default=None,
        max_length=100
    )

    cover_id: int | None = Field(
        default=None,
        ge=0,
        le=5
    )

    @model_validator(mode="after")
    def validate_update(self):

        if not self.model_fields_set:
            raise ValueError(
                "Provide at least one field to update."
            )

        if "title" in self.model_fields_set and self.title is None:
            raise ValueError(
                "Project title cannot be null."
            )

        if "cover_id" in self.model_fields_set and self.cover_id is None:
            raise ValueError(
                "Project cover cannot be null."
            )

        return self


class ProjectResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    owner_id: uuid.UUID

    title: str
    description: str | None
    genre: str | None

    cover_id: int

    created_at: datetime
    updated_at: datetime