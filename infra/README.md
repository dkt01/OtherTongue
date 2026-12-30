# Infrastructure

Deployment files go here: Docker Compose (`api`, `postgres`, `caddy`, the DNS updater), the Caddy configuration and the database backup scripts. See [ADR-0001](../docs/adr/0001-technology-stack.md) and [docs/plan.md](../docs/plan.md).

- `backup/`: the daily database backup (`backup.sh`), its off-site copy (`offsite.sh`), the restore test (`restore-test.sh`), the `age` image (`Dockerfile`) and tests. See [Database backups](../docs/deploy.md#database-backups) (setup) and [operations.md](../docs/operations.md#database-backups) (restore test, updates, errors).
- `acme/`: the ACME client that gets the certificate of the app host (`compose.yaml`), its daily host job (`renew-cert.sh`) and tests. See [Certificate (ACME client)](../docs/deploy.md#certificate-acme-client).
- `audio-mirror/`: the job that keeps a second copy of the audio releases (`compose.yaml`, `mirror.mjs`) and tests. See [Audio mirror](../docs/deploy.md#audio-mirror) (setup) and [operations.md](../docs/operations.md#audio-mirror) (run, restore test, errors).
- `dns/`: the DNS updater (`update.sh`, `Dockerfile`, tests) and `desec-setup.sh`. See [docs/deploy.md](../docs/deploy.md).

Never commit real secrets here. Use `.env.example` for example values. [docs/configuration.md](../docs/configuration.md#compose-stack) explains each one.

## Caddy

`caddy/Caddyfile` serves the built PWA (`apps/web/dist`, copied to `/srv` in the image) over plain HTTP on port 8081 inside the container. A front reverse proxy ends TLS and sends requests to it. See [docs/deploy.md](../docs/deploy.md), section "Caddy behind the front proxy".

The stack is `compose.yaml`; see [docs/deploy.md](../docs/deploy.md#compose-stack). `compose-test.sh` tests it.
