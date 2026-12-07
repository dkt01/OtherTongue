# Infrastructure

Deployment files go here in Phase 2: Docker Compose (`api`, `postgres`, `caddy`), the Caddy configuration, and backup scripts. See [ADR-0001](../docs/adr/0001-technology-stack.md) and [docs/plan.md](../docs/plan.md).

- `dns/`: the DNS updater (`update.sh`, `Dockerfile`, tests) and `desec-setup.sh`. See [docs/deploy.md](../docs/deploy.md).

Never commit real secrets here. Use `.env.example` for example values.
