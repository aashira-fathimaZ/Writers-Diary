from uuid import uuid4

import pytest


pytestmark = pytest.mark.asyncio
PROJECTS = "/api/v1/projects"


async def login(client, credentials):
    result = await client.post("/api/v1/auth/register", json=credentials)
    assert result.status_code == 201, result.text
    result = await client.post("/api/v1/auth/login", json=credentials)
    assert result.status_code == 200, result.text


async def project(client, title):
    result = await client.post(PROJECTS, json={"title": title})
    assert result.status_code == 201, result.text
    return f"{PROJECTS}/{result.json()['id']}"


async def create(client, path, payload):
    result = await client.post(path, json=payload)
    assert result.status_code == 201, result.text
    return result.json()


async def test_timeline_crud_and_moves(client, credentials):
    await login(client, credentials)
    base = await project(client, "The Forgotten Crown")
    url = f"{base}/timeline-events"

    delivery = await create(client, url, {
        "title": "Mira delivers the letter",
        "act_label": "Act I",
        "time_label": "Before dawn",
    })
    forgery = await create(client, url, {"title": "The seal is forged"})
    first, second = delivery["id"], forgery["id"]

    listing = await client.get(url)
    assert [e["id"] for e in listing.json()] == [first, second]

    moved = await client.post(f"{url}/{second}/move", json={"direction": "up"})
    assert moved.status_code == 200, moved.text
    assert [e["id"] for e in moved.json()] == [second, first]

    # Already first: another "up" is harmless.
    boundary = await client.post(f"{url}/{second}/move", json={"direction": "up"})
    assert [e["id"] for e in boundary.json()] == [second, first]

    down = await client.post(f"{url}/{second}/move", json={"direction": "down"})
    assert [e["id"] for e in down.json()] == [first, second]
    assert [e["id"] for e in (await client.get(url)).json()] == [first, second]

    updated = await client.patch(f"{url}/{first}", json={"act_label": None})
    assert updated.status_code == 200
    assert updated.json()["act_label"] is None
    assert updated.json()["time_label"] == "Before dawn"

    assert (await client.get(f"{url}/{first}")).status_code == 200
    assert (await client.delete(f"{url}/{first}")).status_code == 204
    assert (await client.get(f"{url}/{first}")).status_code == 404


async def test_idea_quick_capture_and_edits(client, credentials):
    await login(client, credentials)
    base = await project(client, "Idea notebook")
    url = f"{base}/ideas"

    note = await create(client, url, {"body": "What if Mira forged the seal?"})
    assert note["title"] is None
    item = f"{url}/{note['id']}"

    renamed = await client.patch(item, json={"title": "Mira's secret"})
    assert renamed.status_code == 200
    assert renamed.json()["body"] == note["body"]

    cleared = await client.patch(item, json={"title": None})
    assert cleared.status_code == 200
    assert (await client.get(item)).json()["title"] is None
    assert [n["id"] for n in (await client.get(url)).json()] == [note["id"]]

    assert (await client.delete(item)).status_code == 204
    assert (await client.get(item)).status_code == 404


@pytest.mark.parametrize(
    ("resource", "payload"),
    [
        ("timeline-events", {"title": "Private event"}),
        ("ideas", {"body": "Private idea"}),
    ],
)
async def test_planning_isolation(
    client, second_client, credentials, resource, payload
):
    await login(client, credentials)
    original = await project(client, "First story")
    other = await project(client, "Another story by the same writer")
    url = f"{original}/{resource}"
    record = await create(client, url, payload)
    item = f"{url}/{record['id']}"
    wrong_item = f"{other}/{resource}/{record['id']}"

    # Same owner, wrong project in the URL.
    assert (await client.get(wrong_item)).status_code == 404
    assert (await client.patch(wrong_item, json=payload)).status_code == 404
    assert (await client.delete(wrong_item)).status_code == 404
    assert (await client.get(f"{other}/{resource}")).json() == []

    await login(second_client, {
        **credentials,
        "email": f"{uuid4()}@example.com",
    })

    assert (await second_client.get(url)).status_code == 404
    assert (await second_client.post(url, json=payload)).status_code == 404
    assert (await second_client.get(item)).status_code == 404
    assert (await second_client.patch(item, json=payload)).status_code == 404
    assert (await second_client.delete(item)).status_code == 404

    if resource == "timeline-events":
        denied = await second_client.post(f"{item}/move", json={"direction": "up"})
        assert denied.status_code == 404

    assert (await client.get(item)).status_code == 200


async def test_planning_validation_and_origin(client, credentials):
    await login(client, credentials)
    base = await project(client, "Validation")
    events = f"{base}/timeline-events"
    ideas = f"{base}/ideas"

    assert (await client.post(events, json={"title": "   "})).status_code == 422
    assert (await client.post(ideas, json={"body": " \n "})).status_code == 422
    assert (await client.post(
        events, json={"title": "Opening", "sort_order": 800}
    )).status_code == 422

    event = await create(client, events, {"title": "Opening"})
    note = await create(client, ideas, {"body": "First thought"})
    item = f"{events}/{event['id']}"
    idea = f"{ideas}/{note['id']}"

    assert (await client.patch(item, json={})).status_code == 422
    assert (await client.patch(item, json={"title": None})).status_code == 422
    assert (await client.patch(idea, json={"body": None})).status_code == 422
    assert (await client.post(f"{item}/move", json={"direction": "left"})).status_code == 422

    foreign = {"Origin": "https://untrusted.example"}
    assert (await client.post(ideas, json={"body": "Blocked"}, headers=foreign)).status_code == 403
    assert (await client.delete(item, headers=foreign)).status_code == 403


async def test_planning_logged_out(client):
    base = f"{PROJECTS}/{uuid4()}"
    assert (await client.get(f"{base}/timeline-events")).status_code == 401
    assert (await client.get(f"{base}/ideas")).status_code == 401