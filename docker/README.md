# Docker Configuration

This directory contains Docker Compose configurations for running Sentris Flow in different environments.

## Docker Compose Files

| File                       | Purpose                      | When to Use                                                     |
| -------------------------- | ---------------------------- | --------------------------------------------------------------- |
| `docker-compose.infra.yml` | Infrastructure services only | Development with PM2 (frontend/backend on host)                 |
| `docker-compose.full.yml`  | Full stack in containers     | Self-hosted deployment, all services containerized              |
| `docker-compose.prod.yml`  | Draft security overlay       | Overlay development only; not a supported full-stack deployment |

## Environment Modes

### Development Mode (`just dev`)

```bash
just dev
```

The current `just` recipe expects a global `pm2` executable. Use `bun run dev`
when you want the bundled PM2 dependency and cross-platform lifecycle wrapper.

- **Compose file**: `docker-compose.infra.yml`
- **Frontend/Backend**: Run via PM2 on host machine
- **Infrastructure**: Runs in Docker (Postgres, Redis, Temporal, OpenSearch, etc.)
- **Nginx**: Uses `nginx.dev.conf` pointing to `host.docker.internal`
- **Security**: Disabled for fast iteration

**Access (all via port 80):**

- Frontend: http://localhost/
- Backend API: http://localhost/api/v1/
- Analytics: http://localhost/analytics/

**Nginx Routing (nginx.dev.conf):**

| Path           | Target (host machine)         | Port |
| -------------- | ----------------------------- | ---- |
| `/analytics/*` | opensearch-dashboards         | 5601 |
| `/api/*`       | host.docker.internal:backend  | 3211 |
| `/*`           | host.docker.internal:frontend | 5173 |

> **Note:** Service ports (5173, 3211, 5601) are accessible directly for debugging but should not be used in normal development. All traffic flows through nginx on port 80.

### Self-hosted Full Stack

```bash
docker compose \
  --env-file self-hosted.env \
  -f docker/docker-compose.full.yml \
  up -d --pull always --wait
```

- **Compose file**: `docker-compose.full.yml`
- **All services**: Run as Docker containers
- **Nginx**: Unified entry point on port 80
- **Security**: Disabled (simple deployment)

**Access (all via port 80):**

- Frontend: http://localhost/
- Backend API: http://localhost/api/v1/
- Analytics: http://localhost/analytics/

**Nginx Routing (nginx.prod.conf):**

| Path           | Target Container      | Port |
| -------------- | --------------------- | ---- |
| `/analytics/*` | opensearch-dashboards | 5601 |
| `/api/*`       | backend               | 3211 |
| `/*`           | frontend              | 8080 |

> **Note:** Frontend and backend containers only expose ports internally. All external traffic flows through nginx on port 80.

### OpenSearch Security Overlay (not a full-stack deployment)

```bash
docker/scripts/generate-certs.sh
```

- **Compose files**: `docker-compose.infra.yml` + `docker-compose.prod.yml`
- **Scope**: OpenSearch/Dashboards security and nginx overrides only
- **Limitation**: This overlay does not define the backend, frontend, or worker,
  so it is not a supported full-stack production start command.

Use [docs/self-hosting.mdx](../docs/self-hosting.mdx) as the authoritative
production deployment guide. It documents the required environment file,
all-in-one stack, and external TLS termination. Do not infer that
`just prod` plus generated certificates provides a secure full-stack path.

## Nginx Configuration

| File                    | Target Services                                               | Use Case                                 |
| ----------------------- | ------------------------------------------------------------- | ---------------------------------------- |
| `nginx/nginx.dev.conf`  | `host.docker.internal:5173/3211`                              | Dev (PM2 on host)                        |
| `nginx/nginx.prod.conf` | `frontend:8080`, `backend:3211`, `opensearch-dashboards:5601` | Container mode (full stack + production) |

### Routing Architecture

All bundled modes use nginx as an HTTP reverse proxy with unified routing.
Terminate TLS in an external reverse proxy or load balancer for production.

```
┌─────────────────────────────────────────────────┐
│                 Nginx (port 80)                 │
├─────────────────────────────────────────────────┤
│  /analytics/*  →  OpenSearch Dashboards:5601   │
│  /api/*        →  Backend:3211                 │
│  /*            →  Frontend:8080                │
└─────────────────────────────────────────────────┘
```

### OpenSearch Dashboards BasePath

OpenSearch Dashboards is configured with `server.basePath: "/analytics"` to work behind nginx:

- Incoming requests: `/analytics/app/discover` → internally processed as `/app/discover`
- Outgoing URLs: Automatically prefixed with `/analytics`

## Analytics Pipeline

The worker service writes analytics data to OpenSearch via the Analytics Sink component.

**Required Environment Variable:**

```yaml
OPENSEARCH_URL=http://opensearch:9200
```

This is pre-configured in `docker-compose.full.yml`. For detailed analytics documentation, see [docs/analytics-pipeline.mdx](../docs/analytics-pipeline.mdx).

## Agent Runner Images

| Image                                | Dockerfile            | Purpose                                 |
| ------------------------------------ | --------------------- | --------------------------------------- |
| `ghcr.io/zebbern/opencode:latest`    | `docker/opencode/`    | OpenCode autonomous investigation agent |
| `ghcr.io/zebbern/claude-code:latest` | `docker/claude-code/` | Claude Code CLI headless agent          |

Build locally:

```bash
docker build -t ghcr.io/zebbern/opencode:latest docker/opencode/
docker build -t ghcr.io/zebbern/claude-code:latest docker/claude-code/
```

Smoke test Claude Code CLI:

```bash
docker run --rm ghcr.io/zebbern/claude-code:latest --version
```

## Directory Structure

```
docker/
├── docker-compose.infra.yml      # Infrastructure (dev base)
├── docker-compose.full.yml       # Full stack containerized
├── docker-compose.prod.yml       # Security overlay for prod
├── nginx/
│   ├── nginx.dev.conf            # Routes to host (PM2)
│   └── nginx.prod.conf           # Routes to containers
├── opensearch-dashboards.yml     # Dev dashboards config
├── opensearch-dashboards.prod.yml # Prod dashboards config
├── opensearch-security/          # Security plugin configs
│   ├── internal_users.yml
│   ├── roles.yml
│   ├── roles_mapping.yml
│   └── tenants.yml
├── scripts/
│   └── generate-certs.sh         # TLS certificate generator
├── certs/                        # Generated certs (gitignored)
├── PRODUCTION.md                 # Production deployment guide
└── README.md                     # This file
```

## Quick Reference

| Command                    | Description                                                           |
| -------------------------- | --------------------------------------------------------------------- |
| `just dev`                 | Start dev environment (PM2 + Docker infra)                            |
| `just dev stop`            | Stop dev environment                                                  |
| Full-stack Compose command | Start the supported self-hosted topology; see `docs/self-hosting.mdx` |
| `just prod stop`           | Stop production                                                       |
| `just generate-certs`      | Generate TLS certificates                                             |
| `just infra up`            | Start infrastructure only                                             |
| `just help`                | Show all available commands                                           |

## See Also

- [PRODUCTION.md](PRODUCTION.md) - Draft OpenSearch security-overlay notes and customer provisioning design
- [docs/analytics-pipeline.mdx](../docs/analytics-pipeline.mdx) - Analytics pipeline and OpenSearch configuration
