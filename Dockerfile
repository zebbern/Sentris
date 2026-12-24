# Simple multi-stage Dockerfile for backend and worker

# ============================================================================
# BASE STAGE
# ============================================================================
# Keep at 1.3.14 or later: in 1.3.10, large node:http responses could stop partway and never finish.
FROM oven/bun:1.3.14 AS base
# Install system deps
RUN apt-get update && \
    apt-get install -y ca-certificates curl gnupg lsb-release procps python3 make g++ && \
    install -m 0755 -d /etc/apt/keyrings && \
    curl -fsSL https://download.docker.com/linux/debian/gpg | gpg --dearmor -o /etc/apt/keyrings/docker.gpg && \
    chmod a+r /etc/apt/keyrings/docker.gpg && \
    echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] https://download.docker.com/linux/debian $(. /etc/os-release && echo \"$VERSION_CODENAME\") stable" > /etc/apt/sources.list.d/docker.list && \
    curl -fsSL https://deb.nodesource.com/setup_current.x | bash - && \
    apt-get update && \
    apt-get install -y nodejs docker-ce-cli && \
    update-ca-certificates && \
    rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Create user
RUN groupadd -g 1001 sentris && useradd -u 1001 -g sentris -m sentris

# Copy all files
COPY --chown=sentris:sentris bun.lock package.json bunfig.toml ./
COPY --chown=sentris:sentris packages/ packages/
COPY --chown=sentris:sentris backend/ backend/
COPY --chown=sentris:sentris frontend/ frontend/
COPY --chown=sentris:sentris worker/ worker/
COPY --chown=sentris:sentris scripts/lib/local-script-runtime.ts scripts/lib/local-script-runtime.ts

# Install ALL dependencies (no filtering)
RUN bun install --frozen-lockfile

# ============================================================================
# BACKEND SERVICE
# ============================================================================
FROM base AS backend

# Switch to user
USER sentris

# Set working directory for backend
WORKDIR /app/backend

# Bun's bundler emits the legacy decorator metadata required by NestJS.
RUN bun run build

# Expose port
EXPOSE 3211

# Health check
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD curl -sf http://localhost:3211/api/v1/health || exit 1

# Run migrations first, then start the verified bundle.
CMD ["bun", "run", "start:prod"]

# ============================================================================
# WORKER SERVICE
# ============================================================================
FROM base AS worker

# Switch to user
USER sentris

# Set working directory for worker
WORKDIR /app/worker

# Worker liveness/readiness endpoint
EXPOSE 9100 9101 9301

# Health check
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD curl -sf http://localhost:9100/health/ready || exit 1

# Run worker with Node + tsx (not bun, due to SWC binding issues)
CMD ["node", "--import", "tsx/esm", "src/temporal/workers/dev.worker.ts"]

# ============================================================================
# FRONTEND SERVICE
# ============================================================================
FROM base AS frontend

# Build provenance is image-specific. Operator configuration is injected at startup.
ARG VITE_GIT_SHA=unknown

ENV VITE_GIT_SHA=${VITE_GIT_SHA}

# Set working directory for frontend
USER sentris
WORKDIR /app/frontend

# Build TypeScript declarations for workspace packages first (project references require this)
RUN cd /app && bunx tsc --build packages/shared packages/backend-client

# Build one profile-independent production bundle.
RUN bun run build

# Expose port
EXPOSE 8080

# Health check
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD curl -sf http://localhost:8080 || exit 1

# Generate the whitelisted public config from container env, then serve the same bundle.
CMD ["sh", "-c", "bun src/scripts/generate-runtime-config.ts && exec bun run preview --host 0.0.0.0 --port 8080"]

# ============================================================================
# FRONTEND DEBUG SERVICE (non-minified for debugging)
# ============================================================================
FROM base AS frontend-debug

# Frontend build-time configuration
ARG VITE_AUTH_PROVIDER=local
ARG VITE_CLERK_PUBLISHABLE_KEY=""
ARG VITE_API_URL=http://localhost:3211
ARG VITE_BACKEND_URL=http://localhost:3211
ARG VITE_DEFAULT_ORG_ID=local-dev
ARG VITE_GIT_SHA=unknown
ARG VITE_PUBLIC_POSTHOG_KEY=""
ARG VITE_PUBLIC_POSTHOG_HOST=""
ARG VITE_OPENSEARCH_DASHBOARDS_URL=""

ENV VITE_AUTH_PROVIDER=${VITE_AUTH_PROVIDER}
ENV VITE_CLERK_PUBLISHABLE_KEY=${VITE_CLERK_PUBLISHABLE_KEY}
ENV VITE_API_URL=${VITE_API_URL}
ENV VITE_BACKEND_URL=${VITE_BACKEND_URL}
ENV VITE_DEFAULT_ORG_ID=${VITE_DEFAULT_ORG_ID}
ENV VITE_GIT_SHA=${VITE_GIT_SHA}
ENV VITE_PUBLIC_POSTHOG_KEY=${VITE_PUBLIC_POSTHOG_KEY}
ENV VITE_PUBLIC_POSTHOG_HOST=${VITE_PUBLIC_POSTHOG_HOST}
ENV VITE_OPENSEARCH_DASHBOARDS_URL=${VITE_OPENSEARCH_DASHBOARDS_URL}

# Set working directory for frontend
USER sentris
WORKDIR /app/frontend

# Ensure sentris user can write to node_modules for Vite cache
USER root
RUN chown -R sentris:sentris /app/frontend/node_modules
USER sentris

# Expose port
EXPOSE 5173

# Health check
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD curl -sf http://localhost:5173 || exit 1

# Run development server (non-minified) for debugging
CMD ["bun", "run", "dev", "--host", "0.0.0.0", "--port", "5173"]
