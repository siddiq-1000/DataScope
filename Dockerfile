# DataScope — single-container image: Next.js static export served by FastAPI.

# 1) Build the frontend static export.
FROM node:22-alpine AS webbuild
RUN corepack enable
WORKDIR /build
COPY frontend/package.json frontend/pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile
COPY frontend/ ./
# No NEXT_PUBLIC_API_URL at build time -> the bundle uses the same-origin "/api" prefix.
RUN pnpm build && test -f out/index.html

# 2) Python runtime with the model and the API.
FROM python:3.12-slim
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PORT=3000
RUN apt-get update \
    && apt-get install -y --no-install-recommends libgomp1 \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /srv
COPY backend/requirements.txt backend/requirements.txt
RUN pip install --no-cache-dir -r backend/requirements.txt
COPY backend/app backend/app
COPY backend/artifacts backend/artifacts
COPY backend/data backend/data
COPY --from=webbuild /build/out backend/static
ENV STATIC_DIR=/srv/backend/static
WORKDIR /srv/backend
EXPOSE 3000
CMD ["sh", "-c", "exec uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-3000}"]
