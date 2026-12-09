from fastapi import Depends, HTTPException, Request
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.db.session import get_db
from app.models import User
from app.services.auth_service import AuthService


def get_auth_service(
    db: AsyncSession = Depends(get_db)
) -> AuthService:

    return AuthService(db)


def require_trusted_origin(request: Request):

    origin = request.headers.get("origin")

    allowed_origins = {
        item.strip()
        for item in settings.TRUSTED_ORIGINS.split(",")
        if item.strip()
    }

    if not origin or origin not in allowed_origins:
        raise HTTPException(
            status_code=403,
            detail="Untrusted request origin."
        )


async def get_current_user(
    request: Request,
    service: AuthService = Depends(get_auth_service)
) -> User:

    token = request.cookies.get(
        settings.SESSION_COOKIE_NAME
    )

    if not token:
        raise HTTPException(
            status_code=401,
            detail="Authentication required."
        )

    return await service.authenticate(token)