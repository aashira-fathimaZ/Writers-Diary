from pathlib import Path

from starlette.applications import Starlette
from starlette.exceptions import HTTPException
from starlette.responses import FileResponse
from starlette.routing import Mount
from starlette.staticfiles import StaticFiles
from starlette.types import Receive, Scope, Send

from app.main import app as api_app


# Inside the production image this resolves to /app/frontend_dist.
DIST_DIR = Path(__file__).resolve().parent.parent / "frontend_dist"
INDEX_FILE = DIST_DIR / "index.html"


class ReactFiles(StaticFiles):
    async def get_response(self, path: str, scope: Scope):
        if path in {"", "."}:
            return FileResponse(INDEX_FILE)

        try:
            return await super().get_response(path, scope)
        except HTTPException as exc:
            if exc.status_code != 404:
                raise

            # Browser navigation to a React route needs index.html.
            # Missing scripts, styles, and images should keep their 404.
            headers = dict(scope.get("headers", []))
            accepts_html = b"text/html" in headers.get(b"accept", b"")
            is_asset = path.startswith("assets/") or bool(Path(path).suffix)

            if (
                scope["method"] in {"GET", "HEAD"}
                and accepts_html
                and not is_asset
            ):
                return FileResponse(INDEX_FILE)

            raise


frontend_app = Starlette(
    routes=[Mount("/", app=ReactFiles(directory=DIST_DIR))]
)


async def app(scope: Scope, receive: Receive, send: Send):
    # FastAPI owns startup/shutdown, API middleware, sessions, and API routes.
    if scope["type"] != "http":
        await api_app(scope, receive, send)
        return

    path = scope["path"]
    api_paths = {"/api", "/docs", "/redoc", "/openapi.json"}
    if path in api_paths or path.startswith(("/api/", "/docs/", "/redoc/")):
        await api_app(scope, receive, send)
        return

    await frontend_app(scope, receive, send)