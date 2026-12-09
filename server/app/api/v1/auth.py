from fastapi import APIRouter, Depends, Request, Response

from app.api.dependencies import (
    get_auth_service,
    get_current_user,
    require_trusted_origin,
)

from app.core.config import settings
from app.core.throttle import throttle
from app.models import User

from app.schemas.auth import (
    RegisterRequest,
    LoginRequest,
    MessageResponse,
)

from app.schemas.user import UserResponse
from app.services.auth_service import AuthService


router = APIRouter(
    prefix="/auth",
    tags=["Authentication"]
)


def clear_session_cookie(response: Response):

    response.delete_cookie(
        key=settings.SESSION_COOKIE_NAME,
        path="/",
        secure=settings.COOKIE_SECURE,
        httponly=True,
        samesite="lax"
    )


@router.post(
    "/register",
    response_model=UserResponse,
    status_code=201,
    dependencies=[
        Depends(require_trusted_origin),
        Depends(throttle)
    ]
)
async def register(
    data: RegisterRequest,
    service: AuthService = Depends(get_auth_service)
):

    return await service.register(
        data.email,
        data.password.get_secret_value()
    )


@router.post(
    "/login",
    response_model=UserResponse,
    dependencies=[
        Depends(require_trusted_origin),
        Depends(throttle)
    ]
)
async def login(
    data: LoginRequest,
    response: Response,
    service: AuthService = Depends(get_auth_service)
):

    user, token = await service.login(
        data.email,
        data.password.get_secret_value()
    )

    response.set_cookie(
        key=settings.SESSION_COOKIE_NAME,
        value=token,
        httponly=True,
        secure=settings.COOKIE_SECURE,
        samesite="lax",
        max_age=settings.SESSION_EXPIRE_DAYS * 86400,
        path="/"
    )

    return user


@router.get(
    "/me",
    response_model=UserResponse
)
async def me(
    current_user: User = Depends(get_current_user)
):

    return current_user


@router.post(
    "/logout",
    response_model=MessageResponse,
    dependencies=[Depends(require_trusted_origin)]
)
async def logout(
    request: Request,
    response: Response,
    service: AuthService = Depends(get_auth_service)
):

    token = request.cookies.get(
        settings.SESSION_COOKIE_NAME
    )

    if token:
        await service.logout(token)

    clear_session_cookie(response)

    return {"message": "Logged out successfully."}


@router.post(
    "/logout-all",
    response_model=MessageResponse,
    dependencies=[Depends(require_trusted_origin)]
)
async def logout_all(
    response: Response,
    current_user: User = Depends(get_current_user),
    service: AuthService = Depends(get_auth_service)
):

    await service.logout_all(current_user.id)

    clear_session_cookie(response)

    return {"message": "Logged out from all devices."}