from uuid import uuid4

import pytest

from app.services.manuscript_export_service import plain_text


def test_export_preserves_words_breaks_and_lists():
    content = {
        "type": "doc",
        "content": [
            {
                "type": "paragraph",
                "content": [
                    {"type": "text", "text": "West"},
                    {
                        "type": "text",
                        "text": "mere",
                        "marks": [{"type": "bold"}],
                    },
                    {"type": "hardBreak"},
                    {"type": "text", "text": "Before dawn."},
                ],
            },
            {
                "type": "orderedList",
                "attrs": {"start": 3},
                "content": [
                    {
                        "type": "listItem",
                        "content": [
                            {
                                "type": "paragraph",
                                "content": [{"type": "text", "text": "Open the gate"}],
                            }
                        ],
                    }
                ],
            },
        ],
    }

    assert plain_text(content) == "Westmere\nBefore dawn.\n\n3. Open the gate"


async def sign_in(client, credentials):
    result = await client.post("/api/v1/auth/register", json=credentials)
    assert result.status_code == 201, result.text

    result = await client.post("/api/v1/auth/login", json=credentials)
    assert result.status_code == 200, result.text


async def create(client, path, data):
    result = await client.post(path, json=data)
    assert result.status_code == 201, result.text
    return result.json()


@pytest.mark.asyncio
async def test_export_draft_order_content_and_ownership(
    client, second_client, credentials
):
    await sign_in(client, credentials)

    project = await create(client, "/api/v1/projects", {"title": "The Crown"})
    drafts_url = f"/api/v1/projects/{project['id']}/manuscripts"
    draft = await create(client, drafts_url, {"title": "Mira’s draft"})
    other = await create(client, drafts_url, {"title": "Alternate ending"})

    docs_url = f"/api/v1/manuscripts/{draft['id']}/documents"
    export_url = f"/api/v1/manuscripts/{draft['id']}/export/txt"

    # Create the later chapter first to catch insertion-order mistakes.
    await create(client, docs_url, {
        "title": "The return", "document_type": "chapter", "sort_order": 20,
    })
    folder = await create(client, docs_url, {
        "title": "Act I", "document_type": "folder", "sort_order": 10,
    })
    scene = await create(client, docs_url, {
        "title": "At the gate",
        "document_type": "scene",
        "parent_id": folder["id"],
        "sort_order": 0,
    })

    saved = await client.put(
        f"/api/v1/documents/{scene['id']}/content",
        json={
            "version": scene["version"],
            "content": {
                "type": "doc",
                "content": [{
                    "type": "paragraph",
                    "content": [{"type": "text", "text": "Mira arrived before dawn."}],
                }],
            },
        },
    )
    assert saved.status_code == 200, saved.text

    await create(client, f"/api/v1/manuscripts/{other['id']}/documents", {
        "title": "Never include this scene", "document_type": "scene",
    })

    result = await client.get(export_url)
    assert result.status_code == 200
    assert result.headers["content-type"].startswith("text/plain")
    assert "attachment" in result.headers["content-disposition"]
    assert "no-store" in result.headers["cache-control"]
    assert result.text == (
        "Mira’s draft\n\nAct I\n\nAt the gate\n\n"
        "Mira arrived before dawn.\n\nThe return\n"
    )

    assert (await second_client.get(export_url)).status_code == 401
    await sign_in(second_client, {
        **credentials,
        "email": f"{uuid4()}@example.com",
    })
    assert (await second_client.get(export_url)).status_code == 404