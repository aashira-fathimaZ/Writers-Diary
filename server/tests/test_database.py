import uuid

import pytest
import pytest_asyncio

from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession, create_async_engine
from sqlalchemy.pool import NullPool

from app.core.config import settings
from app.models import User, Project, Manuscript, Document, Revision

from sqlalchemy import select

from app.models import WorldEntry, WorldRelationship

@pytest_asyncio.fixture
async def db():
    engine = create_async_engine(
        settings.DATABASE_URL,
        poolclass=NullPool
    )

    try:
        async with engine.connect() as connection:
            transaction = await connection.begin()

            async with AsyncSession(bind=connection) as session:
                try:
                    yield session
                finally:
                    await session.close()

                    if transaction.is_active:
                        await transaction.rollback()
    finally:
        await engine.dispose()


@pytest.mark.asyncio
async def test_complete_writing_workflow(db):

    # Create a user
    user = User(
        email=f"{uuid.uuid4()}@example.com"
    )

    db.add(user)
    await db.flush()

    # Create a project
    project = Project(
        owner_id=user.id,
        title="The Forgotten Crown",
        genre="Fantasy"
    )

    db.add(project)
    await db.flush()

    # Create a manuscript
    manuscript = Manuscript(
        project_id=project.id,
        title="Draft 1"
    )

    db.add(manuscript)
    await db.flush()

    # Create a chapter
    chapter = Document(
        manuscript_id=manuscript.id,
        title="Chapter 1",
        document_type="chapter"
    )

    db.add(chapter)
    await db.flush()

    # Create a scene
    scene = Document(
        manuscript_id=manuscript.id,
        parent_id=chapter.id,
        title="The Arrival",
        document_type="scene",
        content={
            "type": "doc",
            "content": [
                {
                    "type": "paragraph",
                    "content": [
                        {
                            "type": "text",
                            "text": "The kingdom had fallen.",
                            "marks": [{"type": "bold"}]
                        }
                    ]
                }
            ]
        },
        word_count=4
    )

    db.add(scene)
    await db.flush()

    # Create a revision
    revision = Revision(
        document_id=scene.id,
        version=scene.version,
        title=scene.title,
        content=scene.content,
        label="Original version"
    )

    db.add(revision)
    await db.flush()

    # Read the stored records back from PostgreSQL
    await db.refresh(project)
    await db.refresh(manuscript)
    await db.refresh(scene)
    await db.refresh(revision)

    assert project.owner_id == user.id
    assert manuscript.project_id == project.id
    assert scene.parent_id == chapter.id
    assert scene.word_count == 4
    assert scene.version == 1
    assert revision.document_id == scene.id
    assert revision.content == scene.content

    text = scene.content["content"][0]["content"][0]

    assert text["text"] == "The kingdom had fallen."
    assert text["marks"][0]["type"] == "bold"


@pytest.mark.asyncio
async def test_cross_manuscript_parent_rejected(db):

    user = User(
        email=f"{uuid.uuid4()}@example.com"
    )

    db.add(user)
    await db.flush()

    project = Project(
        owner_id=user.id,
        title="Test Project"
    )

    db.add(project)
    await db.flush()

    draft_one = Manuscript(
        project_id=project.id,
        title="Draft 1"
    )

    draft_two = Manuscript(
        project_id=project.id,
        title="Draft 2"
    )

    db.add_all([draft_one, draft_two])
    await db.flush()

    chapter = Document(
        manuscript_id=draft_one.id,
        title="Chapter 1"
    )

    db.add(chapter)
    await db.flush()

    invalid_scene = Document(
        manuscript_id=draft_two.id,
        parent_id=chapter.id,
        title="Invalid Scene",
        document_type="scene"
    )

    db.add(invalid_scene)

    with pytest.raises(IntegrityError) as error:
        await db.flush()

    assert "fk_document_parent" in str(error.value)

@pytest.mark.asyncio
async def test_world_entries_belong_to_their_project(db):
    writer = User(email=f"{uuid.uuid4()}@example.com")
    db.add(writer)
    await db.flush()

    crown = Project(owner_id=writer.id, title="The Forgotten Crown")
    sea = Project(owner_id=writer.id, title="The Glass Sea")
    db.add_all([crown, sea])
    await db.flush()

    mira = WorldEntry(
        project_id=crown.id,
        kind="character",
        name="Mira",
        summary="A royal courier.",
        notes="She recognizes every seal in the kingdom.",
    )
    westmere = WorldEntry(
        project_id=crown.id,
        kind="place",
        name="Westmere",
    )
    other_mira = WorldEntry(
        project_id=sea.id,
        kind="character",
        name="Mira",
        summary="A lighthouse keeper.",
    )
    db.add_all([mira, westmere, other_mira])
    await db.flush()

    crown_entries = (
        await db.scalars(
            select(WorldEntry)
            .where(WorldEntry.project_id == crown.id)
            .order_by(WorldEntry.name)
        )
    ).all()

    assert [(entry.name, entry.kind) for entry in crown_entries] == [
        ("Mira", "character"),
        ("Westmere", "place"),
    ]
    assert other_mira.id not in {entry.id for entry in crown_entries}

    mira.notes = "She has started breaking the seals."
    await db.flush()
    await db.refresh(mira)

    assert mira.notes == "She has started breaking the seals."
    assert mira.created_at is not None
    assert mira.updated_at is not None


@pytest.mark.asyncio
@pytest.mark.parametrize(
    ("kind", "name", "constraint"),
    [
        ("unknown", "Mira", "ck_world_entries_kind"),
        ("character", "   ", "ck_world_entries_name_nonblank"),
    ],
)
async def test_invalid_world_entry_is_rejected(db, kind, name, constraint):
    writer = User(email=f"{uuid.uuid4()}@example.com")
    db.add(writer)
    await db.flush()

    project = Project(owner_id=writer.id, title="World entry checks")
    db.add(project)
    await db.flush()

    with pytest.raises(IntegrityError) as caught:
        async with db.begin_nested():
            db.add(WorldEntry(project_id=project.id, kind=kind, name=name))
            await db.flush()

    assert constraint in str(caught.value.orig)

async def make_relationship_entries(db):
    writer = User(email=f"{uuid.uuid4()}@example.com")
    db.add(writer)
    await db.flush()

    crown = Project(owner_id=writer.id, title="The Forgotten Crown")
    sea = Project(owner_id=writer.id, title="The Glass Sea")
    db.add_all([crown, sea])
    await db.flush()

    mira = WorldEntry(project_id=crown.id, kind="character", name="Mira")
    westmere = WorldEntry(project_id=crown.id, kind="place", name="Westmere")
    harbor = WorldEntry(project_id=sea.id, kind="place", name="Harbor")
    db.add_all([mira, westmere, harbor])
    await db.flush()

    return crown, mira, westmere, harbor


@pytest.mark.asyncio
async def test_world_relationship_persists_and_cleans_up(db):
    crown, mira, westmere, _ = await make_relationship_entries(db)

    edge = WorldRelationship(
        project_id=crown.id,
        source_entry_id=mira.id,
        target_entry_id=westmere.id,
        kind="general",
        label="lives in",
    )
    db.add(edge)
    await db.flush()

    edge_id = edge.id
    found = await db.scalar(
        select(WorldRelationship).where(WorldRelationship.id == edge_id)
    )
    assert found.source_entry_id == mira.id
    assert found.target_entry_id == westmere.id
    assert found.label == "lives in"

    # Removing the place cleans up its incoming edge and preserves Mira.
    await db.delete(westmere)
    await db.flush()

    remaining_edge = await db.scalar(
        select(WorldRelationship.id).where(WorldRelationship.id == edge_id)
    )
    remaining_mira = await db.scalar(
        select(WorldEntry.id).where(WorldEntry.id == mira.id)
    )

    assert remaining_edge is None
    assert remaining_mira == mira.id


@pytest.mark.asyncio
@pytest.mark.parametrize(
    ("case", "constraint"),
    [
        ("foreign_source", "fk_world_relationships_source"),
        ("foreign_target", "fk_world_relationships_target"),
        ("self_link", "ck_world_relationships_distinct_entries"),
        ("duplicate", "uq_world_relationships_edge"),
    ],
)
async def test_invalid_world_relationship_rejected(db, case, constraint):
    crown, mira, westmere, harbor = await make_relationship_entries(db)

    data = {
        "project_id": crown.id,
        "source_entry_id": mira.id,
        "target_entry_id": westmere.id,
        "kind": "general",
        "label": "lives in",
    }

    if case == "foreign_source":
        data["source_entry_id"] = harbor.id
    elif case == "foreign_target":
        data["target_entry_id"] = harbor.id
    elif case == "self_link":
        data["target_entry_id"] = mira.id
    elif case == "duplicate":
        db.add(WorldRelationship(**data))
        await db.flush()

    with pytest.raises(IntegrityError) as caught:
        async with db.begin_nested():
            db.add(WorldRelationship(**data))
            await db.flush()

    assert constraint in str(caught.value.orig)