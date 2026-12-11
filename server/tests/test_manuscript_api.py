import uuid

import pytest
import pytest_asyncio

from app.models import Document


pytestmark = pytest.mark.asyncio


@pytest_asyncio.fixture
async def project_id(client, credentials):

    registration = await client.post(
        "/api/v1/auth/register",
        json=credentials
    )

    assert registration.status_code == 201

    login = await client.post(
        "/api/v1/auth/login",
        json=credentials
    )

    assert login.status_code == 200

    project = await client.post(
        "/api/v1/projects",
        json={"title": "Test Novel"}
    )

    assert project.status_code == 201

    return project.json()["id"]


async def test_manuscript_crud(client, project_id):

    url = f"/api/v1/projects/{project_id}/manuscripts"

    response = await client.post(
        url,
        json={"title": "Draft 1"}
    )

    assert response.status_code == 201

    manuscript_id = response.json()["id"]

    assert response.json()["project_id"] == project_id

    response = await client.get(url)

    assert response.status_code == 200
    assert len(response.json()) == 1

    draft_url = f"/api/v1/manuscripts/{manuscript_id}"

    response = await client.get(draft_url)

    assert response.status_code == 200

    response = await client.patch(
        draft_url,
        json={"title": "Updated Draft"}
    )

    assert response.status_code == 200
    assert response.json()["title"] == "Updated Draft"

    response = await client.delete(draft_url)

    assert response.status_code == 204

    response = await client.get(draft_url)

    assert response.status_code == 404


async def test_multiple_drafts(client, project_id):

    url = f"/api/v1/projects/{project_id}/manuscripts"

    first = await client.post(
        url,
        json={"title": "Draft 1"}
    )

    second = await client.post(
        url,
        json={"title": "Draft 2"}
    )

    assert first.status_code == 201
    assert second.status_code == 201

    assert first.json()["id"] != second.json()["id"]

    response = await client.get(url)

    assert len(response.json()) == 2


async def test_invalid_manuscript_title(client, project_id):

    response = await client.post(
        f"/api/v1/projects/{project_id}/manuscripts",
        json={"title": "   "}
    )

    assert response.status_code == 422


async def test_unauthenticated_manuscript_access(client):

    response = await client.get(
        f"/api/v1/manuscripts/{uuid.uuid4()}"
    )

    assert response.status_code == 401


async def test_cross_account_manuscript_access(
    client,
    second_client,
    project_id
):

    url = f"/api/v1/projects/{project_id}/manuscripts"

    created = await client.post(
        url,
        json={"title": "Private Draft"}
    )

    assert created.status_code == 201

    manuscript_id = created.json()["id"]

    credentials = {
        "email": f"{uuid.uuid4()}@example.com",
        "password": "AnotherSecurePassword123!"
    }

    await second_client.post(
        "/api/v1/auth/register",
        json=credentials
    )

    login = await second_client.post(
        "/api/v1/auth/login",
        json=credentials
    )

    assert login.status_code == 200

    draft_url = f"/api/v1/manuscripts/{manuscript_id}"

    assert (await second_client.get(url)).status_code == 404

    assert (
        await second_client.post(
            url,
            json={"title": "Unauthorized"}
        )
    ).status_code == 404

    assert (
        await second_client.get(draft_url)
    ).status_code == 404

    assert (
        await second_client.patch(
            draft_url,
            json={"title": "Unauthorized"}
        )
    ).status_code == 404

    assert (
        await second_client.delete(draft_url)
    ).status_code == 404

    original = await client.get(draft_url)

    assert original.json()["title"] == "Private Draft"


async def test_nonempty_manuscript_protected(
    client,
    project_id,
    api_db
):

    response = await client.post(
        f"/api/v1/projects/{project_id}/manuscripts",
        json={"title": "Protected Draft"}
    )

    manuscript_id = uuid.UUID(response.json()["id"])

    await api_db.execute(
        Document.__table__.insert().values(
            manuscript_id=manuscript_id,
            title="Chapter 1"
        )
    )

    response = await client.delete(
        f"/api/v1/manuscripts/{manuscript_id}"
    )

    assert response.status_code == 409