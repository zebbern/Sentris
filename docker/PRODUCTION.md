# OpenSearch Security Overlay Guide

This guide covers the OpenSearch/Dashboards security overlay. It is not a
standalone production deployment guide: `docker-compose.prod.yml` overlays
infrastructure services but does not define the backend, frontend, or worker.
For a supported full-stack deployment, use
[docs/self-hosting.mdx](../docs/self-hosting.mdx) as the authoritative guide.

> **Current limitation:** the overlay is not production-ready. Its bundled
> security configuration contains pre-generated system-user password hashes,
> Dashboards still has a fixed `kibanaserver` password, and the advertised
> password environment variables do not provision or rotate those users. Treat
> this directory as implementation material until credential templating and a
> full-stack secure topology are completed.

## Overview

| Configuration            | Security | Multitenancy | Use Case                             |
| ------------------------ | -------- | ------------ | ------------------------------------ |
| Development              | Disabled | No           | Local development, fast iteration    |
| Security overlay (draft) | Enabled  | Yes (Strict) | Finishing and validating the overlay |

## SaaS Multitenancy Model

**Key Principles:**

- Each customer gets complete data isolation by default
- No shared dashboards - sharing is explicitly opt-in
- Each customer has their own index pattern (`{customer_id}-*`)
- Tenants, roles, and users are created dynamically via backend

**Index Naming Convention:**

```
{customer_id}-analytics-*     # Analytics data
{customer_id}-workflows-*     # Workflow results
{customer_id}-scans-*         # Scan results
```

## Inspecting the Overlay

```bash
# Run these commands from the repository root.
# Generate local development certificates.
docker/scripts/generate-certs.sh

# Render the infrastructure-only configuration for review.
docker compose \
  -f docker/docker-compose.infra.yml \
  -f docker/docker-compose.prod.yml \
  config
```

Do not use this command sequence as a production installation. The overlay does
not start Sentris application services and does not yet have a supported path
for provisioning non-default OpenSearch system-user credentials.

## Files Overview

| File                             | Purpose                                                   |
| -------------------------------- | --------------------------------------------------------- |
| `docker-compose.infra.yml`       | Base infrastructure (dev mode, PM2 on host)               |
| `docker-compose.full.yml`        | Full stack containerized (simple prod, no security)       |
| `docker-compose.prod.yml`        | OpenSearch security overlay (not a full-stack deployment) |
| `nginx/nginx.dev.conf`           | Nginx routing to host (PM2 services)                      |
| `nginx/nginx.prod.conf`          | Nginx routing to containers                               |
| `opensearch-dashboards.yml`      | Dashboards config (dev)                                   |
| `opensearch-dashboards.prod.yml` | Dashboards config (prod with multitenancy)                |
| `scripts/generate-certs.sh`      | TLS certificate generator                                 |
| `opensearch-security/`           | Security plugin configuration                             |
| `certs/`                         | Generated certificates (gitignored)                       |

See [README.md](README.md) for detailed usage of each compose file.

## Customer Provisioning (Backend Integration)

When a new customer is onboarded, the backend must create:

### 1. Create Customer Tenant

```bash
PUT /_plugins/_security/api/tenants/{customer_id}
{
  "description": "Tenant for customer {customer_id}"
}
```

### 2. Create Customer Role (with Index Isolation)

```bash
PUT /_plugins/_security/api/roles/customer_{customer_id}_rw
{
  "cluster_permissions": ["cluster_composite_ops_ro"],
  "index_permissions": [{
    "index_patterns": ["{customer_id}-*"],
    "allowed_actions": ["read", "write", "create_index", "indices:data/read/*", "indices:data/write/*"]
  }],
  "tenant_permissions": [{
    "tenant_patterns": ["{customer_id}"],
    "allowed_actions": ["kibana_all_write"]
  }]
}
```

### 3. Create Customer User

```bash
PUT /_plugins/_security/api/internalusers/{user_email}
{
  "password": "hashed_password",
  "backend_roles": ["customer_{customer_id}"],
  "attributes": {
    "customer_id": "{customer_id}",
    "email": "{user_email}"
  }
}
```

### 4. Map User to Role

```bash
PUT /_plugins/_security/api/rolesmapping/customer_{customer_id}_rw
{
  "users": ["{user_email}"],
  "backend_roles": ["customer_{customer_id}"]
}
```

## Security Configuration

### TLS Certificates

The `scripts/generate-certs.sh` script generates:

- **root-ca.pem** - Root certificate authority
- **node.pem / node-key.pem** - OpenSearch node certificate
- **admin.pem / admin-key.pem** - Admin certificate for cluster management

For production:

- Use a proper CA (Let's Encrypt, internal PKI)
- Store private keys in a secrets manager (Vault, AWS Secrets Manager)
- Set up certificate rotation before expiration

### System Users

Only two system users are defined (in `internal_users.yml`):

| User           | Purpose                                        |
| -------------- | ---------------------------------------------- |
| `admin`        | Platform operations - DO NOT give to customers |
| `kibanaserver` | Dashboards backend communication               |

Customer users are created dynamically via the Security REST API.

### Password Hashing

Generate password hashes for users:

```bash
docker run -it opensearchproject/opensearch:2.11.1 \
  /usr/share/opensearch/plugins/opensearch-security/tools/hash.sh -p YOUR_PASSWORD
```

## Data Isolation Verification

After setting up a customer, verify isolation:

```bash
# As customer user - should only see their data
docker exec sentris-opensearch curl --fail --silent --show-error \
  --cacert /usr/share/opensearch/config/certs/root-ca.pem \
  -u user@customer.com:password \
  "https://localhost:9200/{customer_id}-*/_search"

# Should NOT be able to access other customer's data (403 Forbidden)
docker exec sentris-opensearch curl --silent --show-error \
  --cacert /usr/share/opensearch/config/certs/root-ca.pem \
  -u user@customer.com:password \
  "https://localhost:9200/other_customer-*/_search"
```

OpenSearch is not published on host port `9200` by the documented overlay.

## Environment Variables

### Required for `docker-compose.full.yml` (Full Stack)

The following variables **must** be set before running `docker compose -f docker-compose.full.yml up`.
Docker Compose will fail fast with an error if any are missing.

| Variable                      | Required | Description                                                                                 |
| ----------------------------- | -------- | ------------------------------------------------------------------------------------------- |
| `SECRET_STORE_MASTER_KEY`     | Yes      | 32-byte key for encrypting secrets at rest. Generate with `openssl rand -hex 16`            |
| `SESSION_SECRET`              | Yes      | Secret used to sign session cookies. Generate with `openssl rand -base64 32`                |
| `INTERNAL_SERVICE_TOKEN`      | Yes      | Shared token for worker→backend API authentication. Generate with `openssl rand -base64 32` |
| `SENTRIS_PUBLIC_API_BASE_URL` | Yes      | Externally reachable Sentris origin, for example `https://sentris.example.net`              |

### Security-overlay credentials

There is currently no supported environment-variable contract for rotating the
overlay's `admin` and `kibanaserver` credentials. `OPENSEARCH_ADMIN_PASSWORD`
is consumed by a health check but does not update the stored admin hash, and
`OPENSEARCH_DASHBOARDS_PASSWORD` is not consumed by the mounted Dashboards
configuration. Finish password templating and security-index initialization
before promoting this overlay to a deployment path.

## Updating Security Configuration

After modifying security files, apply changes:

```bash
docker exec -it sentris-opensearch \
  /usr/share/opensearch/plugins/opensearch-security/tools/securityadmin.sh \
  -cd /usr/share/opensearch/config/opensearch-security \
  -icl -nhnv \
  -cacert /usr/share/opensearch/config/certs/root-ca.pem \
  -cert /usr/share/opensearch/config/certs/admin.pem \
  -key /usr/share/opensearch/config/certs/admin-key.pem
```

## Troubleshooting

### Container fails to start

Check logs:

```bash
docker logs sentris-opensearch
docker logs sentris-opensearch-dashboards
```

Common issues:

- Certificate permissions (should be 600 for keys, 644 for certs)
- Missing environment variables
- Incorrect certificate paths

### Cannot connect to secured cluster

```bash
# Test from inside the container; host port 9200 is not published by this overlay.
docker exec sentris-opensearch curl --fail --silent --show-error \
  --cacert /usr/share/opensearch/config/certs/root-ca.pem \
  -u admin:CURRENT_CONFIGURED_PASSWORD \
  https://localhost:9200/_cluster/health
```

### Customer cannot see their dashboards

1. Verify tenant was created for customer
2. Check user has correct backend_roles
3. Verify role has correct tenant_permissions
4. Check index pattern matches customer's indices

### Cross-tenant data leak

If a customer can see another customer's data:

1. Verify index_patterns in role are correctly scoped to `{customer_id}-*`
2. Check role mapping is correct
3. Ensure user's backend_roles match their customer ID

## Switching Between Environments

**Development (no security):**

```bash
docker compose -p sentris -f docker/docker-compose.infra.yml up -d
```

**OpenSearch security overlay (infrastructure only):**

```bash
docker compose -p sentris -f docker/docker-compose.infra.yml -f docker/docker-compose.prod.yml up -d
```
