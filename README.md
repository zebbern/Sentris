# Sentris Flow

**Open-Source Security Workflow Orchestration Platform.**

> Sentris is currently in active development. We are optimizing the platform for stable production use and high-performance security operations.

Sentris Flow provides a visual DSL and runtime for building, executing, and monitoring automated security workflows. It decouples security logic from infrastructure management, providing a durable and isolated environment for running security tooling at scale.

---

### Core Pillars

- **Durable, resumable workflows** powered by Temporal.io for stateful execution across failures.
- **Isolated security runtimes** using ephemeral containers with per-run volume management.
- **Unified telemetry streams** delivering terminal output, events, and logs via a low-latency SSE pipeline.
- **Visual no-code builder** that compiles complex security graphs into an executable DSL.
- **Durable AI operations** through Operator sessions and workflow-scoped agents with typed, auditable actions.

---

## Deployment Options

### 1. Sentris Self-Host with Docker (Recommended)

The easiest way to run Sentris Flow on your own infrastructure:

#### Clone & Start

For teams requiring data residency and air-gapped security orchestrations. This setup runs the full stack (Frontend, Backend, Worker, and Infrastructure).

**Prerequisite:** [Docker with Compose v2](https://www.docker.com/).

Create `self-hosted.env` from the required configuration in the
[self-hosting guide](docs/self-hosting.mdx), then start the pinned release:

```bash
git clone https://github.com/zebbern/Sentris.git
cd Sentris
docker compose \
  --env-file self-hosted.env \
  -f docker/docker-compose.full.yml \
  up -d --pull always --wait
```

Access the studio at `http://localhost`.

---

## Development Quickstart

Get the dev environment running in 3 steps:

**Prerequisites:** [Docker Desktop](https://www.docker.com/), [Bun](https://bun.sh/), [Node.js](https://nodejs.org/) (v20+)

```bash
git clone https://github.com/zebbern/Sentris.git
cd Sentris
bun run setup   # Install deps + create .env files
bun run dev     # Start Docker infra + all apps for the active instance
```

Once running:

| Service     | URL                     |
| ----------- | ----------------------- |
| Frontend    | <http://localhost:5173> |
| Backend API | <http://localhost:3211> |
| Temporal UI | <http://localhost:8081> |

```bash
bun run dev status  # PM2 + Docker + runtime health for the active instance
bun run dev logs    # View application logs for the active instance
bun run dev stop    # Stop the active instance apps; instance 0 also stops Docker infra
bun run dev:stop    # Compatibility alias for bun run dev stop
bun run dev:fe      # Frontend-only dev (no Docker needed)
```

> **Advanced:** `bun run dev` and `just dev` both support multi-instance development and active instance env files. The current `just` recipe requires a global PM2 executable and uses a different Compose project name, so do not mix its lifecycle commands with the Bun wrapper. See the [Multi-Instance Guide](docs/MULTI-INSTANCE-DEV.mdx) for details.

---

## Capabilities

### Integrated Tooling

Security components wrap industry-standard open-source tools while keeping their native capabilities available:

- **Discovery & Recon**: `Subfinder`, `Amass`, `DNSX`, `Naabu`, `HTTPx`, `Katana`, `theHarvester`, `ShuffleDNS`
- **Vulnerability Scanning**: `Nuclei`, `Trivy`, `Semgrep`, `OpenGrep`, `CodeQL`, `Jazzer.js`, `Checkov`, `TestSSL`
- **Secret Detection**: `TruffleHog`
- **Threat Intelligence**: `AbuseIPDB`, `VirusTotal`, `YARA`, `NPM Registry Intel`
- **Web Security**: `Ffuf`, `Wafw00f`, `Prowler`, `Supabase Scanner`
- **Notifications**: `Notify` (Slack, Discord, Telegram, Email)
- **Utility**: `JSON Transform`, `Logic Scripts`, `HTTP Requests`

### Template Library

- **Maintained security workflow templates** focused on bug bounty recon, takeover triage, exposed services, repository risk, secrets, and CVE/dependency research.
- **One-click deployment**: Browse, preview, and create workflows from templates instantly.
- **Community publishing**: Validate and sanitize workflows before contributing them to the template catalog.
- **Maintainer preflight**: Run `bun run template-library:check` before changing templates, then `bun run template-library:verify` before handoff. These use the validation ledger and focused template tests, so unchanged templates are not rerun.

### Operator and Findings

- **In-app Operator**: Inspect, build, run, retry, and improve workflows through durable chat turns with typed actions and an optional approval gate.
- **Recorded run evidence**: Review run state, trace failures, findings, and artifacts without relying on an AI-generated summary as the source of truth.
- **Canonical finding triage**: Filter findings across runs, inspect raw observation data, and manage status, assignee, severity override, notes, tickets, and audit history.

### Advanced Orchestration

- **Human-in-the-Loop**: Pause workflows for approvals, form inputs, or manual validation before continuing.
- **AI-Driven Analysis**: Leverage LLM nodes and MCP providers for intelligent results interpretation.
- **Native Scheduling**: Integrated CRON support for recurring security posture and compliance monitoring.
- **API First**: Trigger and monitor any workflow execution via a comprehensive REST API.

### MCP Integration

- **Saved-server library**: Add or import MCP servers, test them, and browse the latest validated tools, resources, resource templates, and prompts.
- **Run-scoped capabilities**: Workflows select the servers and tools exposed to an AI Agent for that immutable run.
- **Durable agent execution**: Model steps and MCP operations are checkpointed through Temporal so completed work can survive worker restarts and continue across bounded follow-up turns.

---

## 🏛️ Architecture Overview

Sentris Flow is designed for enterprise-grade durability and horizontal scalability.

- **Management Plane (Backend)**: NestJS service handling DSL compilation, secret management (AES-256-GCM), and identity.
- **Orchestration Plane (Temporal)**: Manages workflow state, concurrency, and persistent wait states.
- **Execution Plane (Worker)**: Stateless agents that pull tasks from Temporal and execute tool-bound activities in isolated runtimes.
- **Monitoring (SSE/Loki)**: Real-time telemetry pipeline for deterministic execution visibility.

Learn more about our design decisions and system components in the **[Architecture Deep-dive](docs/architecture.mdx)**.

- **[Documentation](https://github.com/zebbern/Sentris/tree/main/docs)** — Full guides on component development and deployment.

---

## Multi-Instance Development

Run multiple isolated dev instances on one machine for parallel feature work:

```bash
# Instance 0 (default)
just instance show
bun run instance show
just dev
bun run dev

# Switch active workspace instance
just instance use 1
bun run instance use 1
just dev
bun run dev

# Manage per-instance env files
just instance-env init 1
```

Each instance gets its own frontend port, backend port, database, and Temporal namespace while sharing a single Docker infra stack. See [Multi-Instance Development Guide](docs/MULTI-INSTANCE-DEV.mdx) for full details.

---

## Contributing

We welcome contributions to the management plane, worker logic, or new security components.
See [CONTRIBUTING.md](CONTRIBUTING.md) for architectural guidelines and setup instructions.
