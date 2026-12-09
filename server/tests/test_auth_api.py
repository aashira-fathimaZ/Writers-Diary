import pytest


@pytest.mark.asyncio
async def test_registration(client, credentials):

    response = await client.post(
        "/api/v1/auth/register",
        json=credentials
    )

    assert response.status_code == 201

    data = response.json()

    assert data["email"] == credentials["email"]
    assert "id" in data
    assert "password" not in data
    assert "password_hash" not in data


@pytest.mark.asyncio
async def test_duplicate_registration(client, credentials):

    await client.post(
        "/api/v1/auth/register",
        json=credentials
    )

    response = await client.post(
        "/api/v1/auth/register",
        json=credentials
    )

    assert response.status_code == 409


@pytest.mark.asyncio
async def test_wrong_password(client, credentials):

    await client.post(
        "/api/v1/auth/register",
        json=credentials
    )

    response = await client.post(
        "/api/v1/auth/login",
        json={
            "email": credentials["email"],
            "password": "WrongPassword123!"
        }
    )

    assert response.status_code == 401


@pytest.mark.asyncio
async def test_login_and_profile(client, credentials):

    await client.post(
        "/api/v1/auth/register",
        json=credentials
    )

    login = await client.post(
        "/api/v1/auth/login",
        json=credentials
    )

    assert login.status_code == 200
    assert "wd_session" in client.cookies
    assert "httponly" in login.headers["set-cookie"].lower()

    profile = await client.get("/api/v1/auth/me")

    assert profile.status_code == 200
    assert profile.json()["email"] == credentials["email"]


@pytest.mark.asyncio
async def test_unauthenticated_profile(client):

    response = await client.get("/api/v1/auth/me")

    assert response.status_code == 401


@pytest.mark.asyncio
async def test_logout(client, credentials):

    await client.post(
        "/api/v1/auth/register",
        json=credentials
    )

    await client.post(
        "/api/v1/auth/login",
        json=credentials
    )

    old_token = client.cookies.get("wd_session")

    response = await client.post("/api/v1/auth/logout")

    assert response.status_code == 200

    profile = await client.get("/api/v1/auth/me")

    assert profile.status_code == 401

    client.cookies.set("wd_session", old_token)

    replay = await client.get("/api/v1/auth/me")

    assert replay.status_code == 401


@pytest.mark.asyncio
async def test_logout_all(
    client,
    second_client,
    credentials
):

    await client.post(
        "/api/v1/auth/register",
        json=credentials
    )

    for device in [client, second_client]:

        login = await device.post(
            "/api/v1/auth/login",
            json=credentials
        )

        assert login.status_code == 200

        profile = await device.get("/api/v1/auth/me")

        assert profile.status_code == 200

    response = await client.post(
        "/api/v1/auth/logout-all"
    )

    assert response.status_code == 200

    for device in [client, second_client]:

        profile = await device.get("/api/v1/auth/me")

        assert profile.status_code == 401


@pytest.mark.asyncio
async def test_untrusted_origin(client, credentials):

    response = await client.post(
        "/api/v1/auth/register",
        json=credentials,
        headers={
            "Origin": "https://untrusted.example"
        }
    )

    assert response.status_code == 403


@pytest.mark.asyncio
async def test_short_password(client, credentials):

    credentials["password"] = "short"

    response = await client.post(
        "/api/v1/auth/register",
        json=credentials
    )

    assert response.status_code == 422