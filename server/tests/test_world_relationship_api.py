from uuid import uuid4

import pytest


pytestmark = pytest.mark.asyncio
PROJECTS = "/api/v1/projects"


async def login(client, credentials):
    registered = await client.post("/api/v1/auth/register", json=credentials)
    assert registered.status_code == 201, registered.text
    logged_in = await client.post("/api/v1/auth/login", json=credentials)
    assert logged_in.status_code == 200, logged_in.text


async def project(client, title):
    result = await client.post(PROJECTS, json={"title": title})
    assert result.status_code == 201, result.text
    return f"{PROJECTS}/{result.json()['id']}"


async def entry(client, base, name, kind="character"):
    result = await client.post(
        f"{base}/world-entries", json={"kind": kind, "name": name}
    )
    assert result.status_code == 201, result.text
    return result.json()["id"]


def family(parent, child):
    return {"source_entry_id": parent, "target_entry_id": child, "kind": "parent_of"}


async def test_general_relationship_crud(client, credentials):
    await login(client, credentials)
    base = await project(client, "The Forgotten Crown")
    mira = await entry(client, base, "Mira")
    westmere = await entry(client, base, "Westmere", "place")
    url = f"{base}/world-relationships"
    body = {"source_entry_id": mira, "target_entry_id": westmere, "label": "lives in"}

    created = await client.post(url, json=body)
    assert created.status_code == 201, created.text
    edge_id = created.json()["id"]
    item = f"{url}/{edge_id}"

    assert (await client.post(url, json=body)).status_code == 409

    updated = await client.put(item, json={**body, "label": "governs"})
    assert updated.status_code == 200
    assert updated.json()["id"] == edge_id
    assert updated.json()["label"] == "governs"

    listing = await client.get(url)
    assert listing.status_code == 200
    assert [edge["id"] for edge in listing.json()] == [edge_id]

    assert (await client.delete(item)).status_code == 204
    assert (await client.get(url)).json() == []
    for endpoint in (mira, westmere):
        assert (await client.get(f"{base}/world-entries/{endpoint}")).status_code == 200


async def test_family_rules(client, credentials):
    await login(client, credentials)
    base = await project(client, "Family tree")
    elara = await entry(client, base, "Elara")
    mira = await entry(client, base, "Mira")
    ren = await entry(client, base, "Ren")
    tower = await entry(client, base, "Tower", "place")
    url = f"{base}/world-relationships"

    first = await client.post(url, json=family(elara, mira))
    assert first.status_code == 201
    assert first.json()["label"] == "parent of"
    assert (await client.post(url, json=family(mira, ren))).status_code == 201

    assert (await client.post(url, json=family(ren, elara))).status_code == 409
    assert (await client.post(url, json=family(mira, mira))).status_code == 422
    assert (await client.post(url, json=family(mira, tower))).status_code == 422

    changed = await client.patch(
        f"{base}/world-entries/{mira}", json={"kind": "place"}
    )
    assert changed.status_code == 409

    # Replacing an edge with its existing value is valid.
    same = await client.put(f"{url}/{first.json()['id']}", json=family(elara, mira))
    assert same.status_code == 200


async def test_relationship_project_and_account_isolation(
    client, second_client, credentials
):
    await login(client, credentials)
    base = await project(client, "First story")
    other = await project(client, "Second story")
    a = await entry(client, base, "A")
    b = await entry(client, base, "B")
    outside = await entry(client, other, "Outside")
    url = f"{base}/world-relationships"

    assert (await client.post(url, json=family(a, outside))).status_code == 404
    created = await client.post(url, json=family(a, b))
    assert created.status_code == 201
    edge_id = created.json()["id"]
    item = f"{url}/{edge_id}"

    wrong_project = f"{other}/world-relationships/{edge_id}"
    assert (await client.delete(wrong_project)).status_code == 404

    await login(second_client, {**credentials, "email": f"{uuid4()}@example.com"})
    assert (await second_client.get(url)).status_code == 404
    assert (await second_client.post(url, json=family(a, b))).status_code == 404
    assert (await second_client.put(item, json=family(b, a))).status_code == 404
    assert (await second_client.delete(item)).status_code == 404
    assert len((await client.get(url)).json()) == 1


async def test_relationship_auth_and_origin(client, credentials):
    unreachable = f"{PROJECTS}/{uuid4()}/world-relationships"
    assert (await client.get(unreachable)).status_code == 401

    await login(client, credentials)
    base = await project(client, "Origin check")
    a = await entry(client, base, "A")
    b = await entry(client, base, "B")
    response = await client.post(
        f"{base}/world-relationships",
        json=family(a, b),
        headers={"Origin": "https://untrusted.example"},
    )
    assert response.status_code == 403