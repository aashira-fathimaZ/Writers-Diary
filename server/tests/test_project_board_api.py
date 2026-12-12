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
    response = await client.post(PROJECTS, json={"title": title})
    assert response.status_code == 201, response.text
    return f"{PROJECTS}/{response.json()['id']}/boards"


def snapshot(version, items=(), connections=()):
    return {
        "version": version,
        "content": {"items": list(items), "connections": list(connections)},
    }


def reference():
    return {
        "id": str(uuid4()),
        "type": "reference",
        "caption": "Westmere before dawn",
        "source_url": "https://www.pinterest.com/pin/123456789/",
        "x": 120,
        "y": 80,
    }


def text_card():
    return {
        "id": str(uuid4()),
        "type": "text",
        "text": "Mira arrives here.",
        "x": 300,
        "y": 80,
    }


def stroke():
    return {
        "id": str(uuid4()),
        "type": "stroke",
        "color": "#586c46",
        "width": 3,
        "points": [[10, 20], [14, 24], [20, 29]],
    }


async def test_vision_board_round_trip(client, credentials):
    await sign_in(client, credentials)
    base = await new_project(client, "The Forgotten Crown")
    url = f"{base}/vision"

    fresh = await client.get(url)
    assert fresh.status_code == 200
    assert fresh.json()["version"] == 0
    assert fresh.json()["content"] == {"items": [], "connections": []}

    card, note = reference(), text_card()
    link = {
        "id": str(uuid4()),
        "source_id": card["id"],
        "target_id": note["id"],
    }
    saved = await client.put(url, json=snapshot(0, [card, note], [link]))
    assert saved.status_code == 200, saved.text
    assert saved.json()["version"] == 1

    reloaded = (await client.get(url)).json()
    assert reloaded["content"]["items"][0]["caption"] == card["caption"]
    assert reloaded["content"]["connections"] == [link]

    # Moving a card saves its new coordinates and keeps the connection.
    moved = {**card, "x": 260}
    updated = await client.put(url, json=snapshot(1, [moved, note], [link]))
    assert updated.status_code == 200
    assert updated.json()["version"] == 2
    assert (await client.get(url)).json()["content"]["items"][0]["x"] == 260

    # The project's whiteboard is independent of its vision board.
    assert (await client.get(f"{base}/whiteboard")).json()["version"] == 0


async def test_stale_save_preserves_drawing(client, credentials):
    await sign_in(client, credentials)
    base = await new_project(client, "Whiteboard conflict")
    url = f"{base}/whiteboard"

    line = stroke()
    first = await client.put(url, json=snapshot(0, [line]))
    assert first.status_code == 200

    # A second tab still believes this is a new, empty board.
    stale = await client.put(url, json=snapshot(0))
    assert stale.status_code == 409
    assert stale.json()["detail"]["current_version"] == 1

    state = (await client.get(url)).json()
    assert state["version"] == 1
    assert state["content"]["items"][0]["points"] == line["points"]

    # Erasing everything is valid when the writer has the current version.
    cleared = await client.put(url, json=snapshot(1))
    assert cleared.status_code == 200
    assert cleared.json()["version"] == 2
    assert cleared.json()["content"]["items"] == []


async def test_invalid_board_contents_leave_saved_version_intact(client, credentials):
    await sign_in(client, credentials)
    base = await new_project(client, "Validation")
    card = reference()
    note = text_card()

    valid = await client.put(f"{base}/vision", json=snapshot(0, [card]))
    assert valid.status_code == 200

    invalid_vision = [
        snapshot(1, [stroke()]),
        snapshot(1, [card, card]),
        snapshot(1, [{**card, "source_url": "javascript:alert(1)"}]),
        snapshot(1, [card], [{
            "id": str(uuid4()), "source_id": card["id"], "target_id": note["id"]
        }]),
        snapshot(1, [card], [{
            "id": str(uuid4()), "source_id": card["id"], "target_id": card["id"]
        }]),
    ]

    for payload in invalid_vision:
        response = await client.put(f"{base}/vision", json=payload)
        assert response.status_code == 422, response.text

    wrong_kind = await client.put(f"{base}/whiteboard", json=snapshot(0, [card]))
    assert wrong_kind.status_code == 422

    bad_point = {**stroke(), "points": [[10]]}
    invalid_stroke = await client.put(
        f"{base}/whiteboard", json=snapshot(0, [bad_point])
    )
    assert invalid_stroke.status_code == 422

    unchanged = (await client.get(f"{base}/vision")).json()
    assert unchanged["version"] == 1
    assert unchanged["content"]["items"][0]["id"] == card["id"]


async def test_board_project_and_account_isolation(client, second_client, credentials):
    await sign_in(client, credentials)
    first = await new_project(client, "First story")
    other = await new_project(client, "Second story")

    saved = await client.put(f"{first}/vision", json=snapshot(0, [reference()]))
    assert saved.status_code == 200
    assert (await client.get(f"{other}/vision")).json()["version"] == 0

    await sign_in(second_client, {
        **credentials,
        "email": f"{uuid4()}@example.com",
    })

    for kind in ("vision", "whiteboard"):
        url = f"{first}/{kind}"
        assert (await second_client.get(url)).status_code == 404
        assert (await second_client.put(url, json=snapshot(0))).status_code == 404

    assert (await client.get(f"{first}/vision")).json()["version"] == 1


async def test_board_authentication_and_origin(client, credentials):
    unused = f"{PROJECTS}/{uuid4()}/boards/vision"
    assert (await client.get(unused)).status_code == 401
    assert (await client.put(unused, json=snapshot(0))).status_code == 401

    await sign_in(client, credentials)
    base = await new_project(client, "Origin check")
    response = await client.put(
        f"{base}/vision",
        json=snapshot(0),
        headers={"Origin": "https://untrusted.example"},
    )
    assert response.status_code == 403
    assert (await client.get(f"{base}/vision")).json()["version"] == 0