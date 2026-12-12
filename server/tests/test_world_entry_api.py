from uuid import uuid4

import pytest


pytestmark = pytest.mark.asyncio
PROJECTS = "/api/v1/projects"


async def sign_in(client, credentials):
    registered = await client.post("/api/v1/auth/register", json=credentials)
    assert registered.status_code == 201, registered.text

    logged_in = await client.post("/api/v1/auth/login", json=credentials)
    assert logged_in.status_code == 200, logged_in.text


async def new_project(client, title):
    result = await client.post(PROJECTS, json={"title": title})
    assert result.status_code == 201, result.text
    return result.json()["id"]


async def test_world_entry_crud_and_filter(client, credentials):
    await sign_in(client, credentials)
    project_id = await new_project(client, "The Forgotten Crown")
    url = f"{PROJECTS}/{project_id}/world-entries"

    result = await client.post(
        url,
        json={"kind": "character", "name": " Mira ", "summary": "Royal courier"},
    )
    assert result.status_code == 201, result.text
    mira = result.json()
    assert mira["name"] == "Mira"
    assert mira["project_id"] == project_id
    item = f"{url}/{mira['id']}"

    place = await client.post(url, json={"kind": "place", "name": "Westmere"})
    assert place.status_code == 201

    listing = await client.get(url, params={"kind": "character"})
    assert listing.status_code == 200
    assert [entry["id"] for entry in listing.json()] == [mira["id"]]

    updated = await client.patch(item, json={"notes": "Recognizes every seal."})
    assert updated.status_code == 200
    assert updated.json()["summary"] == "Royal courier"
    assert updated.json()["notes"] == "Recognizes every seal."

    cleared = await client.patch(item, json={"notes": None})
    assert cleared.status_code == 200
    fetched = await client.get(item)
    assert fetched.status_code == 200
    assert fetched.json()["notes"] is None

    deleted = await client.delete(item)
    assert deleted.status_code == 204
    assert deleted.content == b""
    assert (await client.get(item)).status_code == 404


async def test_world_entry_account_and_project_isolation(
    client, second_client, credentials
):
    await sign_in(client, credentials)
    first = await new_project(client, "First story")
    other = await new_project(client, "Another story by the same writer")
    url = f"{PROJECTS}/{first}/world-entries"

    result = await client.post(url, json={"kind": "character", "name": "Mira"})
    assert result.status_code == 201
    entry_id = result.json()["id"]
    item = f"{url}/{entry_id}"

    wrong_project = f"{PROJECTS}/{other}/world-entries"
    own_empty_list = await client.get(wrong_project)
    assert own_empty_list.status_code == 200
    assert own_empty_list.json() == []
    assert (await client.get(f"{wrong_project}/{entry_id}")).status_code == 404

    await sign_in(
        second_client,
        {**credentials, "email": f"{uuid4()}@example.com"},
    )

    assert (await second_client.get(url)).status_code == 404
    assert (await second_client.get(item)).status_code == 404
    assert (await second_client.post(
        url, json={"kind": "place", "name": "Foreign place"}
    )).status_code == 404
    assert (await second_client.patch(
        item, json={"name": "Changed"}
    )).status_code == 404
    assert (await second_client.delete(item)).status_code == 404

    original = await client.get(item)
    assert original.status_code == 200
    assert original.json()["name"] == "Mira"


async def test_world_entry_validation_and_origin(client, credentials):
    await sign_in(client, credentials)
    project_id = await new_project(client, "Validation story")
    url = f"{PROJECTS}/{project_id}/world-entries"

    for payload in (
        {"kind": "unknown", "name": "Mira"},
        {"kind": "character", "name": "   "},
        {"kind": "character", "name": "Mira", "project_id": project_id},
    ):
        assert (await client.post(url, json=payload)).status_code == 422

    valid = {"kind": "character", "name": "Mira"}
    blocked = await client.post(
        url, json=valid, headers={"Origin": "https://untrusted.example"}
    )
    assert blocked.status_code == 403

    created = await client.post(url, json=valid)
    assert created.status_code == 201
    item = f"{url}/{created.json()['id']}"

    for patch in ({}, {"name": None}, {"kind": None}, {"name": "  "}):
        assert (await client.patch(item, json=patch)).status_code == 422


async def test_logged_out_world_entries(client):
    url = f"{PROJECTS}/{uuid4()}/world-entries"
    assert (await client.get(url)).status_code == 401
    assert (await client.post(
        url, json={"kind": "character", "name": "Mira"}
    )).status_code == 401