import uuid

import pytest
import pytest_asyncio

from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession, create_async_engine
from sqlalchemy.pool import NullPool

from app.core.config import settings
from app.models import User, Project, Manuscript, Document, Revision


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