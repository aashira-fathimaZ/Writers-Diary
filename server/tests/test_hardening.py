from datetime import datetime, timezone, timedelta

import pytest

from sqlalchemy import update

from app.core import throttle
from app.core.config import settings
from app.core.security import hash_session_token
from app.models import AuthSession


pytestmark = pytest.mark.asyncio


async def test_validation_redacts_password(
    client,
    credentials
):

    credentials["password"] = "secret123"

    result = await client.post(
        "/api/v1/auth/register",
        json=credentials
    )

    assert result.status_code == 422
    assert "secret123" not in result.text


async def test_expired_session(
    client,
    credentials,
    api_db
):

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

    token = client.cookies[
        settings.SESSION_COOKIE_NAME
    ]

    await api_db.execute(
        update(AuthSession)
        .where(
            AuthSession.token_hash
            == hash_session_token(token)
        )
        .values(
            expires_at=datetime.now(timezone.utc)
            - timedelta(seconds=1)
        )
    )

    result = await client.get("/api/v1/auth/me")

    assert result.status_code == 401


async def test_login_limit_and_reset(
    client,
    credentials,
    monkeypatch
):

    monkeypatch.setattr(throttle, "LIMIT", 1)

    monkeypatch.setattr(
        throttle,
        "windows",
        throttle.OrderedDict()
    )

    monkeypatch.setattr(
        throttle,
        "monotonic",
        lambda: 0
    )

    path = "/api/v1/auth/login"

    first = await client.post(
        path,
        json=credentials
    )

    assert first.status_code == 401

    blocked = await client.post(
        path,
        json=credentials
    )

    assert blocked.status_code == 429
    assert int(blocked.headers["retry-after"]) > 0

    monkeypatch.setattr(
        throttle,
        "monotonic",
        lambda: 61
    )

    retry = await client.post(
        path,
        json=credentials
    )

    assert retry.status_code == 401


async def test_mixed_case_login(
    client,
    credentials
):

    registration = await client.post(
        "/api/v1/auth/register",
        json=credentials
    )

    assert registration.status_code == 201

    credentials["email"] = credentials["email"].upper()

    login = await client.post(
        "/api/v1/auth/login",
        json=credentials
    )

    assert login.status_code == 200

    duplicate = await client.post(
        "/api/v1/auth/register",
        json=credentials
    )

    assert duplicate.status_code == 409