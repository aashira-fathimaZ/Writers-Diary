from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from contextlib import asynccontextmanager
from fastapi import FastAPI
from app.core.config import settings
from app.core.logging import setup_logging
from app.api.v1 import api_router


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup tasks
    setup_logging()
    yield
    # Shutdown tasks (if any)


app = FastAPI(
    title=settings.PROJECT_NAME,
    lifespan=lifespan,
)

# Mount API v1 router
app.include_router(api_router, prefix="/api")


@app.get("/")
async def root():
    return {"message": f"Welcome to {settings.PROJECT_NAME}"}

@app.exception_handler(RequestValidationError)
async def safe_validation_error(request, exc):

    errors = [
        {
            "loc": error["loc"][:2],
            "type": error["type"]
        }
        for error in exc.errors()
    ]

    return JSONResponse(
        status_code=422,
        content={"detail": errors}
    )