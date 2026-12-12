from typing import Annotated, Literal
from uuid import UUID

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    HttpUrl,
    field_validator,
    model_validator,
)


BoardKind = Literal["vision", "whiteboard"]
Coordinate = Annotated[float, Field(ge=-100_000, le=100_000, allow_inf_nan=False)]
Color = Annotated[str, Field(pattern=r"^#[0-9a-fA-F]{6}$")]
Point = tuple[Coordinate, Coordinate]


class BoardInputModel(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class ReferenceCard(BoardInputModel):
    id: UUID
    type: Literal["reference"]
    caption: str = Field(min_length=1, max_length=500)
    source_url: HttpUrl | None = None
    x: Coordinate
    y: Coordinate

    @field_validator("source_url")
    @classmethod
    def validate_source(cls, value):
        if value is not None and (
            value.scheme != "https"
            or value.username is not None
            or value.password is not None
        ):
            raise ValueError("Use an HTTPS source URL without credentials.")
        return value


class BoardText(BoardInputModel):
    id: UUID
    type: Literal["text"]
    text: str = Field(min_length=1, max_length=4_000)
    x: Coordinate
    y: Coordinate
    color: Color = "#35291f"


class PenStroke(BoardInputModel):
    id: UUID
    type: Literal["stroke"]
    color: Color
    width: float = Field(gt=0, le=50, allow_inf_nan=False)
    points: list[Point] = Field(min_length=1, max_length=3_000)


BoardItem = Annotated[
    ReferenceCard | BoardText | PenStroke,
    Field(discriminator="type"),
]


class BoardConnection(BoardInputModel):
    id: UUID
    source_id: UUID
    target_id: UUID


class BoardContent(BoardInputModel):
    items: list[BoardItem] = Field(max_length=500)
    connections: list[BoardConnection] = Field(max_length=1_000)

    @model_validator(mode="after")
    def validate_content(self):
        item_ids = {item.id for item in self.items}

        if len(item_ids) != len(self.items):
            raise ValueError("Board item IDs must be unique.")

        connection_ids = set()
        for connection in self.connections:
            if connection.id in connection_ids:
                raise ValueError("Connection IDs must be unique.")
            connection_ids.add(connection.id)

            if connection.source_id == connection.target_id:
                raise ValueError("A connection needs two different items.")

            if (
                connection.source_id not in item_ids
                or connection.target_id not in item_ids
            ):
                raise ValueError("A connection points to an item missing from the board.")

        point_count = sum(
            len(item.points) for item in self.items if isinstance(item, PenStroke)
        )
        if point_count > 50_000:
            raise ValueError("The board exceeds the total drawing-point limit.")

        return self


class BoardSave(BoardInputModel):
    version: int = Field(ge=0, strict=True)
    content: BoardContent


class BoardResponse(BaseModel):
    project_id: UUID
    kind: BoardKind
    version: int
    content: BoardContent