# Configuration

This page lists every setting of the API, the web app and landing site, the DNS updater, the Compose stack, the certificate job, the database backup, the audio mirror, and development and tests. All settings are environment variables.

| Part | Settings | Example file |
|---|---|---|
| API | [API](#api), [Mail](#mail) | [`.env.example`](../.env.example) |
| Web app and landing site | [Web app and landing site](#web-app-and-landing-site) | [`.env.example`](../.env.example) |
| DNS updater | [DNS updater](#dns-updater) | [`.env.example`](../.env.example) |
| Compose stack | [Compose stack](#compose-stack) | [`infra/.env.example`](../infra/.env.example) |
| Certificate job (ACME client) | [Certificate job](#certificate-job) | [`infra/acme/acme.env.example`](../infra/acme/acme.env.example) |
| Database backup | [Database backup](#database-backup) | [`.env.example`](../.env.example) |
| Audio mirror | [Audio mirror](#audio-mirror) | [`infra/.env.example`](../infra/.env.example) |
| Development and tests | [Development and tests](#development-and-tests) | [`.env.example`](../.env.example) |

In each table, "Secret" tells you if the value of the variable is a secret. Never commit a secret, and never put one in an example file. A variable with a name that ends in `_FILE` holds the path of a file. The path is not secret, but the content of the file is.

## Example files

The three example files hold placeholder values only. Git ignores `.env` and `.env.*` files, except the example files.

- `.env.example` at the repository root lists the variables for a process that you start yourself. All lines are comments. The API, the DNS updater and Vite do not load this file. To use it, first copy it to `.env`. Then remove the `#` from the lines that you need. Before you start the process, run `set -a; . ./.env; set +a` in a POSIX shell. The `sqlx` tools and query macros read `DATABASE_URL` from `.env` without this step.
- `infra/.env.example` lists the variables of the Compose stack. See [Compose stack](#compose-stack).
- `infra/acme/acme.env.example` lists the settings of the certificate job. See [Certificate job](#certificate-job).

## Add or change a setting

1. Add or change the row in this page. Fill in all five columns.
2. Add the variable to `.env.example`. A variable that `infra/compose.yaml` reads goes in `infra/.env.example`. A setting of the certificate job goes in `infra/acme/acme.env.example`.
3. Run `node scripts/check-config-docs.mjs`.

CI runs this check in `npm test`. It fails if the code reads a variable that has no row here or is not in an example file. It also fails if this page or an example file names an `OT_` variable that no code reads.

The check reads the code in `apps/`, `packages/`, `infra/`, `scripts/` and `.claude/hooks/`. It finds these reads:

- Rust: a name in a call of `lookup`, `get` (not the method `.get`), `var`, `var_os`, `env!` or `option_env!`. Each `"OT_..."` string also counts, in tests too.
- JavaScript, TypeScript, Svelte and Astro: `process.env` or `import.meta.env` with the name after it. It does not find destructuring.
- Shell scripts: `OT_` variables only.
- Compose files and the Caddyfile: variable references.

It does not read Dockerfiles or Python files, and it does not find a name that the code builds at run time. It does not compare the meanings or the default values, so check those yourself.

Some names are not settings, for example `CI` and `PATH`. The `NOT_SETTINGS` set in `scripts/check-config-docs.mjs` lists them.

## API

The API reads its settings once, at start (`apps/api/src/config.rs`). A wrong value stops the start, and the error names the variable. The API image sets `OT_API_ADDR=0.0.0.0:8080` and `OT_LOG_FORMAT=json`.

The admin commands [`invite create`](deploy.md#make-an-invite-code) and [`reviewer grant` and `reviewer revoke`](deploy.md#give-and-remove-the-reviewer-role), and [`review load` and `review assign`](deploy.md#load-a-review-set), and [`review set close`, `review export` and `review purge`](deploy.md#export-close-and-purge-a-review), are subcommands of the API. They read only `OT_DATABASE_URL_FILE` and `OT_LOG_FORMAT` from this page, and `RUST_LOG`. `reviewer grant` also reads `OT_CONTACT_EMAIL`, and `review load` reads `OT_AUDIO_DIR` for an audio set.

| Variable | Meaning | Default | Example | Secret |
|---|---|---|---|---|
| `OT_DATABASE_URL_FILE` | Path of a file that holds the PostgreSQL URL, `postgres://user:password@host:port/database`. No variable holds the URL. See [Database](building.md#database). | none (required) | `/run/secrets/database_url` | No (the file is secret) |
| `OT_API_ADDR` | Listen address: an IP address and a port. | `127.0.0.1:8080` | `0.0.0.0:8080` | No |
| `OT_LOG_FORMAT` | `text` or `json`. Use `json` in containers. | `text` | `json` | No |
| `OT_MIN_APP_BUILD` | Oldest app build that the API accepts: 1 to 15 digits, no leading zero, no sign. A request under `/api/v1/` from a lower build gets `400 update_required`. An empty value is not valid. Never set it higher than the build number of the deployed web app, or every user gets "Update needed" ([ADR-0015](adr/0015-api-versioning.md) section 4, rule 5). See [App build check](building.md#app-build-check). | none (every valid build) | `420` | No |
| `RUST_LOG` | Log filter. The API uses `info` if the value is not a valid filter. | `info` | `othertongue_api=debug` | No |
| `OT_TRUSTED_PROXY` | One IP address: the address of the reverse proxy (Caddy) as the API sees it. It has no port and no prefix length. A blank value counts as not set. The API reads the client address from `X-Forwarded-For` only when a request comes from this address ([auth spec](specs/auth.md#61-client-ip)). Some [rate limits](specs/auth.md#62-limits) count by that address. If the value is not set and `OT_PUBLIC_ORIGIN` uses `https`, the API logs a warning at start. Behind a proxy, all users then have the address of the proxy and share these limits. The Compose stack sets the value. | none (no proxy is trusted) | `172.30.80.2` | No |
| `OT_PUBLIC_ORIGIN` | Public origin of the app, as the browser sees it: a scheme and a host (and a port). It has no path, query, fragment, user name or password. It must be `https`, except for a loopback host (`localhost` or a loopback address). The API refuses each request under `/api/v1/` with a method other than `GET` or `HEAD` whose `Origin` header is not this origin (`403 bad_origin`, [auth spec](specs/auth.md#511-origin-check-and-headers-bead-othertongue-uei38)). So if the value is wrong, nobody can sign up or sign in. The API also uses the value to name and mark the session cookies. With `https` they are `__Host-ot_session` and `__Host-ot_device`, with `Secure`. With `http` on a loopback host they are `ot_session` and `ot_device`, without `Secure` ([auth spec](specs/auth.md#71-cookies)). Links in mail start with it. The reset link is `<origin>/reset-password#token=...`. The verification link is `<origin>/verify-email#token=...`. A blank value counts as not set. | none (required, also when mail is off) | `https://app.example.net` | No |
| `OT_CONTACT_EMAIL` | The contact address for all users. **It is public:** `GET /api/v1/contact` gives it to anyone, without sign-in. The review portal shows it to reviewers on the "How we keep your data" page of the [reviewer notice](legal/reviewer-notice.md). The learner [privacy note](legal/alpha-1-privacy-note.md) (`/privacy`) shows it to anyone. Use an address that you can publish. It is a server setting, not part of the release. A set value must be a valid ASCII address of at most 254 bytes, else the API does not start. The API stores it in lowercase. A blank value counts as not set. If it is not set, the API logs a warning at start. The route then gives null. The portal shows no address, and the privacy note says that the address is not available. [`reviewer grant`](deploy.md#give-and-remove-the-reviewer-role) also refuses to run ([review portal spec](specs/review-portal.md#27-the-reviewer-contact-address)). | none | `reviews@example.net` | No |
| `OT_AUDIO_DIR` | Folder of the audio clips of the review portal: the folder of the [audio mirror](deploy.md#audio-mirror), with files named `<sha256>.webm`. The API only reads it, so mount it read-only. A blank value counts as not set. If it is not set, no clip plays (`404 clip_unavailable`) and `review load` refuses an audio set ([review portal spec](specs/review-portal.md#135-load-and-storage)). The Compose stack sets the value. | none | `/audio` | No |

Sign-in and sessions have no other settings. The lifetimes of sessions and cookies are fixed ([auth spec](specs/auth.md#7-cookies-and-sessions)). A background task runs at start and then each hour. It deletes expired and idle sessions, and known devices whose last sign-in was 30 or more days ago.

## Mail

Mail is for password reset, email verification and security notices ([ADR-0004](adr/0004-authentication-and-sessions.md) section 3). Without `OT_SMTP_HOST` the API starts with a warning, mail is off, and the email endpoints return `503 email_unavailable`. The API then ignores the mail variables in this table. With it, `OT_MAIL_FROM` is required. `OT_PUBLIC_ORIGIN` is always required ([API](#api)). A blank value counts as not set. In the Compose stack, set these variables in the stack environment, except `OT_SMTP_PASSWORD_FILE` ([Compose stack](#compose-stack)). The API never logs these values, and it logs no address and no token from a mail.

The provider is Zoho ZeptoMail. Data center: US ([deploy.md, Email DNS](deploy.md#email-dns); legal check in [legal/zeptomail-us-check.md](legal/zeptomail-us-check.md)).

The mail limits are not settings. See [Mail limits and operations](building.md#mail-limits-and-operations). The DNS records for mail are in [deploy.md](deploy.md).

| Variable | Meaning | Default | Example | Secret |
|---|---|---|---|---|
| `OT_SMTP_HOST` | Host name of the SMTP relay. | none (mail off) | `smtp.example.net` | No |
| `OT_SMTP_PORT` | Port of the relay. | `587` (`starttls`), `465` (`tls`), `25` (`none`) | `587` | No |
| `OT_SMTP_TLS` | `starttls`, `tls` (TLS from the first byte) or `none`. Use `none` for a local mail catcher only. The API refuses `none` together with a password. It also refuses `none` for a host that is not `localhost` or a loopback address, unless `OT_SMTP_ALLOW_PLAINTEXT` is `true`. | `starttls` | `tls` | No |
| `OT_SMTP_ALLOW_PLAINTEXT` | Set to `true` to allow `OT_SMTP_TLS=none` to a host that is not loopback, for example a mail catcher in a container network. The API logs a warning. Never set it for a relay on the internet. | none (not allowed) | `true` | No |
| `OT_SMTP_USER` | User name. Set it together with `OT_SMTP_PASSWORD_FILE`, or set neither. | none | `apikey` | No |
| `OT_SMTP_PASSWORD_FILE` | Path of a file that holds the SMTP password. No variable holds the password ([ADR-0005](adr/0005-hosting-deployment-and-tls.md) section 7). | none | `/run/secrets/smtp_password` | No (the file is secret) |
| `OT_MAIL_FROM` | Sender of every mail: an address, or `Name <address>`. The relay must accept this sender. | none (required with `OT_SMTP_HOST`) | `Other Tongue <noreply@mail.example.net>` | No |
| `OT_MAIL_REPLY_TO` | Address for the `Reply-To` header. | none | `help@example.net` | No |

## Problem reports

A [problem report](specs/problem-report.md) becomes a public issue in `dkt01/OtherTongue`, which a GitHub App creates. The repository and the host `https://api.github.com` are fixed in the code. With none of these three variables, reports are off and the route returns `503 report_unavailable`. With only a part of them, the API does not start. A blank value counts as not set. In the Compose stack, set the first two in the stack environment. In place of `OT_GITHUB_APP_KEY_FILE`, set `OT_GITHUB_APP_KEY_SECRET_PATH` there ([Compose stack](#compose-stack)). The steps are in [Turn on problem reports](deploy.md#turn-on-problem-reports).

| Variable | Meaning | Default | Example | Secret |
|---|---|---|---|---|
| `OT_GITHUB_APP_ID` | Client ID of the GitHub App. The app ID works too. | none (reports off) | `Iv23liEXAMPLE` | No |
| `OT_GITHUB_APP_INSTALLATION_ID` | Number of the installation of the App on the repository. | none (reports off) | `12345678` | No |
| `OT_GITHUB_APP_KEY_FILE` | Path of a file that holds the private key of the App, in PEM form as GitHub gives it. No variable holds the key. A file that the API cannot read, or that holds no RSA key, stops the start. | none (reports off) | `/run/secrets/github_app_key` | No (the file is secret) |

## Planned settings

A spec names these settings, but no code reads them yet. Do not set them: the API ignores them. The build bead moves each one into the table of its part and adds it to the example file. Until then, the first column of this table is the build bead, not the name: `scripts/check-config-docs.mjs` refuses a normal row for a setting that no code reads.

No setting is planned now.

## Web app and landing site

The production builds of the web app and the landing site read no environment variables except `VITE_PLAYGROUND`. Do not set `VITE_PLAYGROUND` for a production build. The pack mode of the web build is a command argument, not a variable ([Pack mode and release check](building.md#pack-mode-and-release-check)).

| Variable | Meaning | Default | Example | Secret |
|---|---|---|---|---|
| `OT_API_URL` | The web dev server and `vite preview` send `/api` to this URL. The TalkBack tests also send `/packs` to it (`apps/web/screenreader/talkback/preview.config.ts`). The end-to-end tests set it to use a stub API (`apps/web/e2e/lib/api-stub.mjs`). | `http://127.0.0.1:8080` | `http://127.0.0.1:9000` | No |
| `VITE_PLAYGROUND` | `true` shows the keyboard playground at `/#/dev/keyboard`. Any other value, or none, leaves it out of the build. A production build must not set it (`scripts/check-playground-absent.mjs`). See [Keyboard playground](building.md#keyboard-playground). | none | `true` | No |

## DNS updater

These are the settings of `infra/dns/update.sh` ([DNS updater](deploy.md#dns-updater)). The updater refuses a whole-number setting (for example `OT_DNS_INTERVAL`) that is not a whole number. The Compose stack sets only `OT_DNS_UPDATER_TOKEN_FILE`, so the updater in the stack uses the default of each other setting. The stack supports IPv4 updates only.

| Variable | Meaning | Default | Example | Secret |
|---|---|---|---|---|
| `OT_DNS_UPDATER_TOKEN_FILE` | Path of the file with the `home-ip-updater` token. Compose `secrets:` mounts it. It is not the DNS-01 token of the ACME client service ([`OT_ACME_TOKEN_SECRET_PATH`](#certificate-job)). | none (required) | `/run/secrets/dns_updater_token` | No (the file is secret) |
| `OT_DNS_DOMAIN` | Zone of the record. | `othertongue.net` | `example.net` | No |
| `OT_DNS_SUBNAME` | Host name of the record in the zone. | `app` | `app` | No |
| `OT_DNS_IPV6` | `0` or `1`. Set `1` to keep the AAAA record too. | `0` | `1` | No |
| `OT_DNS_INTERVAL` | Seconds between checks. A whole number, at least 1. | `300` | `600` | No |
| `OT_DNS_TTL` | TTL (seconds) of a record that the updater writes. A whole number, at least 1. deSEC can set a higher minimum (see [deploy.md](deploy.md)). | `3600` | `3600` | No |
| `OT_DNS_BACKOFF_BASE` | First wait (seconds) after an error. The wait doubles on each failure in a row. Each record type has its own wait. A whole number, at least 1. | `30` | `60` | No |
| `OT_DNS_BACKOFF_MAX` | Largest wait (seconds) after an error. A whole number, at least 1. | `3600` | `1800` | No |
| `OT_DNS_IP4_URL` | IPv4 address finder (a deSEC echo service). It must return only the address as text, in 100 bytes or less. Use https. | `https://checkipv4.dedyn.io/` | `https://checkipv4.dedyn.io/` | No |
| `OT_DNS_IP6_URL` | IPv6 address finder. The same rules apply. | `https://checkipv6.dedyn.io/` | `https://checkipv6.dedyn.io/` | No |
| `OT_DNS_API` | deSEC API base. Use https. | `https://desec.io/api/v1` | `https://desec.io/api/v1` | No |
| `OT_DNS_TEST_MODE` | Tests only. `1` allows a 0 interval and a 0 back-off. It also allows plain http, only for `http://127.0.0.1` with a numeric port. | `0` | `1` | No |
| `OT_DNS_MAX_CYCLES` | Tests only. Stops the script after this number of checks. `0` means no limit. A value other than `0` needs test mode. | `0` | `1` | No |
| `OT_DNS_SLEEP_CMD` | Tests only. Command that replaces `sleep` in test mode. | `sleep` | `true` | No |

## Compose stack

`infra/compose.yaml` reads these variables ([Compose stack](deploy.md#compose-stack)). Copy `infra/.env.example` to a file `stack.env` outside the source folder ([deployment step 11](deploy.md#start-the-stack)). For Portainer, set the same values in the stack environment too. Do not put tokens or passwords in these values. Compose stops with an error if a required one is not set.

| Variable | Meaning | Default | Example | Secret |
|---|---|---|---|---|
| `OT_CADDY_IMAGE` | Caddy image name with a [release version](deploy.md#make-a-release) tag. | none (required) | `ghcr.io/example/othertongue/caddy:vX.Y.Z` | No |
| `OT_CADDY_DIGEST` | Registry SHA-256 digest of that image, without the `sha256:` prefix. | none (required) | 64 hexadecimal characters | No |
| `OT_API_IMAGE` | API image name with a [release version](deploy.md#make-a-release) tag. | none (required) | `ghcr.io/example/othertongue/api:vX.Y.Z` | No |
| `OT_API_DIGEST` | Registry SHA-256 digest of that image, without the `sha256:` prefix. | none (required) | 64 hexadecimal characters | No |
| `OT_UPDATER_IMAGE` | DNS updater image name with a tag. The tag is your own, until a release publishes that image. | none (required) | `ghcr.io/example/othertongue/dns-updater:REPLACE` | No |
| `OT_UPDATER_DIGEST` | Registry SHA-256 digest of that image, without the `sha256:` prefix. | none (required) | 64 hexadecimal characters | No |
| `OT_DNS_UPDATER_SECRET_PATH` | Absolute path of the updater token file on the Docker host. Compose mounts it as `/run/secrets/dns_updater_token`. | none (required) | `/replace/with/absolute/path/to/updater-token` | No (the file is secret) |
| `OT_HOP_NETWORK` | Name of the external internal network that the stack shares with the front proxy. | none (required) | `othertongue-hop` | No |
| `OT_FRONT_PROXY_RANGE` | Address of the front proxy on that network, in CIDR form. If the proxy has no fixed address, use the subnet of that network. Caddy reads the client address from `X-Forwarded-For` only when the request comes from here ([ADR-0013](adr/0013-tls-at-the-front-reverse-proxy.md) section 3). Never set a wider range. With a wrong value, every user has the address of the front proxy. | none (required) | `192.0.2.10/32` | No |
| `OT_DATABASE_URL_SECRET_PATH` | Absolute path on the Docker host of the file with the database URL of the API. Compose mounts it as `/run/secrets/database_url` ([secret files](deploy.md#database-secret-files)). | none (required) | `/replace/with/absolute/path/to/database-url` | No (the file is secret) |
| `OT_POSTGRES_PASSWORD_SECRET_PATH` | Absolute path of the file with the password of the PostgreSQL superuser. PostgreSQL reads it only at its first start. | none (required) | `/replace/with/absolute/path/to/postgres-password` | No (the file is secret) |
| `OT_POSTGRES_APP_PASSWORD_SECRET_PATH` | Absolute path of the file with the password of the `othertongue` role, which the API uses. PostgreSQL reads it only at its first start. The database URL holds the same password. | none (required) | `/replace/with/absolute/path/to/postgres-app-password` | No (the file is secret) |
| `OT_SMTP_PASSWORD_SECRET_PATH` | Absolute path of the file with the SMTP password on the Docker host. Compose mounts it as `/run/secrets/smtp_password`. Set it when you set `OT_SMTP_USER` ([Turn on mail](deploy.md#turn-on-mail)). | `/dev/null` (an empty file) | `/replace/with/absolute/path/to/smtp-password` | No (the file is secret) |
| `OT_GITHUB_APP_KEY_SECRET_PATH` | Absolute path of the file with the private key of the GitHub App on the Docker host. Compose mounts it as `/run/secrets/github_app_key`. Set it together with the other two [problem report](#problem-reports) variables. | `/dev/null` (an empty file) | `/replace/with/absolute/path/to/github-app-key.pem` | No (the file is secret) |
| `OT_EDGE_SUBNET_PREFIX` | First three numbers of the `/24` subnet of the network between Caddy and the API. Caddy has the address `.2` in it. Set it only if Docker says that the subnet overlaps another one. | `172.30.80` | `172.30.90` | No |

The Compose file also uses these variables for the API. Their rows are in [API](#api), [Mail](#mail), [Problem reports](#problem-reports) and [Audio mirror](#audio-mirror):

- `OT_PUBLIC_ORIGIN` (in [API](#api)). The API and the stack require it, also when mail is off.
- `OT_SMTP_HOST`, `OT_SMTP_PORT`, `OT_SMTP_TLS`, `OT_SMTP_ALLOW_PLAINTEXT`, `OT_SMTP_USER`, `OT_MAIL_FROM` and `OT_MAIL_REPLY_TO`. They are optional. Mail is off without `OT_SMTP_HOST`.
- `OT_CONTACT_EMAIL` (in [API](#api)). It is optional.
- `OT_GITHUB_APP_ID` and `OT_GITHUB_APP_INSTALLATION_ID` (in [Problem reports](#problem-reports)). They are optional.
- `OT_AUDIO_MIRROR_DIR` (in [Audio mirror](#audio-mirror)). It is optional for the stack.
- `OT_MIN_APP_BUILD` (in [API](#api)). It is optional. The API gets it only when it is set. Do not set an empty value: the API does not start with an empty value. See [Minimum app build](deploy.md#minimum-app-build).

The Compose file sets these variables of the services itself, so do not set them in the stack environment:

- API: `OT_API_ADDR=0.0.0.0:8080`, `OT_LOG_FORMAT=json` and `OT_DATABASE_URL_FILE=/run/secrets/database_url` ([API](#api)).
- API: `OT_AUDIO_DIR=/audio`, the mount of `OT_AUDIO_MIRROR_DIR` ([API](#api)).
- API: `OT_SMTP_PASSWORD_FILE=/run/secrets/smtp_password`, only when `OT_SMTP_PASSWORD_SECRET_PATH` is set.
- API: `OT_GITHUB_APP_KEY_FILE=/run/secrets/github_app_key`, only when `OT_GITHUB_APP_KEY_SECRET_PATH` is set.
- API: `OT_TRUSTED_PROXY`, the fixed address of Caddy (`172.30.80.2` by default) ([API](#api)).
- PostgreSQL: `POSTGRES_PASSWORD_FILE=/run/secrets/postgres_password`.

The Caddyfile has one setting, `OT_FRONT_PROXY_RANGE`. The Compose file passes it to Caddy.

## Certificate job

These are the settings of the ACME client service (`infra/acme/compose.yaml`) and of its daily job (`infra/acme/renew-cert.sh`). See [Certificate (ACME client)](deploy.md#certificate-acme-client). They are in the file `acme.env` in the job folder on the host, not in the stack environment. Copy `infra/acme/acme.env.example` to make it. Only root may write the file. The shell and Compose both read it, so put quotes around a value that has spaces. The job ignores the same variables in its own environment.

These names replace `OT_ACME_CA`, `OT_ACME_EMAIL` and `OT_DNS_CHALLENGE_TOKEN_FILE` of [ADR-0005](adr/0005-hosting-deployment-and-tls.md) section 7 ([ADR-0013](adr/0013-tls-at-the-front-reverse-proxy.md) section 6).

| Variable | Meaning | Default | Example | Secret |
|---|---|---|---|---|
| `OT_ACME_CA` | The Let's Encrypt endpoint: `letsencrypt-staging` for a test, `letsencrypt` for production. The job refuses any other value. | none (required) | `letsencrypt-staging` | No |
| `OT_ACME_EMAIL` | Contact address of the ACME account. It is optional. | none | `admin@example.net` | No |
| `OT_ACME_TOKEN_SECRET_PATH` | Absolute path of the file with the `caddy-acme` token on the Docker host. Compose mounts it as `/run/secrets/acme_dns_token`. | none (required) | `/replace/with/absolute/path/to/acme-token` | No (the file is secret) |
| `OT_ACME_ACCOUNT_DIR` | Absolute path of the host folder for the client storage: the ACME account key, and the client copy of the certificate and key. You make it by hand. | none (required) | `/replace/with/absolute/path/to/acme-account` | No (the folder is secret) |
| `OT_ACME_CERT_DIR` | Absolute path of the certificate folder that the front proxy reads. The job writes `fullchain.pem` and `privkey.pem` there. You make it by hand. | none (required) | `/replace/with/absolute/path/to/app-cert` | No (the key file is secret) |
| `OT_ACME_PROXY_CONTAINER` | Name of the front proxy container. | none (required) | `replace-with-proxy-container-name` | No |
| `OT_ACME_PROXY_TEST_CMD` | Command in that container that tests the proxy config. It must exit with an error if the config is bad. The job splits it at spaces. It uses no shell, so quotes and pipes do not work inside it. | none (required) | `replace-with-config-test-command` | No |
| `OT_ACME_PROXY_RELOAD_CMD` | Command in that container that reloads the config without a restart. The same split rule applies. | none (required) | `replace-with-reload-command` | No |
| `OT_ACME_DOCKER` | Absolute path of the `docker` program on the host. | `/usr/bin/docker` | `/usr/local/bin/docker` | No |
| `OT_ACME_OPENSSL` | Absolute path of the `openssl` program on the host. | `/usr/bin/openssl` | `/usr/local/bin/openssl` | No |
| `OT_ACME_FLOCK` | The `flock` program on the host, for the lock of the job. If the job does not find it, it uses a lock folder, which is weaker, and says so in the log. | `flock`, found on the job's `PATH` | `/usr/local/bin/flock` | No |

The domain (`app.othertongue.net`), the renewal limit (30 days), the DNS propagation wait (3 minutes) and the numbers of the user and group (10002) are fixed in `infra/acme/compose.yaml`. They are not settings.

## Audio mirror

This is the setting of the [audio mirror](deploy.md#audio-mirror) (`infra/audio-mirror/compose.yaml`). On the host, it is in the file `.env` in the job folder of the mirror. For audio review, set the same value also for the [Compose stack](#compose-stack).

| Variable | Meaning | Default | Example | Secret |
|---|---|---|---|---|
| `OT_AUDIO_MIRROR_DIR` | Absolute path of the folder of the [audio mirror](deploy.md#audio-mirror) on the Docker host. You make it by hand, with owner 10003. Docker makes a missing one with owner root, and then the mirror job cannot write it. It is the only folder that the job can write. The [Compose stack](#compose-stack) mounts it read-only at `/audio` in the API. Without the value, the stack has an empty volume there, so no clip plays. | none (required for the mirror job; optional for the app stack) | `/replace/with/absolute/path/to/audio-mirror` | No |

The GitHub repository, the branch (`main`), the size limit of one file (20 MiB) and the numbers of the user and group (10003) are fixed. They are not settings.

## Database backup

These are the settings of `infra/backup/backup.sh` and `offsite.sh` ([Database backups](deploy.md#database-backups)). On the host, they are in the file `backup.env` in the job folder. Only root may write the file. The script reads it with the shell, so put quotes around a value that has spaces. Environment variables with these names have no effect on `backup.sh` or `offsite.sh`: set them in `backup.env`. `infra/backup/restore-test.sh` has no settings file. It reads `OT_BACKUP_DOCKER` and `OT_BACKUP_AGE_IMAGE` from its environment.

| Variable | Meaning | Default | Example | Secret |
|---|---|---|---|---|
| `OT_BACKUP_DIR` | Absolute path of the folder for the encrypted dumps. You make it by hand. | none (required) | `/replace/with/absolute/path/to/backups` | No |
| `OT_BACKUP_AGE_RECIPIENT` | The public `age` key. The script encrypts each dump to it. Never put the private key here, or anywhere on this host. | none (required) | `age1replacewithyourpublickey` | No |
| `OT_BACKUP_CONTAINER` | Name of the PostgreSQL container of the stack. | none (required) | `replace-with-postgres-container-name` | No |
| `OT_BACKUP_AGE_IMAGE` | Name of the local `age` image that you build from `infra/backup/Dockerfile`. The scripts never pull it. | `othertongue-backup-age:local` | `othertongue-backup-age:local` | No |
| `OT_BACKUP_DOCKER` | The `docker` program. For `backup.sh`, an absolute path. | `/usr/bin/docker` (`backup.sh`), `docker` (`restore-test.sh`) | `/usr/local/bin/docker` | No |
| `OT_OFFSITE_REMOTE` | rclone remote and folder of the off-site copy. It needs a folder after the colon. | `otdropbox:dumps` | `otdropbox:dumps` | No |
| `OT_OFFSITE_RCLONE_DIR` | Absolute path of the folder with `rclone.conf`. Only root may write them. rclone saves the token there. | `rclone` in the job folder | `/replace/with/absolute/path/to/backup-job/rclone` | No (the file in it is secret) |
| `OT_OFFSITE_RCLONE_IMAGE` | The rclone image. `offsite.sh` never pulls it. | The pinned reference in `offsite.sh` | `rclone/rclone:<version>@sha256:<digest>` | No |
| `OT_OFFSITE_MAX_DELETE` | The most off-site dumps that one run can delete. If more are due, it deletes none and fails. | `5` | `20` | No |

The database name (`othertongue`), the retention (7 daily, 4 weekly and 6 monthly dumps) and the 183-day limit are fixed in `backup.sh`. The 55-day limit of the off-site copy is fixed in `offsite.sh`. They are not settings. [Database backups](deploy.md#database-backups) gives the rules.

## Upgrade script

These are the optional settings of `infra/upgrade/upgrade.sh` ([Update to a newer release](deploy.md#update-to-a-newer-release)). Set them in the environment of the command, not in `stack.env`.

| Variable | Meaning | Default | Example | Secret |
|---|---|---|---|---|
| `OT_UPGRADE_STACK_ENV` | Path of `stack.env`. Needed only if the stack has no API container. | The label of the API container | `/replace/with/absolute/path/to/stack.env` | No |
| `OT_UPGRADE_COMPOSE` | Absolute path of the `infra/compose.yaml` of the running release. Needed only if the stack has no API container. | The label of the API container | `/replace/with/absolute/path/to/source/infra/compose.yaml` | No |
| `OT_UPGRADE_BACKUP` | Absolute path of `backup.sh`. | `backup-job/backup.sh` next to `stack.env` | `/replace/with/absolute/path/to/backup-job/backup.sh` | No |
| `OT_UPGRADE_TRIES` | The number of checks of the new stack, 5 seconds apart, before the script fails. | `24` | `60` | No |

## Development and tests

The running API does not read these variables. [Database](building.md#database) and [Mail tests](building.md#mail-tests) tell you how to start the services. [End-to-end tests](building.md#end-to-end-tests) tells you when to set `OT_E2E_PORT`. [Tests against the real API](building.md#tests-against-the-real-api) need `DATABASE_URL` and `OT_TEST_SMTP_HOST`.

| Variable | Meaning | Default | Example | Secret |
|---|---|---|---|---|
| `DATABASE_URL` | Database for development and tests: `cargo test`, `sqlx`, `cargo sqlx`, the query macros at compile time and `npm run test:e2e:api`. Each `#[sqlx::test]` test and each `test:e2e:api` run makes its own database, so the role needs `CREATEDB`. | none (required for `cargo test` and `test:e2e:api`) | `postgres://postgres:dev-only@127.0.0.1:5432/postgres` | Yes |
| `SQLX_OFFLINE` | `true` makes `cargo build`, `clippy` and `test` compile the queries from `.sqlx/`, not from a live database. CI sets it. Set it when `DATABASE_URL` names a database without the current migrations. | none | `true` | No |
| `OT_TEST_SMTP_HOST` | Host of Mailpit. Without it, the Mailpit tests print `SKIPPED` and pass on your machine. When `CI` is set, they fail instead. `npm run test:e2e:api` fails without it, and takes only a loopback host. | none | `127.0.0.1` | No |
| `OT_TEST_SMTP_PORT` | SMTP port of Mailpit. | `1025` | `1025` | No |
| `OT_TEST_MAILPIT_HTTP_PORT` | HTTP port of Mailpit. | `8025` | `8025` | No |
| `OT_E2E_PORT` | First of the 3 ports of the end-to-end tests: the web app, then the stub API (+1), then the voice check page (+2). The tests against the real API use the first 2: the web app, then the API. A whole number from 1024 to 65533. An empty value means 4174. Any other value stops the run. | `4174` | `5200` | No |
| `CADDY_TEST_IMAGE` | The Caddy image that `sh infra/compose-test.sh` runs ([Check and test](building.md#check-and-test)). | `ot-compose-caddy-test:local` | `ot-compose-caddy-test:3hxo` | No |
| `OT_STACK_IMAGE` | The Caddy image that `npm run test:e2e:stack` runs ([Tests against the Caddy image](building.md#tests-against-the-caddy-image)). | `othertongue-caddy` | `caddy-test` | No |
| `OT_STACK_URL` | Set by `scripts/stack-e2e.mjs` for its Playwright run: the address of the Caddy container. Do not set it. | none | (set by the script) | No |
| `OT_STACK_PUBLIC_KEY` | Set by `scripts/stack-e2e.mjs` for its Playwright run: the public key of the throwaway signature. Do not set it. | none | (set by the script) | No |
| `ADB` | The `adb` program of the [TalkBack tests](building.md#talkback). Set it when `adb` is not on the `PATH`. | `adb` | `C:/platform-tools/adb.exe` | No |
| `ANDROID_SERIAL` | The phone of the [TalkBack tests](building.md#talkback), when more than one device is connected. `adb` reads it. Do not put the value in a file of the repository, a log or a pull request. | none (the one connected device) | (the serial that `adb devices` shows) | No |
| `OT_GATE` | `off` makes the [gate commands](building.md#gate-output), such as `npm test`, print the output of the tool as it is, with no log file. Any other value has no effect. The gate sets `off` for the commands that it starts. | none | `off` | No |
| `OT_GATE_ROOM` | `off` stops the [warning for low disk or memory](building.md#room-for-the-gates) of the heavy gates and of `npm run gates`. It also stops both waits of a heavy gate: the wait for free memory and the wait after a recent start. Any other value has no effect. | none | `off` | No |
| `OT_GATE_SLOTS` | Number of [heavy gates](building.md#heavy-gate-slots) that can run at the same time on one machine. A whole number from 0 to 99. `0` turns the limit off. Any other value gives 3 and a message. | `3` | `2` | No |
| `OT_GATE_SLOT_SPACE` | Tests only. A number that gives the [gate slots](building.md#heavy-gate-slots) other names, so that a test does not take a real slot. A whole number from 1 to 65436; any other value gives the default and a message. | `31300` | `31400` | No |
| `OT_GATE_SLOT_HELD` | Set by `scripts/gate.mjs` for the commands that it starts, so that they take no second slot. Do not set it. | none | (set by the script) | No |
| `CODEX_HOME` | A variable of Codex: its settings folder. `scripts/usage-limits.mjs` reads the session files under it ([Usage limits](building.md#usage-limits)). | `~/.codex` | `/replace/with/codex/folder` | No |
| `CLAUDE_CONFIG_DIR` | A variable of Claude Code: its settings folder. `scripts/usage-limits.mjs` reads and writes its state file there ([Usage limits](building.md#usage-limits)). | `~/.claude` | `/replace/with/claude/folder` | No |
| `OT_HOOK_BRANCH` | Tests only. Branch name that the [agent hooks](../.claude/hooks/README.md) use in place of the branch from Git. The hooks read it only when `NODE_ENV` is `test`. | none | `bead/x` | No |
| `OT_HOOK_PLATFORM` | Tests only. Platform name that the [agent hooks](../.claude/hooks/README.md) use in place of the real one. `win32` turns on the Windows rules. The hooks read it only when `NODE_ENV` is `test`. | none | `win32` | No |
| `GITHUB_TOKEN` | Token for the [audio release checks](building.md#audio-release-checks) (`release-cli.ts`). It only raises the rate limit of the public reads. CI passes the token of the job. | none | (set by GitHub Actions) | Yes |
| `CERTSPOTTER_API_KEY` | API key of the certificate search for the [certificate monitor](operations.md#certificate-monitor). It only raises the request limit. The workflow takes it from the repository secret of the same name. | none | (from SSLMate) | Yes |
| `GITHUB_REPOSITORY` | `owner/name` of the repository whose releases `release-cli.ts` and the [pack build](building.md#pack-audio) (`npm run content:pack`, and the `dev` and `build` scripts of `apps/web`) read. GitHub Actions sets it. | `dkt01/OtherTongue` | `owner/name` | No |
