from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import text

from app.db.session import get_db


router = APIRouter()

VERSION = "0.1.0"


@router.get("/health")
async def health_check(
    db: AsyncSession = Depends(get_db)
):
    try:
        await db.execute(text("SELECT 1"))

    except Exception:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail={
                "status": "unhealthy",
                "db": "disconnected"
            }
        )

    return {
        "status": "ok",
        "version": VERSION,
        "database": "connected"
    }