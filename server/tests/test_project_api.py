import uuid

import pytest
import pytest_asyncio


@pytest_asyncio.fixture
async def authenticated_client(client, credentials):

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

    return client


@pytest.mark.asyncio
async def test_unauthenticated_projects(client):

    response = await client.get("/api/v1/projects")

    assert response.status_code == 401


@pytest.mark.asyncio
async def test_project_crud(authenticated_client):

    client = authenticated_client

    project = {
        "title": "The Forgotten Crown",
        "description": "A kingdom lost to history.",
        "genre": "Fantasy"
    }

    # Create
    response = await client.post(
        "/api/v1/projects",
        json=project
    )

    assert response.status_code == 201

    project_id = response.json()["id"]

    profile = await client.get("/api/v1/auth/me")

    assert response.json()["owner_id"] == profile.json()["id"]

    # List
    response = await client.get("/api/v1/projects")

    assert response.status_code == 200
    assert len(response.json()) == 1

    # Retrieve
    response = await client.get(
        f"/api/v1/projects/{project_id}"
    )

    assert response.status_code == 200

    # Update
    response = await client.patch(
        f"/api/v1/projects/{project_id}",
        json={"title": "The Crown Remembers"}
    )

    assert response.status_code == 200
    assert response.json()["title"] == "The Crown Remembers"
    assert response.json()["genre"] == "Fantasy"
    assert response.json()["description"] == project["description"]

    # Delete
    response = await client.delete(
        f"/api/v1/projects/{project_id}"
    )

    assert response.status_code == 204

    # Confirm deletion
    response = await client.get(
        f"/api/v1/projects/{project_id}"
    )

    assert response.status_code == 404


@pytest.mark.asyncio
async def test_ownership_manipulation(authenticated_client):

    response = await authenticated_client.post(
        "/api/v1/projects",
        json={
            "title": "Unauthorized ownership",
            "owner_id": str(uuid.uuid4())
        }
    )

    assert response.status_code == 422


@pytest.mark.asyncio
async def test_cross_account_isolation(
    authenticated_client,
    second_client
):

    owner = authenticated_client

    response = await owner.post(
        "/api/v1/projects",
        json={"title": "Private Manuscript"}
    )

    assert response.status_code == 201

    project_id = response.json()["id"]

    second_credentials = {
        "email": f"{uuid.uuid4()}@example.com",
        "password": "SecondSecurePassword123!"
    }

    await second_client.post(
        "/api/v1/auth/register",
        json=second_credentials
    )

    login = await second_client.post(
        "/api/v1/auth/login",
        json=second_credentials
    )

    assert login.status_code == 200

    # Other user's project must remain invisible
    response = await second_client.get("/api/v1/projects")

    assert response.status_code == 200
    assert response.json() == []

    # Attempt to read
    response = await second_client.get(
        f"/api/v1/projects/{project_id}"
    )

    assert response.status_code == 404

    # Attempt to modify
    response = await second_client.patch(
        f"/api/v1/projects/{project_id}",
        json={"title": "Unauthorized change"}
    )

    assert response.status_code == 404

    # Attempt to delete
    response = await second_client.delete(
        f"/api/v1/projects/{project_id}"
    )

    assert response.status_code == 404

    # Confirm original project is intact
    response = await owner.get(
        f"/api/v1/projects/{project_id}"
    )

    assert response.status_code == 200
    assert response.json()["title"] == "Private Manuscript"


@pytest.mark.asyncio
async def test_empty_project_title(authenticated_client):

    response = await authenticated_client.post(
        "/api/v1/projects",
        json={"title": "   "}
    )

    assert response.status_code == 422


@pytest.mark.asyncio
async def test_partial_update_validation(authenticated_client):

    response = await authenticated_client.post(
        "/api/v1/projects",
        json={"title": "My Novel"}
    )

    project_id = response.json()["id"]

    response = await authenticated_client.patch(
        f"/api/v1/projects/{project_id}",
        json={}
    )

    assert response.status_code == 422


@pytest.mark.asyncio
async def test_untrusted_project_origin(authenticated_client):

    response = await authenticated_client.post(
        "/api/v1/projects",
        json={"title": "Untrusted request"},
        headers={
            "Origin": "https://untrusted.example"
        }
    )

    assert response.status_code == 403