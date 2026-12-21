# Build the React frontend.
FROM node:24-alpine AS frontend

WORKDIR /build/client

RUN corepack enable

COPY client/ ./
RUN pnpm install --frozen-lockfile
RUN pnpm run build


# Build the FastAPI runtime.
FROM python:3.12-slim AS runtime

COPY --from=ghcr.io/astral-sh/uv:0.11.32 /uv /usr/local/bin/uv

WORKDIR /app

ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    PATH="/app/.venv/bin:$PATH" \
    PORT=8080

COPY server/pyproject.toml server/uv.lock ./
RUN uv sync --locked --no-dev --no-install-project

COPY server/app ./app
COPY server/alembic ./alembic
COPY server/alembic.ini ./alembic.ini
COPY --from=frontend /build/client/dist ./frontend_dist

RUN useradd --create-home --uid 10001 writer
USER writer

EXPOSE 8080

CMD ["sh", "-c", "exec uvicorn app.production:app --host 0.0.0.0 --port \"${PORT}\""]