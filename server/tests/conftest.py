import uuid

import pytest
import pytest_asyncio

from httpx import AsyncClient, ASGITransport

from sqlalchemy.ext.asyncio import (
    AsyncSession,
    create_async_engine,
)
from sqlalchemy.pool import NullPool

from app.main import app
from app.core.config import settings
from app.db.session import get_db

from collections import OrderedDict
from app.core import throttle

@pytest.fixture(autouse=True)
def isolate_rate_limit_windows(monkeypatch):
    monkeypatch.setattr(throttle, "windows", OrderedDict())

@pytest_asyncio.fixture
async def api_db():

    engine = create_async_engine(
        settings.DATABASE_URL,
        poolclass=NullPool
    )

    try:
        async with engine.connect() as connection:

            transaction = await connection.begin()

            async def override_db():

                async with AsyncSession(
                    bind=connection,
                    expire_on_commit=False,
                    join_transaction_mode="create_savepoint"
                ) as session:

                    yield session

            app.dependency_overrides[get_db] = override_db

            try:
                yield connection

            finally:
                app.dependency_overrides.pop(get_db, None)

                if transaction.is_active:
                    await transaction.rollback()

    finally:
        await engine.dispose()


@pytest_asyncio.fixture
async def client(api_db):

    async with AsyncClient(
        transport=ASGITransport(app=app),
        base_url="https://localhost",
        headers={
            "Origin": "http://localhost:3000"
        }
    ) as client:

        yield client


@pytest_asyncio.fixture
async def second_client(api_db):

    async with AsyncClient(
        transport=ASGITransport(app=app),
        base_url="https://localhost",
        headers={
            "Origin": "http://localhost:3000"
        }
    ) as client:

        yield client


@pytest.fixture
def credentials():

    return {
        "email": f"{uuid.uuid4()}@example.com",
        "password": "SecureTestPassword123!"
    }