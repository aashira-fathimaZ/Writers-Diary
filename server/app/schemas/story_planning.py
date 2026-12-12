from datetime import datetime
from typing import Annotated, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, model_validator


Title = Annotated[str, Field(min_length=1, max_length=255)]
Body = Annotated[str, Field(min_length=1)]
ActLabel = Annotated[str, Field(max_length=100)]
TimeLabel = Annotated[str, Field(max_length=120)]


class InputModel(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class EventCreate(InputModel):
    title: Title
    description: str | None = None
    act_label: ActLabel | None = None
    time_label: TimeLabel | None = None


class EventUpdate(InputModel):
    title: Title | None = None
    description: str | None = None
    act_label: ActLabel | None = None
    time_label: TimeLabel | None = None

    @model_validator(mode="after")
    def check_patch(self):
        if not self.model_fields_set:
            raise ValueError("Provide at least one change.")
        if "title" in self.model_fields_set and self.title is None:
            raise ValueError("An event needs a title.")
        return self


class EventMove(InputModel):
    direction: Literal["up", "down"]


class IdeaCreate(InputModel):
    body: Body
    title: Title | None = None


class IdeaUpdate(InputModel):
    body: Body | None = None
    title: Title | None = None

    @model_validator(mode="after")
    def check_patch(self):
        if not self.model_fields_set:
            raise ValueError("Provide at least one change.")
        if "body" in self.model_fields_set and self.body is None:
            raise ValueError("An idea needs a body.")
        return self


class StoredItem(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    project_id: UUID
    created_at: datetime
    updated_at: datetime


class EventResponse(StoredItem):
    title: str
    description: str | None
    act_label: str | None
    time_label: str | None
    sort_order: int


class IdeaResponse(StoredItem):
    title: str | None
    body: str