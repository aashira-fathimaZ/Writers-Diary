from datetime import datetime, timedelta, timezone

from fastapi import HTTPException
from fastapi.concurrency import run_in_threadpool

from sqlalchemy import select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings

from app.core.security import (
    hash_password,
    verify_password,
    generate_session_token,
    hash_session_token,
)

from app.models import User, AuthSession


DUMMY_HASH = hash_password("dummy-password-for-timing-check")


class AuthService:

    def __init__(self, db: AsyncSession):
        self.db = db

    async def get_user_by_email(self, email: str):

        result = await self.db.execute(
            select(User).where(User.email == email.lower())
        )

        return result.scalar_one_or_none()

    async def register(
        self,
        email: str,
        password: str
    ) -> User:

        email = email.lower()

        existing = await self.get_user_by_email(email)

        if existing:
            raise HTTPException(
                status_code=409,
                detail="Unable to register with this email."
            )

        hashed = await run_in_threadpool(
            hash_password,
            password
        )

        user = User(
            email=email,
            password_hash=hashed
        )

        self.db.add(user)

        try:
            await self.db.commit()

        except IntegrityError:
            await self.db.rollback()

            raise HTTPException(
                status_code=409,
                detail="Unable to register with this email."
            )

        await self.db.refresh(user)

        return user

    async def login(
        self,
        email: str,
        password: str
    ):

        user = await self.get_user_by_email(email)

        stored_hash = (
            user.password_hash
            if user and user.password_hash
            else DUMMY_HASH
        )

        valid = await run_in_threadpool(
            verify_password,
            password,
            stored_hash
        )

        if not user or not user.password_hash or not valid:
            raise HTTPException(
                status_code=401,
                detail="Invalid email or password."
            )

        token = generate_session_token()

        session = AuthSession(
            user_id=user.id,
            token_hash=hash_session_token(token),
            expires_at=datetime.now(timezone.utc)
            + timedelta(days=settings.SESSION_EXPIRE_DAYS)
        )

        self.db.add(session)

        await self.db.commit()

        return user, token

    async def authenticate(self, token: str) -> User:

        now = datetime.now(timezone.utc)

        result = await self.db.execute(
            select(User)
            .join(
                AuthSession,
                AuthSession.user_id == User.id
            )
            .where(
                AuthSession.token_hash == hash_session_token(token),
                AuthSession.revoked_at.is_(None),
                AuthSession.expires_at > now
            )
        )

        user = result.scalar_one_or_none()

        if not user:
            raise HTTPException(
                status_code=401,
                detail="Session expired or invalid."
            )

        return user

    async def logout(self, token: str):

        await self.db.execute(
            update(AuthSession)
            .where(
                AuthSession.token_hash == hash_session_token(token),
                AuthSession.revoked_at.is_(None)
            )
            .values(
                revoked_at=datetime.now(timezone.utc)
            )
        )

        await self.db.commit()

    async def logout_all(self, user_id):

        await self.db.execute(
            update(AuthSession)
            .where(
                AuthSession.user_id == user_id,
                AuthSession.revoked_at.is_(None)
            )
            .values(
                revoked_at=datetime.now(timezone.utc)
            )
        )

        await self.db.commit()