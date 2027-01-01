# Deployment

To put the app on a host, start at [Deploy the stack](#deploy-the-stack-alpha-0). It gives the steps in order and links to the other parts of this page. Before users get accounts, also do [Add accounts and backups](#add-accounts-and-backups-alpha-1).

## Deploy the stack (Alpha 0)

These steps go from a clean NAS to a running app. They assume this:

- The host is a Linux NAS with Docker, Docker Compose 2.23.1 or later, Portainer, `openssl`, `curl` and a task scheduler that can run a script as root. You can open a root shell on it, for example with SSH.
- A front reverse proxy already runs on the host and owns public ports 80 and 443.
- You own the DNS zone at deSEC, and you have the two tokens of [Tokens](#tokens).

Docker Desktop on Windows or macOS is not tested as a deploy host. To only try the web app on your own computer, see [Caddy image](#caddy-image).

Alpha 0 stores learner progress on the device only. But `infra/compose.yaml` runs the API and PostgreSQL too, so these steps deploy them. The API is then reachable from the internet. Sign-up needs an invite code. Do not [make an invite code](#make-an-invite-code) before [Add accounts and backups](#add-accounts-and-backups-alpha-1) tells you to. Without a code, no person can sign up.

Never put a token or a password in the repository or in a stack variable. Never put one in a command line or in a chat. In the commands, replace each `/path/to/...` with your own absolute path. Replace each `<...>` with your own value.

### Prepare

1. Set up the [DNS records](#dns-records-at-desec), the [router](#router-steps) and the [LAN DNS record](#lan-dns-record). Router steps 5 and 6 need the running stack. Do router step 6 in step 14, and router step 5 in step 16.
2. [Make a release](#make-a-release), or choose one that exists. Alpha 0 needs an [alpha release](#alpha-and-strict-releases). From the summary of its release run, note the version tag, the Caddy digest and the API digest.
3. On the NAS, as root, check the host:

   ```sh
   docker compose version
   uname -m
   ```

   The Compose version must be 2.23.1 or later. Portainer has its own Compose, so use a current Portainer too. `uname -m` must print `x86_64`, because a release builds Caddy for amd64 only. For another value, stop and ask the human.

4. On the NAS, get the files of the release into a new folder for that version. This is the source folder of the release. Run each command that names a file in `infra/` from this folder:

   ```sh
   VERSION=vX.Y.Z-alpha.N
   mkdir -p "/path/to/othertongue-src/$VERSION" && cd "/path/to/othertongue-src/$VERSION"
   curl -fsSL "https://github.com/dkt01/OtherTongue/archive/refs/tags/$VERSION.tar.gz" | tar xz --strip-components=1
   ```

### Publish the DNS updater image

A release does not publish the [DNS updater](#dns-updater) image yet (bead OtherTongue-uei.65). Do these steps on a computer with Docker and a clone of the repository, not on the NAS. The NAS then never holds a token that can write packages.

5. Make a GitHub token with `write:packages`. Sign in to GHCR. The command asks for the token, so it stays out of the shell history:

   ```sh
   docker login ghcr.io -u <your GitHub user name>
   ```

6. Build and push the image from the release tag:

   ```sh
   VERSION=vX.Y.Z-alpha.N
   git fetch origin --tags && git checkout "$VERSION"
   docker build --platform linux/amd64 -t "ghcr.io/dkt01/othertongue/dns-updater:$VERSION-manual" infra/dns
   docker push "ghcr.io/dkt01/othertongue/dns-updater:$VERSION-manual"
   ```

   The `-manual` suffix keeps this tag apart from the tags of a release. The last line of the push output has `digest: sha256:...`. Note this digest. Then run `docker logout ghcr.io`.

### Prepare the host

7. Do this step only if the GHCR packages are private.
   - Make a second GitHub token with `read:packages` only.
   - On the NAS, run `docker login ghcr.io -u <your GitHub user name>`. Paste the token when the command asks. Step 12 needs this sign-in.
   - If you use Portainer, open **Registries** and add a custom registry with the address `ghcr.io`.
   - In that registry, turn on authentication. Enter your user name and the same token.
8. Make the [database secret files](#database-secret-files). Keep their folder for the next step.
9. Make the updater token file in the same folder. Use bash. Paste the `home-ip-updater` token when the command asks:

   ```bash
   (umask 077; read -rs -p 'home-ip-updater token: ' T && printf '%s' "$T" > /path/to/secrets/updater-token)
   chown 10001 /path/to/secrets/updater-token
   chmod 400 /path/to/secrets/updater-token
   ```

10. Make the network between the front proxy and Caddy. The stack uses two subnets:
    - `172.30.81.0/29` for this network. You can choose another small subnet.
    - `172.30.80.0/24` for the network between Caddy and the API. The Compose file makes it.

    First, list the subnets that the host uses now:

    ```sh
    docker network ls -q | xargs docker network inspect --format '{{.Name}} {{range .IPAM.Config}}{{.Subnet}} {{end}}'
    ip -4 route
    ```

    No line may overlap one of the two subnets. If `172.30.80.0/24` is in use, choose a free `/24` subnet. In step 11, set `OT_EDGE_SUBNET_PREFIX` to its first three numbers, for example `172.30.90`.

    Then make the network:

    ```sh
    docker network create --internal --subnet 172.30.81.0/29 othertongue-hop
    ```

    Connect the front proxy container to this network. Put the connection in the Compose file or the stack of the proxy. Then the connection stays when the proxy container is made again. Do not connect any other container. The proxy reaches Caddy at `http://othertongue-app-caddy:8081`. See [ADR-0013 section 3](adr/0013-tls-at-the-front-reverse-proxy.md#3-trust-boundary-and-the-plain-http-hop).

### Start the stack

11. Copy `infra/.env.example` to a file `stack.env` outside the source folder. Set these variables. Keep the commented lines commented, except `OT_EDGE_SUBNET_PREFIX` if step 10 tells you to set it. The [configuration reference](configuration.md#compose-stack) explains each variable.

    | Variable | Value |
    |---|---|
    | `OT_CADDY_IMAGE`, `OT_CADDY_DIGEST` | `ghcr.io/dkt01/othertongue/caddy:<version>` and the Caddy digest without `sha256:` |
    | `OT_API_IMAGE`, `OT_API_DIGEST` | `ghcr.io/dkt01/othertongue/api:<version>` and the API digest without `sha256:` |
    | `OT_UPDATER_IMAGE`, `OT_UPDATER_DIGEST` | `ghcr.io/dkt01/othertongue/dns-updater:<version>-manual` and the digest of step 6 without `sha256:` |
    | `OT_DNS_UPDATER_SECRET_PATH` | `/path/to/secrets/updater-token` |
    | `OT_DATABASE_URL_SECRET_PATH` | `/path/to/secrets/database-url` |
    | `OT_POSTGRES_PASSWORD_SECRET_PATH` | `/path/to/secrets/postgres-password` |
    | `OT_POSTGRES_APP_PASSWORD_SECRET_PATH` | `/path/to/secrets/postgres-app-password` |
    | `OT_HOP_NETWORK` | `othertongue-hop` |
    | `OT_FRONT_PROXY_RANGE` | The subnet of step 10, or the fixed address of the proxy on that network with `/32` |
    | `OT_PUBLIC_ORIGIN` | `https://app.othertongue.net` |

    Each path is a path on the Docker host, also when Portainer runs on another computer. Mail stays off in Alpha 0.

12. Pull the images of the release, and start the stack.

    On the NAS, as root, define this shell function. All later `otc` commands on this page use it. Define it again in each new shell. Set `SRC` to the source folder of the release that is deployed:

    ```sh
    STACK_ENV=/path/to/stack.env
    SRC=/path/to/othertongue-src/vX.Y.Z-alpha.N
    otc() { docker compose --env-file "$STACK_ENV" -p othertongue -f "$SRC/infra/compose.yaml" "$@"; }
    ```

    Check the files and pull the images:

    ```sh
    otc config --quiet
    otc pull
    ```

    Then start the stack in one of these two ways.

    **Portainer.** Portainer reads files from the computer that runs your browser, not from the NAS.
    - Copy `stack.env` and `infra/compose.yaml` of the source folder to that computer. They hold no secrets.
    - In Portainer, open **Stacks** and click **Add stack**. Name it `othertongue`.
    - Choose **Web editor** and paste `infra/compose.yaml`.
    - Load `stack.env` as the environment variables. As an alternative, paste its lines in the advanced mode of the environment variables.
    - Click **Deploy the stack**. Then delete the two copies.

    With Portainer, change a variable in the stack environment and also in `stack.env` on the NAS. The `otc` commands read `stack.env`.

    **Compose CLI.** Run `otc up -d`.

    At the first start, PostgreSQL makes the role `othertongue` and a database of the same name that this role owns. The role is not a superuser. Then the API starts and applies the migrations. `otc down -v` deletes this database.

13. Check the containers. All four must run, and none may restart again and again. Run `otc ps`, or look at the container list in Portainer. Then read the logs. Run `otc logs <service>`, or open the container and its **Logs** in Portainer:
    - `postgres`: the status is `healthy`.
    - `api`: `database ready`, then `listening`. A line that says mail is off is correct.
    - `caddy`: no line with the level `error`.
    - `updater`: `A record of app.othertongue.net set to <address>`, or `A record is current`. For an error, see [Watch the logs](#watch-the-logs).
14. Do router step 6 in [Router steps](#router-steps). It checks that public DNS gives the public address of the home connection.

### Add the certificate and check the app

15. [Set up the front proxy](#caddy-behind-the-front-proxy), all its numbered steps in order. They send you to the [certificate job](#certificate-acme-client): first the staging certificate, then the production certificate and the daily job. The certificate settings are in the job, not in Caddy. The last step needs the [certificate monitor](operations.md#certificate-monitor). If it does not run yet, write that down. You can continue with these steps. Before real users use the app, get a decision from the owner.
16. Do router step 5 in [Router steps](#router-steps). On a phone with Wi-Fi off, `https://app.othertongue.net` must load with no certificate warning, and `https://app.othertongue.net/api/health` must show `"status":"ok"`.
17. In a desktop browser, open the app and then the developer console. It must show no Content Security Policy error.
18. Check that the API sees the real client address: do the steps in [Client address](#client-address). A wrong `OT_FRONT_PROXY_RANGE` gives no error at the start, so do not skip this.
19. Install the app on a phone (iPhone: Safari, **Share**, **Add to Home Screen**. Android: Chrome, **Install app**) and on a desktop browser. Finish one lesson. Turn on airplane mode, close the app and open it again. It must start, and your progress must be there.

### Update to a newer release

**Use `infra/upgrade/upgrade.sh`.** This applies to a person and to an agent that helps with a deployment. [Update by hand](#update-by-hand) is only for a stack that Portainer manages, or if the script cannot run.

The script is for a stack that you started with the Compose CLI. It does not change the stack definition of Portainer.

1. [Make a release](#make-a-release). From the summary of its release run, copy the Caddy digest and the API digest.
2. On the NAS, as root, get the script again for each update. Get it from the tag of the release that you update to. That release must contain the script. Put the script outside the source folders. In the command, `vX.Y.Z-alpha.N` is that tag:

   ```sh
   curl -fsSL -o /path/to/upgrade.sh https://raw.githubusercontent.com/dkt01/OtherTongue/vX.Y.Z-alpha.N/infra/upgrade/upgrade.sh
   ```

3. Read the [upgrade notes](operations.md#upgrade-notes).
4. On the NAS, as root:

   ```sh
   sh /path/to/upgrade.sh vX.Y.Z-alpha.N <Caddy digest> <API digest>
   ```

   The script finds `stack.env` and `compose.yaml` of the running stack on the labels of the API container. It gets the source folder of the release, checks the new variables and pulls the images. Then it says if the database migrations or the upgrade notes changed, and asks to continue. `-y` skips the question. After a yes, it runs `backup.sh`, changes the four image and digest variables, starts the stack and checks it. The old file stays as `stack.env.before-<new version>`.

   Up to the question, the running stack and `stack.env` do not change. The script does not run without a backup job at `backup-job/backup.sh` next to `stack.env`. For another place, set `OT_UPGRADE_BACKUP` to the absolute path. If the stack has no API container, set `OT_UPGRADE_STACK_ENV` and `OT_UPGRADE_COMPOSE` to the two files.

   If the run fails, it prints an upgrade report and saves it as `upgrade-report.txt` next to `stack.env`. The report has the failed step, the error, the state of the stack, the image lines of `stack.env` and the containers. It also has the output of the failed command and the last log lines. It keeps only some fields of a Caddy request line. It drops the `DETAIL`, `STATEMENT`, `CONTEXT` and `QUERY` lines of PostgreSQL. It replaces IP addresses and email addresses. It can still hold text that a user of the app sent, and host paths. The log part has the mark "Untrusted log data". Read the report, then paste it into an agent session. Do not put it in an issue or the repository.

5. Do each thing that the last lines of the output tell you. The script does not publish an updater image ([Publish the DNS updater image](#publish-the-dns-updater-image)) and does not update a job folder ([certificate job](#update-the-job), [backup job](operations.md#update-the-backup-job), [mirror job](operations.md#update-the-mirror-job)).
6. Do deploy step 19 on a phone.

To go back, first read [Roll back to an earlier version](#roll-back-to-an-earlier-version). It can be necessary to change settings before you start the older release. Then run the command after `To go back:` in the output. It is the same script with the earlier version and digests.

#### Update by hand

Use this list only if the script cannot do the update. In this list, "deploy step" means a numbered step of [Deploy the stack](#deploy-the-stack-alpha-0).

1. Read the [upgrade notes](operations.md#upgrade-notes). If the database holds user data, run a [backup](#database-backups) first.
2. Do deploy steps 2 and 4 for the new version. This makes a new source folder.
3. If `infra/dns/` changed, publish a new updater image (deploy steps 5 and 6). If it did not change, keep the updater variables.
4. In `stack.env`, set the image and digest variables to the new values. Add each new variable of the new `infra/.env.example`.
5. Set `SRC` to the new source folder, and define `otc` again (deploy step 12). Run `otc config --quiet`. Then run `otc pull`.
6. Start the new release:
   - Portainer: open the stack `othertongue` and its **Editor**. Paste the new `infra/compose.yaml`. Make the same variable changes as in item 4. Then click **Update the stack**.
   - Compose CLI: run `otc up -d`.
7. Do deploy steps 13, 16 and 18 again.
8. If files in `infra/acme/` changed, [update the certificate job](#update-the-job). If you have the backup job and `infra/backup/` changed, [update the backup job](operations.md#update-the-backup-job). If you use the audio mirror and `infra/audio-mirror/` changed, [update the mirror job](operations.md#update-the-mirror-job).

To go back to an older release, follow [Roll back to an earlier version](#roll-back-to-an-earlier-version).

## Add accounts and backups (Alpha 1)

These steps take a running stack to the state where you can invite users. The stack of [Deploy the stack](#deploy-the-stack-alpha-0) already runs the API and PostgreSQL. These steps add the settings, the backups and the first accounts. In this list, "deploy step" means a numbered step of that section.

Do the steps in order. Do not send an invite code to another person before step 13.

### Release and settings

1. Deploy the newest release.
   - For a new host, do all deploy steps.
   - For a running stack, [update to the newer release](#update-to-a-newer-release). The script backs up the user data. If you have no backup job yet, [update by hand](#update-by-hand). Then skip the backup only if the database holds no user data.
   - A release for users with accounts must be signed. See [Pack signature](building.md#pack-signature) and [Make a release](#make-a-release).

   After the stack starts, run `curl -sI https://<app host>/packs/te-core/manifest.sig`. The answer must be `200`. If it is not, stop. The release is not signed. Make sure that the release tag has the public keys in `signing-keys.json`. Make sure that the `release` environment has the secret ([Pack signature](building.md#pack-signature)). Then make a new release and do this step again.
2. Check the first start of the database and the API. Run `otc ps` and `otc logs api` ([the `otc` function](#start-the-stack)). Check that the `postgres` status is `healthy`. The API log shows `database ready`, then `listening`. The API applies the database migrations at each start. If the API restarts again and again, read its log. Do not delete the database volume if it holds accounts.
3. Check that the API sees the real client address (deploy step 18). The sign-in limits count by this address.
4. Set [`OT_CONTACT_EMAIL`](configuration.md#api) in `stack.env`, and in the Portainer stack environment if you use Portainer. Use a contact address that anyone may read. Start the stack again (`otc up -d`, or **Update the stack**). Then open the app and choose to create an account. On the create-account screen, follow the link to the privacy note. The privacy note must show the address.
5. [Turn on mail](#turn-on-mail). Without mail, users cannot verify an email address or reset a password by email. To let users report a problem, also [turn on problem reports](#turn-on-problem-reports).

### Backups

6. [Make the key pair](#1-make-the-key-pair) on your own computer, not on the host.
7. [Set up the job on the host](#2-set-up-the-job-on-the-host). The first run must print `backup: wrote` and a file name.
8. [Schedule the daily backup](#3-schedule-the-daily-backup), with the notice for a failed run turned on.
9. Set up the [off-site copy](#4-set-up-the-off-site-copy). It changes the command of the daily task. The [Alpha 1 privacy note](legal/alpha-1-privacy-note.md) tells users that this copy exists.
10. [Run the restore test](operations.md#run-the-restore-test) on your own computer, with the newest dump from the off-site copy. It must print `restore-test: passed`.

### Accounts

11. Test with your own account.
    - [Make an invite code](#make-an-invite-code).
    - On a phone with Wi-Fi off, open the app and create an account with the code. Give an email address. Save the recovery codes.
    - Open the link in the verification mail.
    - Finish one lesson. Then sign in on a second device. The progress must show there.
    - Sign out. On the sign-in screen, ask for a password reset. The reset mail must arrive, and the new password must work.
12. The next day, check that the scheduled task made a new dump, and that the off-site copy has it. Then run the restore test again. This dump holds your account.
13. Check the milestone bead (OtherTongue-6l7.162). The [Alpha 1 milestone](plan.md) has more conditions than this list, for example the certificate monitor and the lesson audio. Then invite the users. Make one code for each person. Send each code as [Make an invite code](#make-an-invite-code) describes.

To start content reviews by a native speaker, follow the [review portal guide](review-portal.md#admin-steps). Set up the [recurring review purge](#recurring-review-purge) first.

## Voice check page (GitHub Pages)

The [device voice check page](../apps/web/voice-check/README.md) is a temporary test page, not part of the app. It is the only thing that this project publishes to GitHub Pages. The workflow `.github/workflows/voice-check-pages.yml` builds it and publishes it. It runs only when a person starts it, and only from `main`. The address is `https://dkt01.github.io/OtherTongue/`. A person must first set the Pages source to **GitHub Actions** in the repository settings. The page README has the steps to publish it and to remove it. All GitHub Pages sites of the account share one origin, so the page must stay free of personal data and secrets.

## Make a release

CI publishes images only when a person publishes a GitHub release with a version tag ([ADR-0014](adr/0014-publish-only-from-a-github-release.md)). A pull request and a push to `main` build and test, and publish nothing. A tag push without a release publishes nothing.

A release publishes the [Caddy image](#caddy-image) (with the web app and the content packs) and the [API image](#api-image). It does not publish the [DNS updater](#dns-updater) image yet (bead OtherTongue-uei.65). The release has no files attached.

### Before the first release

Do this once (bead OtherTongue-uei.64; ADR-0014 section 5, rule 3, and section 7):

- Make the `release` environment. Set yourself as the required reviewer. Allow deployment from tags `v*` only.
- Add the two tag rulesets for `v*` tags.
- Set the default permission of `GITHUB_TOKEN` to read-only.

**Do not publish a release before the environment exists.** GitHub makes a missing environment by itself, with no protection. The images are then published with no approval.

A release signs the content pack manifests with a private key that only you make ([Pack signature](building.md#pack-signature)). The repository holds the public keys for the current key and the next key. To replace a key, follow [Rotate or revoke a key](building.md#rotate-or-revoke-a-key). Each release now signs its packs, and fails if the secret is missing or does not match the list. An Alpha 1 release must be signed ([ADR-0002](adr/0002-offline-storage-and-sync.md), "Signature", rule 7).

### Versions

| Tag | Pre-release flag (**Set as a pre-release**) | Content packs |
|---|---|---|
| `vX.Y.Z`, for example `v0.1.0` | Off | Strict: no draft lessons |
| `vX.Y.Z-alpha.N`, for example `v0.2.0-alpha.1` | On | Alpha: draft lessons with a banner |

The tag and the flag must agree. If they do not, the run fails and publishes nothing.

Give each release a higher version than every other published release, also higher than a release that you gave up. `X.Y.Z-alpha.N` is lower than `X.Y.Z`. The release workflow enforces this: if the version is not higher, the run fails and publishes nothing. So you cannot patch an older version.

### Problem report allowlists

A [problem report](specs/problem-report.md) shows the app build only if the API lists it. Each release adds its build number to `PUBLIC_BUILDS` in `apps/api/src/reports/mod.rs` (step 2 of [Steps](#steps)). Without it, a report shows `unknown`. The API takes the lesson IDs from `content/shipped-ids.json` when it is built, so they need no step.

### Alpha and strict releases

Both use the same workflow and the same steps. Only the tag and the flag differ ([ADR-0012](adr/0012-alpha-mode-draft-lessons-and-draft-audio.md) section 7, [ADR-0014](adr/0014-publish-only-from-a-github-release.md) section 3).

| | Alpha release | Strict release |
|---|---|---|
| Use it for | Alpha 0 and Alpha 1 | Gate G3 and later |
| Lessons in the packs | Verified lessons and draft lessons. A draft lesson shows a banner. | Verified lessons only. Until a native speaker verifies lessons, a strict pack has none. |
| `mode` in each pack manifest | `alpha` | `strict`. The build fails on an `alpha` manifest. |
| Pack version check | Yes | Yes |
| Pack signature | Signed if the key list has keys. With an empty list, unsigned, with a warning. | Signed. Fails if the key list is empty. |
| Lesson check: no lesson of the last strict release is missing | No | Yes. It has no override. |

The release workflow compares the new packs with at most two earlier releases: the last release and the last strict release, by version number. It first checks the attestation of their Caddy images, then reads their pack manifests. A release with no Caddy version tag was given up, so the workflow skips it.

The run summary shows the pack mode, the version of each pack, the releases that the workflow compared with, each release that it skipped and whether the packs are signed. The served file `/packs/<pack id>/manifest.json` has the field `mode`.

A changed pack needs a higher pack version than it had in the releases that the workflow compares with. A change from alpha to strict, or back, is also a change. If the content did not change, raise the version in a pull request first ([Pack version](building.md#pack-version)):

```sh
npm run content:pack -- --bump --register --advance
```

### Steps

**Check the privacy note first.** The [Alpha 1 privacy note](legal/alpha-1-privacy-note.md) has text about guest mode, and the app shows it. Make sure that the release has all the beads of ["Not built yet"](legal/alpha-1-privacy-note.md#not-built-yet), item 9. If a bead is missing, do not publish a release that has this text. If you must publish earlier, first remove the guest text from the note in a pull request.

1. Merge the changes of the release. Then, before the last check of the app, run `/release-notes summary <version>` ([the skill](../.claude/skills/release-notes/SKILL.md)). `<version>` has no `v`, for example `0.1.0-alpha.3` or `0.1.0`. The skill opens a PR with the "What's new" entry of the release. The build ships this entry. Merge the PR. If users can see no change, there is no entry and no PR. With exactly one such change, the skill stops. Then write two true items about that change, or wait for a second change. An entry with one item needs a spec change in its own bead.
2. Open a PR that adds the [build number](building.md#build-number) of this release to `PUBLIC_BUILDS` ([Problem report allowlists](#problem-report-allowlists)). To get the number, run `git fetch`. Then run `git rev-list --count origin/main`. Add 1 for the commit of this PR. Squash-merge the PR. Merge no other commit before it. If another commit got in first, correct the number. Release the commit of this PR.
3. Use the commit of step 2. Its CI run must have passed, and it must contain this release workflow.
4. Run `/release-notes notes <version> <commit>` with the commit of step 3. It builds and checks the release text, and gives you its path. The file is in `.release-notes/`, which git ignores. Read the text. Check each change whose category the skill says is not clear.
5. On GitHub, open **Releases** and click **Draft a new release**.
6. Make a new tag with the version, and choose the commit of step 3 as its target.
7. Set the pre-release flag as in the table above. Paste the text of step 4 into the description. Do not click **Generate release notes**. Add no files.
8. Click **Publish release**. A draft starts nothing.
9. Open **Actions** and open the `CI` run of the release. It builds and tests everything again.
10. Each release needs two approvals. The job `Sign content packs` waits first. Read the run summary. Check the pack mode, the pack versions, the releases that the run compared with and each skipped release. Then click **Review deployments** and approve the `release` environment.
11. Then the push jobs wait. Read the run summary again. It says whether the packs are signed. An alpha release with unsigned packs shows a warning. If that is not what you expect, do not approve. Otherwise, click **Review deployments** and approve the `release` environment a second time.
12. When the job `Tag the release` passes, open the run summary. Copy the table of images and digests into your deploy notes. GitHub deletes the summary after 90 days at most.
13. Compare the `App build: <number>` line of the release notes with the run summary. If they differ, edit the release on GitHub and put the number of the run summary in the line. The number is the [build number](building.md#build-number) of the web app in this release ([ADR-0015](adr/0015-api-versioning.md) section 4, rule 3). An edit starts no new run.
14. For a running stack, [update with the script](#update-to-a-newer-release). For a new host, [deploy](#deploy-the-stack-alpha-0) with the version tags and the digests. For Caddy, set `OT_CADDY_IMAGE=ghcr.io/dkt01/othertongue/caddy:<version>` and `OT_CADDY_DIGEST=<digest without sha256:>`. For the API, set `OT_API_IMAGE=ghcr.io/dkt01/othertongue/api:<version>` and `OT_API_DIGEST=<digest without sha256:>`.

### If a release run fails

Do these steps before you publish a new version number. Merge the pull request of each fix that the list below needs. If the release has a "What's new" entry, change its version in `apps/web/src/lib/whats-new/releases.json` in a pull request. Merge that pull request. Then start again at step 2 of [Steps](#steps), the build number.

- If the `Release check` job refuses the tag, the flag or the commit, fix the cause and publish a **new version number**. A re-run reads the same release data, so it fails again. Do not delete the tag or use the number again.
- If the `Release check` job says that the version is not higher than a published release, publish a version that is higher than the one it names.
- If the `Release check` job says that an earlier release is not finished, open the run that it names. Approve it (each release needs two approvals), reject it or cancel it. When it has ended, click **Re-run failed jobs** on the new release.
- If the `Release check` job cannot verify an earlier image, a tag on GHCR can point to a wrong image. See [Repair a moved version tag](#repair-a-moved-version-tag).
- If the `Release packs (unsigned)` job says that a pack needs a higher version, or that a strict release leaves out lessons, fix the content in a pull request. Then publish a new version number.
- If the `Release packs (unsigned)` job says that a previous manifest names no current pack, a released pack is missing from the content. You cannot remove a pack in v1. Restore it in a pull request. Then publish a new version number.
- If the `Release packs (unsigned)` job says `cannot get the audio`, click **Re-run failed jobs** once. If it fails again, the file in the audio release is missing or wrong. Fix it in a pull request. Then publish a new version number.
- If the `Release packs (unsigned)` job says that a clip is taken down, that no `approve` record names a rendition, or that no live `stores` file lists a file, fix `content/audio` in a pull request. Then publish a new version number.
- If the `Release packs (unsigned)` job says that a strict pack has an audio quiz without shipped clips, add the approved clips in a pull request ([Pack audio](building.md#pack-audio)). Do the same if it says that a dialogue line has no audio, or that more than 5 % of lesson items have no audio. Then publish a new version number. The release workflow has no option that allows the gap.
- If the `Sign content packs` job says that the secret `OT_PACK_SIGNING_KEY` is not set, or is not an unencrypted Ed25519 private key, set the secret again. Decrypt the current key from its `.age` file, do step 4 of [Make the keys](building.md#make-the-keys) with it, and delete the plaintext file. Then click **Re-run failed jobs** and approve again.
- If the `Sign content packs` job says that the public half of the secret is not in the key list, find which of the two is wrong. For a wrong secret, set the current key in the same way, click **Re-run failed jobs** and approve again. For a wrong key list, fix `signing-keys.json` in a pull request. Then publish a new version number, because a re-run reads the same list.
- If the `Sign content packs` job says that the key list is empty, this is a strict release with no keys. [Make the keys](building.md#make-the-keys) and add the public keys in a pull request. Then publish a new version number.
- If the `Caddy image (amd64)` job says that a signature does not verify over the built manifest, or that a pack has no signature, no image is published. Click **Re-run failed jobs** once. It uses the same signatures. If it fails again, file a bead. Publish a new version number after the fix.
- If a job fails for another reason, click **Re-run failed jobs**. GitHub allows this for 30 days. A re-run pushes the same tested images. A job that uses the `release` environment needs approval again.
- If the re-run fails too, publish a new version number. Tags of the failed version can stay on GHCR. Do not deploy them. You can say so in its release notes.
- After you publish a newer release, do not re-run an older one. A re-run does not repeat the release check, so both releases could ship one pack version with different content. The job `Tag the release` stops an old run only if the newer release already has its version tag.

### Repair a moved version tag

The release workflow reads the Caddy images of the last release and of the last strict release by their version tags. If one of these tags points to an image that the release run did not make, every later release fails. Find out who moved the tag. Then point it back:

1. Set `VERSION` to the version tag of that release, and `DIGEST` to its Caddy digest (`sha256:...`) from your deploy notes. Set `IMAGE` to `caddy`.
2. Run the command in [Check a digest from another place](#check-a-digest-from-another-place). Continue only if the digest passes.
3. Sign in to GHCR with a token that can write packages (`docker login ghcr.io`). Do not put the token in a command line.
4. Write the tag again. `--prefer-index=false` keeps the digest:

   ```sh
   docker buildx imagetools create --prefer-index=false \
     --tag "ghcr.io/dkt01/othertongue/caddy:$VERSION" \
     "ghcr.io/dkt01/othertongue/caddy@$DIGEST"
   docker buildx imagetools inspect "ghcr.io/dkt01/othertongue/caddy:$VERSION"
   ```

5. Check that the second command prints the same digest.
6. Remove the sign-in (`docker logout ghcr.io`).
7. Re-run the failed release.

### Check a digest from another place

A digest from the summary of the release run, or from your deploy notes of that run, needs no check. Check any other digest before you use it, for example one that you read from a tag. Run this with the [GitHub CLI](https://cli.github.com/). Set `IMAGE` to `caddy` or `api`, `DIGEST` to `sha256:...` and `VERSION` to the version tag:

```sh
gh attestation verify "oci://ghcr.io/dkt01/othertongue/$IMAGE@$DIGEST" \
  --repo dkt01/OtherTongue \
  --cert-identity "https://github.com/dkt01/OtherTongue/.github/workflows/ci.yml@refs/tags/$VERSION" \
  --deny-self-hosted-runners \
  --format json --jq '.[].verificationResult.statement.subject[].name'
```

The digest is part of the version only if both are true: the command succeeds, and each line that it prints is `ghcr.io/dkt01/othertongue/` followed by the value of `IMAGE`.

### Roll back to an earlier version

You can use the [upgrade script](#update-to-a-newer-release) in place of this list if the database migrations did not change between the two releases:

1. If `OT_MIN_APP_BUILD` is set, [lower it](#lower-the-minimum-before-you-roll-back).
2. Read the [upgrade notes](operations.md#upgrade-notes). Then make the setting changes that the older release needs.
3. Run the script with the earlier version and its digests. It runs a backup first.

Use the list below if the database migrations changed. Use it also if the script cannot run, for example because the backup fails.

The list:

1. If `OT_MIN_APP_BUILD` is set, first [lower it](#lower-the-minimum-before-you-roll-back).
2. If the database holds user data, run a [backup](#database-backups). Reverting a migration can delete data.
3. Find the image tag and digest of the earlier version in your deploy notes, or in the summary of its release run. A digest from another place needs the [check above](#check-a-digest-from-another-place).
4. Get the files of the earlier release. Use its source folder. If the folder is gone, do step 4 of [Deploy the stack](#deploy-the-stack-alpha-0) with that version.
5. Read the [upgrade notes](operations.md#upgrade-notes) for settings that an older release needs.
6. An older API does not start if the database has a newer migration. In that case, first do [Roll back to an older API](building.md#roll-back-to-an-older-api).
7. In `stack.env`, set the image and digest variables to the values of item 3.
8. Set `SRC` to the source folder of the earlier release, and define `otc` again ([step 12](#start-the-stack)). Run `otc pull`.
9. Start the earlier release:
   - Portainer: open the stack and its **Editor**. Paste the `infra/compose.yaml` of the earlier release. Set the same values as in item 7. Then click **Update the stack**.
   - Compose CLI: run `otc up -d`.

Nothing is built again. Do not delete or move any release, tag or image. To take back content, publish a new release: its pack needs a higher [pack version](building.md#pack-version). A bad release also gets a new version number.

## API image

`apps/api/Dockerfile` builds the API with the pinned Rust toolchain and copies the release binary into a pinned distroless Debian runtime. The process runs as UID and GID 10001. It listens on port 8080 and logs JSON by default. The image has no shell. See [configuration.md](configuration.md#api) for API settings.

The `deps` stage of the Dockerfile compiles the dependency crates first, so that CI can cache them ([API image build cache](building.md#api-image-build-cache)). The build argument `APP_OPT_LEVEL` sets the optimization level of the API crate only, not of the dependencies. The default is `3`, the value of a release.

CI builds and tests Linux amd64 and arm64 images on every pull request and push to `main`. It starts each with a read-only root file system, drops all capabilities, and checks `/api/health`. Only a [release](#make-a-release) publishes them, to `ghcr.io/dkt01/othertongue/api`. The version tag (for example `v0.1.0`) and `sha-<full commit SHA>` name one multi-architecture image. The release also pushes `sha-<full commit SHA>-amd64` and `sha-<full commit SHA>-arm64`. Deploy with the version tag and the digest from the release run. The [Compose stack](#compose-stack) runs it.

New GHCR packages are private by default. To pull a private image, sign in to GHCR on the deployment host. Use a credential that has `read:packages` and access to the package. Keep that credential out of the repository. The package owner can instead make the package public in its GitHub package settings.

To build and check the image locally, first prepare a PostgreSQL database. Create a role `app` with `LOGIN`, and a database `othertongue` that `app` owns (the `api-image` job in `.github/workflows/ci.yml` shows the commands). Do not use the PostgreSQL superuser.

Set `API_NETWORK` to the Docker network that can reach the database. Write the connection URL for `app` to a file outside the repository. Set `HOST_DATABASE_URL_FILE` to the absolute path of that file. This is a shell variable, not an API setting. UID 10001 must be able to read the file. On Linux, run `sudo chown 10001 <file>` and keep the mode 600.

Then run these commands from the repository root:

```sh
docker build -f apps/api/Dockerfile -t othertongue-api .
docker run --rm --network "$API_NETWORK" --read-only --cap-drop ALL --security-opt no-new-privileges \
  -e OT_DATABASE_URL_FILE=/run/secrets/database-url \
  -e OT_PUBLIC_ORIGIN=http://127.0.0.1:8080 \
  -v "$HOST_DATABASE_URL_FILE:/run/secrets/database-url:ro" \
  -p 127.0.0.1:8080:8080 othertongue-api
```

In another terminal, run `curl --fail http://127.0.0.1:8080/api/health`. Stop the container after the check. To update a base image, follow these steps. Inspect its multi-architecture digest with `docker buildx imagetools inspect`. Update its tag and digest in the Dockerfile together. Rebuild and test the image. Keep the Rust version the same as in `rust-toolchain.toml`.

## DNS and network

This part says where the DNS of `othertongue.net` lives and which records it holds. It also says what each API token can change, and how the router and the home network reach the NAS. It holds no tokens and no home IP address. The tokens stay in the owner's password manager and in secret files on the NAS ([Deploy the stack](#deploy-the-stack-alpha-0)). "pm" in this part means the project manager agent (see [factory.md](factory.md)).

Decisions: [ADR-0005](adr/0005-hosting-deployment-and-tls.md) sections 2 to 4 (D2, D4, D4a) and the questions Q1 to Q3 and Q7 at the end of that ADR. The setup was done in bead OtherTongue-uei.23.

**Design change (human, 2026-12-06).** A front reverse proxy owns public ports 80 and 443. It ends TLS for `app.othertongue.net` and sends plain HTTP to Caddy on port 8081 (see [Caddy behind the front proxy](#caddy-behind-the-front-proxy)). Caddy does not terminate TLS. ADR-0005 still describes the earlier plan (Caddy on 8443 and 8080). [ADR-0013](adr/0013-tls-at-the-front-reverse-proxy.md) supersedes those parts. A small ACME client service in our stack gets the certificate, and the proxy serves it (ADR-0013 Q2). It uses DNS-01 with the scoped `caddy-acme` token, which keeps its name in v1 (ADR-0013 Q3 and section 5).

### Facts

| Item | Value |
|---|---|
| Registrar | Namebright. It stays the registrar. |
| DNS host | deSEC (free, non-profit). Namebright delegates the zone to the deSEC nameservers `ns1.desec.io` and `ns2.desec.org` (ADR-0005 D4a; bead OtherTongue-uei.23 records the check). |
| App host | `app.othertongue.net` serves the app and the API. The landing site is at `othertongue.net` (ADR-0005 Q3). |
| Home connection | The address changes, so an updater keeps the A record current. |
| CGNAT | Check before the first build (router steps, step 2). |
| IP version | IPv4 only at first. See [IPv6](#ipv6). |
| Platform | Build images for the CPU architecture of the host (ADR-0005 Q1). Bead OtherTongue-uei.53 sets the value. |
| DNSSEC | Off. See [DNSSEC](#dnssec). |

### DNS records at deSEC

The zone `othertongue.net` at deSEC holds these records. The table lists what this project needs. The zone can hold other records that were copied from Namebright. Check the table against the deSEC web panel (**Domains**, `othertongue.net`). If they differ, fix this page in the same PR.

| Type | Host | Value | Written by | Purpose |
|---|---|---|---|---|
| NS | `othertongue.net` | deSEC nameservers | deSEC | The zone itself. Set at Namebright (the registrar), not in the zone. |
| A | `app.othertongue.net` | The current public IPv4 address of the home connection | Updater (token `home-ip-updater`) | The app host. The updater keeps it current. |
| AAAA | `app.othertongue.net` | Not set at first | Updater (token `home-ip-updater`) | See [IPv6](#ipv6). |
| TXT | `_acme-challenge.app.othertongue.net` | A short-lived challenge value | The ACME client service (token `caddy-acme`), only with DNS-01 (ADR-0013 Q3) | Let's Encrypt DNS-01 proof. The client creates the record and removes it after the check. It is empty most of the time. |
| TXT | `6162516._domainkey.mail.othertongue.net` | DKIM public key | Human, in the panel | Email. See [Email DNS](#email-dns). |
| CNAME | `bounce-zem.mail.othertongue.net` | `cluster89.zeptomail.com` | Human, in the panel | Email. See [Email DNS](#email-dns). |
| TXT | `_dmarc.othertongue.net` | `v=DMARC1; p=none; ...` | Human, in the panel | Email. See [Email DNS](#email-dns). |
| CAA | `othertongue.net` | Let's Encrypt only, with our ACME account | Human, in the panel | See [The ACME account and CAA](#the-acme-account-and-caa). |

The apex `othertongue.net` has no A record yet. Add it when the landing site is served there (ADR-0005 section 4). The updater token then needs a policy for the apex A record. Who gets the certificate for the landing site is decided later (ADR-0013 section 4). If it uses DNS-01 at deSEC, its token needs a TXT policy at `_acme-challenge` of the apex too. Add these policies in the deSEC panel or with the deSEC API. The setup script sets only the policies for `app`.

### Tokens

deSEC tokens can be limited by domain, host name and record type. We use two secret tokens now: `home-ip-updater`, and `caddy-acme` for DNS-01. If the human chooses HTTP-01 (ADR-0013 Q3), bead OtherTongue-28d deletes `caddy-acme` and one token is left. Each token can write only the records that it needs. Neither token can make or list tokens.

The policies limit writes only. Every token can read all record sets of the deSEC account. Treat the tokens as secrets for that reason too.

Every deSEC token also has a default policy (domain, host name and type all empty, write off). It allows no write. The policy counts below include it.

| Token | Policies (in the zone `othertongue.net`) | Used by | Writes that fail |
|---|---|---|---|
| `caddy-acme` | 2 policies: the default policy, and TXT at `_acme-challenge.app` with write on. | The ACME client service, for the DNS-01 certificate check (ADR-0013 section 2). Not used with HTTP-01 (ADR-0013 section 5). | An A or AAAA record. A TXT record at any other host. |
| `home-ip-updater` | 3 policies: the default policy, A at `app` with write on, and AAAA at `app` with write on. ADR-0005 section 4 says that deSEC needs both for a dynamic update. | The [DNS updater](#dns-updater) container | A TXT record. A record at any other host, including the apex. |

A third token, `temp-admin`, exists only while the setup script runs. The script offers to delete it at the end. The owner deleted it on 2026-12-05. No admin token exists now.

The tokens are in the owner's password manager. Never paste a token into a bead, a PR, a log or the chat. If a token was shown in one of these places, it is leaked. Delete it in the deSEC panel (**Token management**) and make a new one.

#### Check that a token fails on other records

Do this check when you make or change a token. Run the table once with the real tokens before gate G2. Write the status codes in bead OtherTongue-uei.23. Do not write any token.

Use bash on a machine that you trust. Keep the token in a file that only you can read. Make the file so that the token is not in the shell history or in the process list. `read -rs` does not echo the token and does not put it in the history:

```sh
umask 077
read -rs -p 'Token: ' T && printf '%s' "$T" > ./token-file; unset T
```

Delete the file when the check is done. Then put this function in the shell. It reads the token from the file, and it builds the request body with `python3`, so the quoting is correct:

```sh
TOKEN_FILE=./token-file
API=https://desec.io/api/v1/domains/othertongue.net/rrsets/

auth() {  # prints a curl config line; the token is not in the process list
  printf 'header = "Authorization: Token %s"\n' "$(cat "$TOKEN_FILE")"
}

try_write() {  # arguments: subname, type, value; prints the HTTP status
  local body
  body=$(python3 -c 'import json,sys; print(json.dumps([{"subname":sys.argv[1],"type":sys.argv[2],"ttl":3600,"records":[sys.argv[3]]}]))' "$@") || return
  auth | curl -sS -o /dev/null -w '%{http_code}\n' -K - \
    -H 'Content-Type: application/json' -X POST "$API" --data-binary "$body"
}
```

Before you use the function with a real token, check it against a local server that prints the request body. Start this server in a second terminal:

```sh
python3 - <<'EOF'
import http.server

class Handler(http.server.BaseHTTPRequestHandler):
    def do_POST(self):
        size = int(self.headers["Content-Length"])
        print(self.rfile.read(size).decode(), flush=True)
        self.send_response(201)
        self.end_headers()

http.server.HTTPServer(("127.0.0.1", 8099), Handler).serve_forever()
EOF
```

Then set `API=http://127.0.0.1:8099/` and `TOKEN_FILE` to a file that holds the word `dummy`. Run `try_write scope-test TXT '"x"'`. The status must be 201, and the server must print valid JSON.

Then run the checks. Any status in the 200 range (200 to 299) on a write that is not allowed means that the token is too wide.

| Token | Check | Expected status |
|---|---|---|
| `caddy-acme` | `try_write _acme-challenge.app TXT '"scope-test"'` | 201 (allowed). Delete the record in the panel afterward. If the status is 400, an old challenge record exists. Delete it in the panel and try again. |
| `caddy-acme` | `try_write scope-test TXT '"scope-test"'` | 403 |
| `caddy-acme` | `try_write scope-test A 192.0.2.1` | 403 |
| `home-ip-updater` | `try_write app TXT '"scope-test"'` | 403 |
| `home-ip-updater` | `try_write scope-test A 192.0.2.1` | 403 |
| Each token | `auth \| curl -sS -o /dev/null -w '%{http_code}\n' -K - https://desec.io/api/v1/auth/tokens/` | 403 (the token cannot list tokens) |

`192.0.2.1` is a documentation address (RFC 5737). Do not write a test value to the real `app` A record. Users would go to the wrong address until the updater runs again. To test that `home-ip-updater` can write, start the [DNS updater](#dns-updater) and read its log. A line `A record of app.othertongue.net set to <address>` shows a write. A line `A record is current` shows only a read.

After the check, look in the deSEC panel for a test record that was made by mistake. Delete it. If a write that is not allowed returned a status in the 200 range, the token is too wide. Delete the token and make it again.

#### Make the tokens again

The script `infra/dns/desec-setup.sh` sets the policies of the two tokens and runs live tests. It does not make the tokens. It holds no token.

It needs `bash`, `curl` and `python3`. It also needs a new `temp-admin` token, because the first one was deleted.

1. In the deSEC panel (**Token management**), delete the tokens that you replace. The script stops if two tokens have the same name. The updater cannot write until its new token is in place.
2. Make the tokens `caddy-acme` and `home-ip-updater` with these names. A new token with no policy can write every record, so go to the next steps at once.
3. Make the `temp-admin` token. It must be allowed to manage tokens. Set `max_age` to one day or less.
4. Run `bash infra/dns/desec-setup.sh`. It asks for the `temp-admin` secret. Without `--no-test`, it also asks for the two other secrets. It does not echo, print or store them.
5. At the end, the script asks `Delete the temp-admin token now? [Y/n]`. Press Enter to delete the token. If you answer `n`, or if the script stops early, delete the token in the panel.
6. Replace the secret file of the updater on the NAS (step 9 of [Deploy the stack](#deploy-the-stack-alpha-0)) and restart the updater.
7. Replace the token file of the ACME client too. It is the file at the path in `OT_ACME_TOKEN_SECRET_PATH`. See [Replace the token](#replace-the-token).

| Option | Effect |
|---|---|
| `--reset` | Delete the existing policies of the two tokens, then set them again. Without it, the script skips a token that has policies. |
| `--no-test` | Set the policies only. Skip the live tests. |

The live tests are not the same as the table in [Check that a token fails on other records](#check-that-a-token-fails-on-other-records). Run that table too.

- **Live tests change the live zone.** Without `--no-test`, the script creates and deletes a test TXT record at `_acme-challenge.app`. It can also create and delete a test A record at `app`.
- **The A write test is often skipped.** The script tests the A write of `home-ip-updater` only when no `app` A record exists. It never tests an AAAA write. To check the A write later, read the updater log.
- **Do not interrupt `--reset`.** With `--reset`, the script first deletes the policies of a token. A token with no policy can write every record in the zone. If the script stops in that window, run it again with `--reset` at once. As an alternative, delete the token in the panel.

### DNSSEC

DNSSEC is off. It was off at Namebright, and no DS record is at the registrar.

To turn it on later, add the DS record that deSEC shows for the zone to the Namebright domain settings. A wrong DS record takes the whole domain offline, including the email records. Ask the pm first. To turn it off again, remove the DS record at Namebright first. Wait for the TTL of the DS record (shown in the deSEC panel). Only then change anything at deSEC.

### Router and home network

A front reverse proxy owns public ports 80 and 443. It holds the certificate for `app.othertongue.net` and ends TLS. It sends plain HTTP to Caddy on port 8081. It redirects HTTP to HTTPS.

Forward public TCP ports 80 and 443 to the front proxy. Do not change other forwarding rules.

Do not forward port 8081, the API port, PostgreSQL or the Caddy admin port. Caddy on port 8081 must be reachable from the proxy only. Use a dedicated Docker network that only the front proxy and Caddy join, with no published port (see [Caddy behind the front proxy](#caddy-behind-the-front-proxy) and ADR-0013 section 3). Bead OtherTongue-uei.53 sets up that network. Only the proxy is open to the internet. The steps for the proxy are in [Caddy behind the front proxy](#caddy-behind-the-front-proxy).

#### Router steps

Do these steps on the router admin page. The names of the menus differ by router.

1. Give the NAS a fixed LAN address. Add a DHCP reservation for the NAS, or set a static address that is outside the DHCP range. Write the address in your own notes, not in this repo.
2. Check for CGNAT. Read the WAN IPv4 address in the router admin page. Open `https://ifconfig.me` on a computer at home. If the two addresses differ, stop and ask the human (ADR-0005 "Revisit when"). Do the same if the WAN address is in `100.64.0.0/10` (it starts with `100.64` to `100.127`). Do it again if the ISP changes the plan or the router.
3. Check that public TCP 80 and 443 are forwarded to the front proxy. Do not change other rules.
4. Before the first certificate request with HTTP-01, test port 80 from outside. On a phone with Wi-Fi off, open `http://app.othertongue.net/`. The front proxy must answer, for example with a redirect to HTTPS. A timeout means that port 80 does not reach the proxy. Fix that first.
5. After the stack runs, test from outside. On a phone with Wi-Fi off, open `https://app.othertongue.net`.
6. On a computer, check that public DNS gives the home address. Run `dig +short app.othertongue.net @ns1.desec.io`. On Windows, run `nslookup app.othertongue.net ns1.desec.io`. Compare the result with the WAN address in the router admin page. Do not copy either address into a bead or doc.

If the page loads from outside but not from inside the home network, use the next section.

#### LAN DNS record

A device on the home network that asks for `app.othertongue.net` gets the public address. Many routers do not send that traffic back in ("NAT loopback"). ADR-0005 Q2 decided to use a local DNS record on the router.

1. In the router admin page, find the local DNS setting. It can be called "DNS host mapping", "local DNS" or "static DNS".
2. Add a record that points `app.othertongue.net` to the NAS LAN address from step 1 of the router steps. Use the address of the front proxy, not of Caddy.
3. On a computer on the home network, flush the DNS cache. Run `nslookup app.othertongue.net`. The answer must be the NAS LAN address.
4. Open `https://app.othertongue.net` on that computer. The certificate must be valid and the page must load.
5. On a phone on mobile data, run the same lookup, or open the page. It must still use the public address.

If the router has no local DNS, turn on NAT loopback (it can be called "hairpin NAT"). If it has neither, run a small DNS forwarder on the NAS for the home network. Or open a bead. Do not edit the hosts file on each device. It breaks when the NAS address changes.

A device that uses its own DNS resolver (for example a DNS server set on the device) does not use the local record.

### IPv6

Start with IPv4 only. Before you publish an AAAA record, check that the connection has a global IPv6 address. Inbound IPv6 needs a rule in the router firewall that allows TCP 80 and 443 to the NAS. Without it, a client that prefers IPv6 gets a timeout.

- Do not publish an AAAA record for `app.othertongue.net` until that rule exists and a test from outside over IPv6 works.
- Check in the deSEC panel that no AAAA record for `app` exists now. If one exists, delete it, or set up the rule.
- The NAS must have a stable IPv6 address, not a temporary privacy address. The updater container also needs IPv6 access to the internet. We have not tested this.
- The updater token already has the AAAA policy, so a token change is not needed later. To publish IPv6, set `OT_DNS_IPV6=1` for the [DNS updater](#dns-updater). A wrong AAAA record sends IPv6 visitors nowhere.
- To stop IPv6, set `OT_DNS_IPV6=0` and delete the AAAA record by hand in the deSEC panel. The setting alone does not delete it.

### What can go wrong

| Symptom | Likely cause |
|---|---|
| A DNS-01 certificate request fails with an authorization error | The `caddy-acme` token of the ACME client is wrong, or the client cannot write the record. Read the [job log](#logs-and-errors). ADR-0013 section 2 gives the fallback. |
| A DNS-01 certificate request fails with `NXDOMAIN` or a wrong TXT value for `_acme-challenge.app` | Not all deSEC nameservers had the new record when Let's Encrypt asked. The client does not check this. It waits for a fixed time ([propagation wait](#certificate-acme-client)). Check that the `compose.yaml` in the job folder is current ([Update the job](#update-the-job)). Then test with the staging commands in [The ACME account and CAA](#the-acme-account-and-caa). They do not change the certificate folder. If the error stays, file a bead to raise the wait. |
| A DNS-01 certificate request fails before the client writes the TXT record (for example, it cannot find the zone) | The host or the router blocks or redirects outgoing DNS (port 53). The client needs DNS to find the zone. |
| An HTTP-01 certificate request fails | Public port 80 does not reach the proxy from outside (router steps, step 4). An AAAA record exists, but inbound IPv6 does not work (see [IPv6](#ipv6)). The proxy does not serve `/.well-known/acme-challenge/` for the app host from the webroot folder (ADR-0013 section 2). The CAA record names another ACME account. Read the client log and the proxy log. Use the staging endpoint while you test. |
| `dig` gives an old home address | The address changed less than about 65 minutes ago, the updater did not run, or its token is wrong. See [Watch the logs](#watch-the-logs). |
| The page loads on mobile data but not at home | No LAN DNS record, and no NAT loopback. See [LAN DNS record](#lan-dns-record). |
| The page loads at home but not from outside | A router rule is missing, the ISP blocks the port, or a client uses IPv6 and an AAAA record exists. |
| The proxy answers but the page does not load | Caddy is not running, or the proxy uses a different port from Caddy. Check the alias and the port (see [Caddy behind the front proxy](#caddy-behind-the-front-proxy)). |
| The proxy does not start, and its other sites are down too | The app site config names certificate files that are missing or that the proxy cannot read. Remove the app site config, start the proxy, then fix the certificate folder (see [Caddy behind the front proxy](#caddy-behind-the-front-proxy)). |

## DNS updater

The home IP address changes. A small container keeps the `A` record (and the `AAAA` record, if used) of `app.othertongue.net` at the current address. Decision: [ADR-0005](adr/0005-hosting-deployment-and-tls.md) section 4. Files: `infra/dns/`. The settings are in [configuration.md](configuration.md#dns-updater). The records and tokens are in [DNS and network](#dns-and-network).

### How it works

1. Every 5 minutes, `infra/dns/update.sh` asks deSEC's own address service for the public address (`checkipv4.dedyn.io`, and `checkipv6.dedyn.io` if IPv6 is on). No new party is trusted: deSEC already holds the zone.
2. It refuses an address that is not public. It logs `error: the A finder did not return a public address; no write` (or `AAAA`) and writes nothing.
   - A refused IPv4 address is private (RFC 1918), loopback, link-local, CGNAT (100.64.0.0/10), documentation, reserved or badly formed (for example, an octet above 255).
   - A refused IPv6 address is outside `2000::/3`, or inside one of these ranges: `2001::/23` (Teredo and other special use), `2001:db8::/32` or `3fff::/20` (documentation), or `2002::/16` (6to4). A badly formed address is also refused.
3. It reads the record at deSEC. It writes only if the address differs. It writes only the `app` host and only the types `A` and `AAAA`.
4. After an error it waits 30 seconds, then 60, 120 and so on, up to 1 hour. Each record type has its own wait, so an AAAA problem never delays the A check. A good run resets the wait.
5. curl uses only https and limits the size of each reply. Plain http works in test mode only, and only for `http://127.0.0.1` with a numeric port.
6. On SIGTERM (for example `docker stop`), the script stops at once while it waits between checks. During a check, it stops when the request ends. A request takes 20 seconds at most. If Docker kills the container after its 10 second grace period, no harm is done: the script keeps no state.

The token is the `home-ip-updater` token (see [Tokens](#tokens)). It is a secret file, never an environment value. The log has one line for each start, stop, check result, change and error. Each line starts with a UTC time stamp, for example `2026-12-07T04:25:50Z`. The log has no token and no response body. Examples (without the time stamp): `A record is current`, `A record of app.othertongue.net set to <address>`, `error: deSEC refused the token (HTTP 401) on read of A`, `retry A in 60s (failure 2 in a row)`.

### Watch the logs

The updater has no alert of its own. A failure shows only in its log. In Portainer, open the updater container and its **Logs**. With the Compose CLI, run `otc logs updater` ([the `otc` function](#start-the-stack)). Look for lines that have `error:` or `retry` after the time stamp. Check after any change of the home connection, and about once a week at first. `deSEC refused the token` means the token is wrong, deleted or lacks a policy. Fix the token file. The script reads the file at each check. If the error stays, restart the container: a replaced file can need this.

### Things to know

- **IPv6.** The Compose stack updates IPv4 only. Read [IPv6](#ipv6) before enabling IPv6 in a separate deployment.
- **Stale answers.** The TTL is 3600 seconds. After an IP change, a resolver can serve the old address for up to 1 hour. With the 5 minute check, plan for about 65 minutes. This is a short outage, not an error.
- **TTL at deSEC.** Each domain has a smallest TTL that deSEC accepts: the read-only field `minimum_ttl` ([deSEC domain documentation](https://desec.readthedocs.io/en/latest/dns/domains.html)). We did not read its value for our domain. A TTL below it can give `error: deSEC write of A failed (HTTP 400)`. In that case, set `OT_DNS_TTL` to `minimum_ttl` or higher.

### Image

`infra/dns/Dockerfile` builds from `alpine:3.22`, pinned by the digest of the multi-architecture index. On 2026-12-07 the index listed these Linux platforms: amd64, arm/v6, arm/v7, arm64/v8, 386, ppc64le, riscv64 and s390x. Check that your NAS CPU is in the list. It adds `curl` and `ca-certificates` (the `apk` package versions are not pinned). The process runs as user 10001. The root file system can be read-only.

We chose a short script over a ready image (for example `ddns-updater`). The script calls the deSEC REST API with the scoped token, and we can test it. We did not check whether a ready image supports deSEC token policies or reads the token from a file.

To run the image without Compose:

```sh
docker build -t othertongue-dns-updater infra/dns
docker run --rm --read-only --cap-drop ALL --security-opt no-new-privileges \
  -e OT_DNS_UPDATER_TOKEN_FILE=/run/secrets/dns_updater_token \
  -v /path/to/secret-file:/run/secrets/dns_updater_token:ro \
  othertongue-dns-updater
```

The secret file must be readable by user 10001.

To update the base image:

1. Run `docker buildx imagetools inspect alpine:3.22`.
2. Check that `MediaType` is `application/vnd.oci.image.index.v1+json` and that the list has your platforms.
3. Copy the top `Digest:` into the `FROM` line.
4. Rebuild the image with the `docker build` command above.
5. Start the new image and check its log. `npm run test:infra` tests the script on your computer. It does not test the image.

## Email DNS

This part lists the DNS records that let the API send mail, and how to check, tighten and change them. It holds no secrets. The owner keeps the SMTP credentials in the password manager. The API reads the user name from an environment variable and the password from a file (see [configuration.md, Mail](configuration.md#mail)).

Decisions: [ADR-0004](adr/0004-authentication-and-sessions.md) (email provider).

### 1. Setup

| Item | Value |
|---|---|
| Provider | Zoho ZeptoMail (human decision, 2026-12-05) |
| Data center | US. The owner accepted it on 2026-12-06 (the first plan was EU or India). The check of the Zoho terms, the data processing addendum and the privacy notes is in [legal/zeptomail-us-check.md](legal/zeptomail-us-check.md). It lists the operator steps that are still open. |
| Mail agent (the ZeptoMail name for the sending entity) | `mail` |
| Sending domain | `mail.othertongue.net` |
| SMTP host and ports | `cpaas.zoho.com`, port 587 or 465. The credentials come from the mail agent. |
| Account review | Sending works (the owner sent test mail on 2026-12-06). No ZeptoMail review is pending. |
| Sender restriction | On. Only the listed sender addresses can send as `mail.othertongue.net`. |
| From address | Copy it from the sender list on the ZeptoMail Domains page. |
| Reply-To | `<help-mailbox>`: a shared mailbox at a free-mail domain until launch. The API reads it from `OT_MAIL_REPLY_TO` (bead OtherTongue-uei.22). Keep the real address in the environment, not in this file. Before launch, move it to a `help@` alias on the domain. |

The provider only sends mail. It cannot receive replies. The Reply-To address must be a real mailbox.

### 2. DNS records

The DNS zone of `othertongue.net` holds these records.

| Type | Host | Value | Purpose |
|---|---|---|---|
| TXT | `6162516._domainkey.mail.othertongue.net` | `k=rsa; p=<public key>` (copy it from the Domains page of ZeptoMail) | DKIM: the signature key. The selector is `6162516`. |
| CNAME | `bounce-zem.mail.othertongue.net` | `cluster89.zeptomail.com` | Bounce (return-path) domain. |
| TXT | `_dmarc.othertongue.net` | `v=DMARC1; p=none; rua=mailto:othertongueapp@gmail.com` | DMARC policy and the address for reports. |

The DMARC record covers `mail.othertongue.net` too. A subdomain inherits the policy of the parent unless it has its own record.

We publish no SPF record of our own. The messages pass DMARC through DKIM, because the signing domain is `mail.othertongue.net`, the same as the From domain. SPF passed on the first test message (the owner checked the headers on 2026-12-06), through the bounce domain.

The report address in the DMARC record is public, by design of DMARC. Use a project mailbox, not a personal one.

The report address is at another domain (`gmail.com`). RFC 7489 section 7.1 tells receivers to ignore a report address at another domain unless that domain authorizes it. `gmail.com` does not, and we cannot add that record. Expect few or no reports. Check that at least one report arrives within seven days. If none arrives, use a DMARC report service that publishes the authorization record. A mailbox on `othertongue.net` needs inbound mail, which does not exist yet.

### 3. Check the records

Public DNS (the result can lag on a resolver that cached an earlier miss):

```sh
nslookup -type=TXT 6162516._domainkey.mail.othertongue.net 1.1.1.1
nslookup -type=CNAME bounce-zem.mail.othertongue.net 1.1.1.1
nslookup -type=TXT _dmarc.othertongue.net 1.1.1.1
```

At ZeptoMail: open **Domains**. The TXT and the CNAME rows must show **Verified**.

On a real message:

1. Send a test from the mail agent to a mailbox you control.
2. Open the message headers. In Gmail, use **Show original**.
3. Check `dkim=pass` for `mail.othertongue.net` and `dmarc=pass`.

### 4. Test results (2026-12-06)

The owner sent the ZeptoMail test message. These are the results.

| Mailbox provider | DKIM and DMARC | Where it landed |
|---|---|---|
| Gmail | Pass | Inbox |
| Outlook | Pass | Junk |
| Yahoo | Not recorded | Junk |

A new domain has no sending reputation, so junk placement is common at first. The test message also came from the ZeptoMail test tool, not from the API. The API test belongs to bead OtherTongue-uei.22. Bead OtherTongue-3gg checks the placement again with real reset mail. The API sends the first real mail, with a Reply-To. If API mail lands in junk, check these causes, one at a time:

1. Check whether Reply-To is at a free-mail domain (`gmail.com`) that differs from the From domain.
2. Check that the From domain has an MX or A record.
3. Ask ZeptoMail support about the reputation of the shared sending IPs.
4. Compare the real message with the test message. The test tool uses a template that differs from reset mail.

A new domain also has no sending reputation. Move Reply-To to a `help@` alias before the first invited users. If real mail still goes to junk after four weeks, open a bead.

### 5. DMARC policy and the plan to tighten it

| Stage | Policy | When |
|---|---|---|
| Now | `p=none` | Reports only. No mail is blocked. |
| Next | `p=quarantine` | After four weeks of reports that show only ZeptoMail as the sender and no failures. |
| Later | `p=reject` | Optional. Only after `quarantine` has run for several weeks with no false positives. |

To change the policy, edit the `_dmarc` TXT record at the DNS provider (deSEC, per ADR-0005). Check with the commands in section 3 afterward.

Read the reports (XML files, usually zipped, sent to the report address) about once a week at first. No reports after seven days means they are not arriving. Do not read that as a clean result. An unknown sender in the reports means that someone sends mail as `othertongue.net`. In that case, move to `p=quarantine` now, without waiting for four weeks.

### 6. Change a DKIM key

1. In ZeptoMail, open **Domains**, select `mail.othertongue.net` and click **Add DKIM key**.
2. Publish the new TXT record at the DNS provider (deSEC, per ADR-0005). The new key has a new selector, so the host is `<selector>._domainkey.mail.othertongue.net`. Wait for ZeptoMail to show **Verified**.
3. Mark the new key as **Default**.
4. Send a test and check `dkim=pass` for the new selector.
5. After seven days, remove the old key in ZeptoMail **Domains**. Then delete its TXT record.

### 7. Other changes

- **New sending domain or provider:** repeat sections 1 to 4 for the new values. Update this page in the same PR (hard rule 9 in [factory.md](factory.md)).
- **DNS tokens:** A token that edits these records must change only these records. See [Tokens](#tokens) and the token rules in [ADR-0005](adr/0005-hosting-deployment-and-tls.md) (bead OtherTongue-uei.23).

## Caddy behind the front proxy

Decision (human, 2026-12-06): a front reverse proxy owns public ports 80 and 443. The front proxy ends TLS. [ADR-0005](adr/0005-hosting-deployment-and-tls.md) sections 2 and 3 say that Caddy ends TLS. [ADR-0013](adr/0013-tls-at-the-front-reverse-proxy.md) supersedes those parts.

| Item | Value |
|---|---|
| File | `infra/caddy/Caddyfile`. It has one setting, [`OT_FRONT_PROXY_RANGE`](configuration.md#compose-stack). |
| Listener | Plain HTTP, port 8081 inside the container. |
| Network | Create a dedicated Docker network by hand, with `internal` set and a small subnet. Both Compose files name it with `external: true`. Only the front proxy and Caddy join it. Give Caddy a unique alias on it (bead OtherTongue-uei.53). The proxy sends requests to `http://<alias>:8081`. Publish no port. If the proxy cannot join this network (for example, it uses the host network), stop and ask the human. A published port does not work with this Compose file: Caddy has internal networks only, and Docker publishes no port for such a container. ADR-0013 section 3 still describes the published-port fallback, and bead OtherTongue-ql5p tracks the change. Never forward the port from the router. |
| Certificate | An ACME client, in a Compose project of its own, gets a separate certificate for the app host only, from Let's Encrypt only (ADR-0013 section 1, bead OtherTongue-6ym). The client runs once a day from the host task scheduler. It writes the full chain and the key into a host folder that the proxy mounts read-only. The proxy reads the files in the site config of the app host. See [Certificate (ACME client)](#certificate-acme-client). The proxy's current certificate setup does not change. The method is DNS-01 at deSEC, with HTTP-01 as the fallback (ADR-0013 Q3). Caddy has no certificate, no DNS plugin and no token. |
| CAA | At the apex: `issue` for Let's Encrypt with the ACME account of the client service in `accounturi`, and `issuewild ";"`. Add them right after the first production certificate (ADR-0013 section 4, bead OtherTongue-uei.16). |
| Image | The official Caddy image, with the built PWA in `/srv`. No plugin is needed. Run it as a non-root user with a read-only root filesystem. See [Caddy image](#caddy-image). |
| Admin API | Off. |

What Caddy does:

- It serves the PWA. A path with no dot in its name gets `index.html` (the SPA fallback) with `Cache-Control: no-cache`.
- A missing file gets 404, never `index.html`.
- It caches `/assets/*` for one year (`immutable`). It sets `no-cache` on `sw.js` and the other service worker files.
- It serves the content packs under `/packs/` with their own cache headers ([Content pack files](#content-pack-files)).
- It sends `/api/*` to the API (`api:8080` on the `edge` network). It sends the client address to the API in `X-Forwarded-For` ([Client address](#client-address)).
- It compresses responses. It adds the security headers of ADR-0004 section 5 and HSTS with `max-age=86400` to each response. The API does not set them.
- It sets `Referrer-Policy: no-referrer` on `/reset-password` and `/verify-email`, and `strict-origin-when-cross-origin` on every other path.
- It sets no `Cache-Control` on `/api/`. The API sets `Cache-Control: no-store` on each of its responses under `/api/`. So each header comes from one layer ([auth spec](specs/auth.md#511-origin-check-and-headers-bead-othertongue-uei38)).

#### Content pack files

Decision (bead OtherTongue-uei.58): Caddy serves the packs as static files. There is no API route for them. The packs are public, so they need no access control. They ship inside the Caddy image, with the build of the PWA that reads them. A route in the API would add code and load and protect nothing. A pack that only some users may read would need a new decision.

All paths are below `https://<app host>/packs/`. The pack ID is for example `te-core`.

| Path | `Cache-Control` of a file that exists | Missing file |
|---|---|---|
| `<pack id>/manifest.json` | `no-store` | 404 with `no-store` |
| `<pack id>/manifest.sig` (only in an image of a signed release) | `no-store` | 404 with `no-store` |
| `<pack id>/<version>/...`: `pack.json`, audio clips and fonts | `public, max-age=31536000, immutable` | 404 with no `Cache-Control` |

- A missing file under `/packs/` is a 404, never `index.html`.
- The clips are inside the packs, so this one rule set covers packs and clips. Where the clips are stored is the decision of [ADR-0017](adr/0017-render-audio-on-a-local-machine.md).
- The front proxy must not change these headers, and must not keep its own copy of a response against them.
- The app itself asks for every pack file with the fetch option `cache: 'no-store'` and checks its SHA-256. So the long cache serves other clients and caches, and a stale copy cannot be installed.

`immutable` is safe only while one version path always has the same bytes:

- A release compares its packs with the last release and the last strict release, and fails if a changed pack does not have a higher version ([Alpha and strict releases](#alpha-and-strict-releases)). Versions never go down, so this also covers older releases.
- That release check compares the SHA-256 of `pack.json`, not the audio and font files. For those, the content build and CI do it: `content/pack-version.json` records a hash of everything that ships, with the files, and a changed hash needs a higher version ([Pack version](building.md#pack-version)).
- The limits: a release with no Caddy version tag is not compared. An image of a pull request, a push or a local build has no release check. Do not deploy such an image to the public host. If two different images serve one version path, a client that kept the old file gets a hash mismatch when it installs, until the next pack version.

To check the headers of a running host:

```sh
curl -sI https://<app host>/packs/te-core/manifest.json
curl -sI https://<app host>/packs/te-core/manifest.sig
curl -sI https://<app host>/packs/te-core/<version>/pack.json
```

`<version>` is the field `version` of the manifest. CI checks the headers in `infra/compose-test.sh`, and installs a pack from the image with `npm run test:e2e:stack`. That test signs the pack with a throwaway key ([building.md](building.md#tests-against-the-caddy-image)).

Set up the front proxy:

1. Make a proxy host for the app host name. Proxy to `http://<alias>:8081`. For this host, offer TLS 1.3, and TLS 1.2 only with ECDHE and AEAD ciphers. If the proxy sets this for the whole listener, do not change it for other names. Ask the human instead.
2. Get the first certificate from the staging endpoint.
   - Follow [Certificate (ACME client)](#certificate-acme-client) up to the [first certificate](#first-certificate-staging). It makes the certificate folder and the two files.
   - Check that both files exist. Only then name them in the site config of the app host.
   - Do not change the proxy's current certificate setup.
3. Run the proxy's config test. Then restart the proxy fully, not only a reload, and check that all its sites answer.
4. Get the production certificate and schedule the daily job.
   - Follow [Production certificate](#production-certificate).
   - Then follow [Schedule the daily job](#schedule-the-daily-job). The job runs the ACME client once, then reloads the proxy (ADR-0013 section 1).
5. Redirect HTTP to HTTPS in the front proxy.
6. Add no security headers in the front proxy for this host. Caddy adds them. A second header (for example a second CSP) would apply together with the first.
7. Append the client address to `X-Forwarded-For` and send `X-Forwarded-Proto`. Do not remove the headers that Caddy adds.
8. Log no request body and no `Cookie`, `Authorization` or `Set-Cookie` header for this host. Keep the access log for at most 14 days.
9. From outside, check the response headers. Run `curl -sI https://app.othertongue.net/`. The answer must have exactly one `Strict-Transport-Security` header and exactly one `Content-Security-Policy` header.
10. From outside, check the TLS settings with a TLS scanner (for example `testssl.sh app.othertongue.net`). Only TLS 1.2 and 1.3 may be offered.
11. On the host, check that the proxy access log for this host has no entries older than 14 days. Do this check again after each proxy change.
12. Set up the [certificate monitor](operations.md#certificate-monitor), then its [alerts](operations.md#set-up-the-alerts). It watches the CT logs and alerts when the certificate of `app.othertongue.net` has 14 days or fewer left.

To remove the app, keep this order: remove the app site config from the proxy and reload it, then turn off the daily certificate job, then stop or remove our stack. Never delete the certificate files while a site config names them. Removing the stack does not delete the certificate folder.

If the certificate key is lost, get a new certificate; do not restore an old key. If the key may have leaked, see [If the key may have leaked](#if-the-key-may-have-leaked).

#### Client address

The API limits requests by client address, so the real address must pass both proxies ([ADR-0013](adr/0013-tls-at-the-front-reverse-proxy.md) section 3):

1. The front proxy appends the client address to `X-Forwarded-For`.
2. Caddy reads that header only when the request comes from `OT_FRONT_PROXY_RANGE`. It takes the first address from the right that is not in that range.
3. Caddy sends the API an `X-Forwarded-For` header with that one address. It removes the `Forwarded` and `X-Real-IP` headers.
4. The API trusts the header only from the fixed address of Caddy on the `edge` network, `OT_TRUSTED_PROXY`. The Compose file sets both addresses.

Some [rate limits](specs/auth.md#62-limits) of the API count by this address. No setting changes a limit or turns it off. The counters are in memory, so a restart of the API clears them. A request over a limit gets `429`. The `Retry-After` header gives the seconds to wait. Each refusal writes a `rate_limited` line in the [security log](specs/auth.md#9-security-log).

To check that the API sees the real client address, do these steps within one minute:

1. From one computer, run this command 11 times. Replace `<app host>`. If `OT_MIN_APP_BUILD` is higher than 999999, use a higher `OT-App-Build` value.

   ```sh
   curl -s -o /dev/null -w '%{http_code}\n' -X POST 'https://<app host>/api/v1/auth/email/verify' \
     -H 'Origin: https://<app host>' -H 'OT-App-Build: 999999' \
     -H 'Content-Type: application/json' -d '{"token":"x"}'
   ```

2. The first 10 answers are `400`. The 11th answer is `429`.
3. Run the command once on a computer in another network. The answer must be `400`. The answer `429` means that the API sees one address for both computers.

The CSP is the ADR minimum plus `default-src 'self'` and `media-src 'self' blob:`. The audio card of the review portal plays each clip from a blob URL ([ADR-0019](adr/0019-blind-audio-review-in-the-portal.md) section 3, rule 5). Check the browser console on the first real build.

### Caddy image

CI builds the PWA and its content packs, then builds `infra/caddy/Dockerfile` for Linux amd64. It tests the image on each pull request and push to `main`. Only a [release](#make-a-release) publishes it: it pushes the tested image to `ghcr.io/dkt01/othertongue/caddy` with the tags `sha-<full commit SHA>` and the version, for example `v0.1.0`. The image uses the official Caddy image pinned by digest. It has no DNS plugin. It runs as UID and GID 10001 with a read-only root filesystem.

The packs in an image from a pull request or a push are strict: they have no draft lessons. A release builds them in the mode of the release ([Alpha and strict releases](#alpha-and-strict-releases)).

An image of a signed release also serves `/packs/<pack id>/manifest.sig`, next to `manifest.json` ([Pack signature](building.md#pack-signature)). An image of an unsigned release, a pull request or a push has no such file. The key list is not empty, so the app in such an image installs no pack ([The check in the app](building.md#the-check-in-the-app)).

Before deployment, run `uname -m` on the host. If it prints `x86_64`, the host uses amd64. Tell the pm the result. Decide whether the GHCR package is public or private. For a private package, create a read-only package token for the host. Store the token in the password manager. Sign in to GHCR on the host with that token before you pull. Do not put the token in a command line or a repository file.

Set `IMAGE` to the image name with the version tag and the digest from the release run, for example `ghcr.io/dkt01/othertongue/caddy:v0.1.0@sha256:<digest>`. Then pull the image:

```sh
docker pull "$IMAGE"
```

To build and test locally from the repository root, run:

```sh
npm ci
npm run build -w apps/web
docker build --platform linux/amd64 -f infra/caddy/Dockerfile -t othertongue-caddy .
docker run --rm --read-only --cap-drop ALL --security-opt no-new-privileges -p 127.0.0.1:8081:8081 othertongue-caddy
```

Open `http://127.0.0.1:8081/` on that machine. The packs of a local build are unsigned, so the app installs no pack. The loopback port is for this local test only. Production publishes no port (ADR-0013 section 3).

Check the Caddyfile (needs Docker). The validator image is the same as in CI. Git Bash on Windows does not change the container paths in the `--mount` and `sh -c "..."` forms. It changes them in `-v` and in a separate argument, also in quotes:

```sh
docker run --rm --mount "type=bind,source=$PWD/infra/caddy,target=/etc/caddy,readonly" caddy:2.11.9@sha256:4851e54a46b206517c574821bb5cc67f170d2156041e9fbc4c9193b45e84a75b sh -c "caddy validate --config /etc/caddy/Caddyfile"
docker run --rm --mount "type=bind,source=$PWD/infra/caddy,target=/etc/caddy,readonly" caddy:2.11.9@sha256:4851e54a46b206517c574821bb5cc67f170d2156041e9fbc4c9193b45e84a75b sh -c "caddy fmt --diff /etc/caddy/Caddyfile"
```

## Compose stack

`infra/compose.yaml` runs four services. None of them publishes a host port. It needs Docker Compose 2.23.1 or later, also in Portainer, because it has an inline config (`configs` with `content`).

| Service | Networks | What it does |
|---|---|---|
| `caddy` | `hop`, `edge` | Serves the web app and sends `/api` to the API. It has the alias `othertongue-app-caddy` on the hop network and the fixed address `172.30.80.2` on `edge` ([`OT_EDGE_SUBNET_PREFIX`](configuration.md#compose-stack)). |
| `api` | `edge`, `backend`, `mail` | The [API](#api-image). It applies the database migrations at each start. It mounts the folder of the [audio mirror](#audio-mirror) read-only at `/audio`. |
| `postgres` | `backend` | PostgreSQL. Its data is in the volume `postgres_data`. |
| `updater` | `updater` | The [DNS updater](#dns-updater). |

The hop network is external: only the front proxy and Caddy may join it. Create it as internal, so that `caddy` has no route out. The `edge` and `backend` networks are internal, so `caddy` and `postgres` have no route to the internet or to your local network. `api` and `updater` have one. The `mail` network gives it to `api`, so that the API can reach the SMTP relay and, for [problem reports](#turn-on-problem-reports), `https://api.github.com`. Only `api` is on that network. It exists also when mail is off. The route is not limited to these: the API can reach the internet, and the local network through the Docker host. If your host allows it, add a firewall rule that limits the traffic from the `mail` network to DNS, the address and port of the relay, and `api.github.com` on port 443. The ACME client is not part of this file. It is a Compose project of its own, which a daily job on the host runs: see [Certificate (ACME client)](#certificate-acme-client).

`docker compose down -v` deletes the database. Set up the [database backups](#database-backups) before users add data.

The steps to deploy this file are in [Deploy the stack](#deploy-the-stack-alpha-0).

The updater reads its token from a file. After you replace the file, restart the updater: a file bind mount can keep the old file.

All services rotate their logs and prohibit new privileges. `caddy`, `api` and `updater` also drop all capabilities and have a read-only root file system. `postgres` does not: its entrypoint starts as root to set the owner of the data, then runs the server as the `postgres` user. The Caddy data volume contains no ACME account key. The stack does not configure the front proxy or its certificate.

### Database secret files

The stack reads three files. Keep them outside the repository and outside shared folders. On the Docker host, run these commands as root. Choose your own folder.

```sh
umask 077
mkdir -p /path/to/secrets && cd /path/to/secrets
openssl rand -hex 32 > postgres-password
openssl rand -hex 32 > postgres-app-password
printf 'postgres://othertongue:%s@postgres:5432/othertongue\n' "$(cat postgres-app-password)" > database-url
chown 70 postgres-app-password   # the postgres user in the PostgreSQL image
chown 10001 database-url         # the API user
chmod 400 postgres-password postgres-app-password database-url
```

Then set the three `_SECRET_PATH` variables to the absolute paths of the files. Use hex passwords as above: other characters can need escapes in the URL.

PostgreSQL reads the two password files only when its data volume is empty. A later change of a file changes no password. If the first start fails (for example, `postgres` cannot read a file), fix the cause. Then delete the database volume and start again. Do this only for a new database, because it deletes all data. Run these commands ([the `otc` function](#start-the-stack)):

```sh
otc down
docker volume rm othertongue_postgres_data
```

Then start the stack again: run `otc up -d`, or click **Update the stack** in Portainer.

### Turn on mail

Mail is off until you set `OT_SMTP_HOST`. The app then runs, but the email endpoints return `503 email_unavailable`. The relay, the sender and the DNS records are in [Email DNS](#email-dns).

1. Make a file for the SMTP password in the folder of the [database secret files](#database-secret-files). On the Docker host, run the commands of this step as root. Run the first command alone: it waits for you. Paste the password and press Enter. The password does not show on the screen and does not go to the shell history.

   ```sh
   (umask 077; stty -echo; trap 'stty echo' EXIT; head -n 1 > /path/to/secrets/smtp-password)
   ```

   Then make the API user (UID 10001) the owner of the file:

   ```sh
   chown 10001 /path/to/secrets/smtp-password
   chmod 400 /path/to/secrets/smtp-password
   ```

2. Set these values in `stack.env` ([step 11](#start-the-stack)). If you use Portainer, set them in the stack environment too. Never put the password there. The variables are listed in [configuration.md](configuration.md#mail).

   | Variable | Value |
   |---|---|
   | `OT_SMTP_HOST` | Host name of the relay |
   | `OT_SMTP_PORT` and `OT_SMTP_TLS` | Leave them out for port 587 with STARTTLS. For port 465, set `OT_SMTP_TLS=tls`. |
   | `OT_SMTP_USER` | User name from the relay |
   | `OT_SMTP_PASSWORD_SECRET_PATH` | Absolute path of the file from step 1 |
   | `OT_MAIL_FROM` | A sender that the relay accepts |
   | `OT_MAIL_REPLY_TO` | Optional. A mailbox that you read. |

3. Start the stack again: run `otc up -d` ([the `otc` function](#start-the-stack)), or update the stack in Portainer.
4. Check the log of the API. It must show `listening`, and not `mail is off`. A wrong or missing value stops the API, and the log names the variable. This check does not connect to the relay.

After you change the password file, restart the API: `otc restart api`.

### Turn on problem reports

[Problem reports](specs/problem-report.md) are off until you set the three `OT_GITHUB_APP_*` values. The app then runs, and `POST /api/v1/problem-reports` returns `503 report_unavailable`. A dedicated GitHub App creates each report as a public issue in `dkt01/OtherTongue`. The API gets short-lived tokens from GitHub with the private key of the App. Use a release whose `infra/compose.yaml` has the line `OT_GITHUB_APP_ID:` under the `api` service: an older file ignores the values without an error.

Do the steps in order. Publishing stays off until step 7.

1. On GitHub, open your account **Settings**, then **Developer settings**, then **GitHub Apps**, then **New GitHub App**. Turn the webhook off. Give one repository permission: **Issues: Read and write**. Allow installation on your account only. Create the App. Note its **Client ID**.
2. Install the App on the repository `OtherTongue` only. The address of the installation page ends with `/installations/<number>`. Note that number: it is the installation ID.
3. List the labels of the repository:

   ```sh
   gh label list --repo dkt01/OtherTongue --limit 200
   ```

   The report uses `in-app-report`, `content-error`, `bug` and `accessibility`. Create each of these labels that is not in the list. Do not run the line of a label that is in the list:

   ```sh
   gh label create in-app-report --repo dkt01/OtherTongue --description "Problem report from the app" --color 1D76DB
   gh label create content-error --repo dkt01/OtherTongue --description "Error in the learning material" --color D93F0B
   gh label create bug --repo dkt01/OtherTongue --description "Something does not work" --color D73A4A
   gh label create accessibility --repo dkt01/OtherTongue --description "Accessibility problem" --color 5319E7
   ```
4. On the App page, choose **Generate a private key**. The browser downloads a `.pem` file. Never put it in the repository, a shared folder, the stack environment or a chat.
5. Check that the [Claude workflow](../.github/workflows/claude.yml) skips the issues of the App ([problem report spec](specs/problem-report.md#4-labels-and-credential)). Do this on your own computer, in Bash (on Windows, Git Bash) with `curl` and `openssl`. Use one shell for all these commands. Set the first three values. Put quotes around the path, and use forward slashes. In Git Bash, for example, `KEY="C:/Users/<you>/Downloads/app-key.pem"`:

   ```sh
   APP=<client ID> INSTALLATION=<installation ID> KEY=<path of the .pem file>
   b64() { openssl base64 -A | tr '+/' '-_' | tr -d '='; }
   NOW=$(date +%s)
   JWT="$(printf '{"alg":"RS256","typ":"JWT"}' | b64).$(printf '{"iat":%d,"exp":%d,"iss":"%s"}' $((NOW - 60)) $((NOW + 480)) "$APP" | b64)"
   JWT="$JWT.$(printf %s "$JWT" | openssl dgst -sha256 -sign "$KEY" -binary | b64)"
   RESPONSE=$(curl -sS -X POST -H "Authorization: Bearer $JWT" "https://api.github.com/app/installations/$INSTALLATION/access_tokens")
   TOKEN=$(printf %s "$RESPONSE" | sed -n 's/.*"token": *"\([^"]*\)".*/\1/p')
   [ -n "$TOKEN" ] || printf '%s\n' "$RESPONSE" | tr '\r\n' '  ' | sed 's/"token" *: *"[^"]*"/"token": "<hidden>"/g'
   ```

   These commands show nothing when GitHub gives a token. The token works for one hour. If they show an answer, it says why there is no token. They hide a token value in that answer. Then create the test issue:

   ```sh
   curl -sS -X POST -H "Authorization: Bearer $TOKEN" https://api.github.com/repos/dkt01/OtherTongue/issues -d '{"title":"Harmless test of the App","body":"@claude this is a test.","labels":["in-app-report","content-error"]}'
   ```

   On GitHub, check that the new issue has both labels and that the author is the App. Assign the issue to yourself. Comment `@claude` on it. Open **Actions**, then **Claude Code**: each of the 3 runs must show **Skipped**. Then delete the issue (**Delete issue** on the right side). If a run is not skipped, or a label is missing, stop: do not do steps 6 to 8.
6. Copy the `.pem` file to the folder of the [database secret files](#database-secret-files) on the Docker host, as `github-app-key.pem`. On the host, as root:

   ```sh
   chown 10001 /path/to/secrets/github-app-key.pem   # the API user
   chmod 400 /path/to/secrets/github-app-key.pem
   ```

   Delete the copy on your computer. Set these values in `stack.env` ([step 11](#start-the-stack)), and in the stack environment if you use Portainer. The variables are listed in [configuration.md](configuration.md#problem-reports).

   | Variable | Value |
   |---|---|
   | `OT_GITHUB_APP_ID` | Client ID from step 1 |
   | `OT_GITHUB_APP_INSTALLATION_ID` | Number from step 2 |
   | `OT_GITHUB_APP_KEY_SECRET_PATH` | Absolute path of the key file on the host |

7. Start the stack again (`otc up -d`, or **Update the stack**). The API log must show `listening`, and not `problem reports are off`. A missing value or a bad key file stops the API, and the log names the variable.
8. This step needs a release that has the report form (bead OtherTongue-6l7.80). With an older release, do it after you update to such a release. Send one harmless report from the app, with the text `Test report. Please ignore.`. The app shows **Report sent** with a link. Check that the issue has the label `in-app-report` and the label of its category. Then delete the issue (**Delete issue**). Do this before you invite users.

To replace the key, generate a new private key on the App page, replace the file on the host, and run `otc up -d --force-recreate api`. Then delete the old key on the App page. To turn reports off, remove the three values and start the stack again.

### Make an invite code

Sign-up needs an invite code ([sign-in spec](specs/auth.md) section 10). Each code works once and expires. No web page makes codes: you make each one on the Docker host. The stack must be running, and the API must have started at least once.

1. Open a shell on the Docker host (on a NAS, usually with SSH) as a user who can run `docker`. The API image has no shell, so you run the command from the host.
2. Find the name of the API container:

   ```sh
   docker ps --filter label=com.docker.compose.project=othertongue --filter label=com.docker.compose.service=api --format '{{.Names}}'
   ```

3. Make the code. Replace `<api container>` with that name:

   ```sh
   docker exec <api container> /usr/local/bin/othertongue-api invite create
   ```

4. The command prints the code and the time when it expires, in UTC:

   ```text
   Invite code: XXXX-XXXX-XXXX-XXXX-XXXX-XXXX-XX
   Expires: <date> <time> UTC
   ```

5. Send the code to one person in a private message. Send codes only to adults (18 or older). Do not put it in a file, a ticket or a shared chat.

A code expires after 14 days. To choose another time, add `--days <1 to 90>` at the end of the command. The database keeps only a hash of the code, so no command can show it again. If you lose a code, make a new one.

The command also writes one log line with `invite_created`. It shows in your terminal, not in the container log. The event also goes to the security log in the database ([sign-in spec](specs/auth.md) section 9). If the command prints server log lines and no code, the API image is older than this command: deploy a newer [release](#make-a-release).

### Give and remove the reviewer role

A native speaker reviews content with an account that has the role `reviewer` ([review portal spec](specs/review-portal.md#92-reviewers-bead-othertongue-fx8t17)). No web page gives the role: you give it on the Docker host. The person signs up first, with an [invite code](#make-an-invite-code).

1. Set [`OT_CONTACT_EMAIL`](configuration.md#api) in `stack.env` ([step 11](#start-the-stack)), and in the Portainer stack environment if you use Portainer. It is the address that reviewers and other users write to. It is public: anyone can read it without sign-in. If your stack environment has the earlier contact setting for reviewers only, rename it to `OT_CONTACT_EMAIL`. The API does not read the earlier name. Then start the stack again. `reviewer grant` refuses to run without the address.
2. Find the name of the API container, as for an [invite code](#make-an-invite-code).
3. Give the role. Use the username of the account and a role ID, for example `ns-1`. The role ID is public: it goes into the content files. Do not use a name of the person. It has lowercase letters and digits in parts joined by `-`, starts with a letter and has at most 32 characters.

   ```sh
   docker exec <api container> /usr/local/bin/othertongue-api reviewer grant <username> <role ID>
   ```

4. To remove the role, run this command. It has effect on the next request of the person. The account keeps its role ID, so a later `grant` with the same role ID gives the role again.

   ```sh
   docker exec <api container> /usr/local/bin/othertongue-api reviewer revoke <username>
   ```

A role ID belongs to one account, and an account has one role ID. No other person ever gets the role ID, also after the account is deleted. There is one exception. If the same person has a new account because the old one was deleted, add `--rebind` to the `grant` command. First check that it is the same person ([ADR-0016](adr/0016-native-speaker-review-portal.md) section 3, rule 3).

Exit code 0 means success, also when nothing had to change. 1 means an error, and the message says why. 2 means a wrong argument. Each change writes one log line, `reviewer_granted`, `reviewer_rebound` or `reviewer_revoked`, which shows in your terminal. The event also goes to the security log in the database ([sign-in spec](specs/auth.md#9-security-log)). The security log holds the account ID, not the role ID.

### Load a review set

A review set is one JSON file with the open rows of one batch file ([review portal spec](specs/review-portal.md#3-review-set-json)). The tool `npm run review:set -- <batch file>` writes it to `review-email-out/<batch>-set.json`. You load it on the Docker host. No web page loads a set, so a set and an [export](#export-close-and-purge-a-review) need the Docker host. First [give the reviewer role](#give-and-remove-the-reviewer-role) to the account with the role ID of the `**Reviewer:**` line of the batch file.

1. Copy the set file to the Docker host.
2. Find the name of the API container, as for an [invite code](#make-an-invite-code).
3. Load the set. `-i` gives the file to the command on standard input, so do not leave it out.

   ```sh
   docker exec -i <api container> /usr/local/bin/othertongue-api review load < <batch>-set.json
   ```

4. The command prints the batch number, the number of items and the role ID. The reviewer sees the set on the `/review` page of the app ([reviewer quick start](review-portal.md#reviewer-quick-start)).
5. Do this step only if one more reviewer must answer the same set. First give that person the role. Then give that person the set. `<batch>` is the batch number, for example `900`.

   ```sh
   docker exec <api container> /usr/local/bin/othertongue-api review assign <batch> <role ID>
   ```

   Only the answers of the role ID of the `**Reviewer:**` line can fill the cells of the batch file. A closed set takes no new reviewer: the command then fails with exit code 1. A repeat for a reviewer that the set has changes nothing, also on a closed set.

The set file of an audio batch holds its clips in the listening order ([review portal spec](specs/review-portal.md#134-the-audio-set-file)). Make it from a committed audio batch file with the same tool, for example `npm run review:set -- content/review/<date>-audio-batch-<n>.md`. Each run makes a new order, and the portal refuses a second file of a loaded batch. So load the file of one run. Load it with the `review load` command of step 3, after the [audio mirror](#audio-mirror) has its clips and the stack has [`OT_AUDIO_MIRROR_DIR`](configuration.md#audio-mirror). Do not load an audio set before the audio card (bead OtherTongue-fx8t.33) is deployed: the web app cannot show it. The command checks each clip and refuses the set when one is missing or has other bytes. An audio set has one reviewer, so `review assign` refuses it.

Each batch file goes into the portal once. The same file again changes nothing. A changed file of a batch that is loaded is refused, and the loaded set stays. So put a new question in a new batch file. A load also fails when another loaded set has the batch number, or when no account with the role `reviewer` has the role ID. An error names the field of the file and the problem.

Exit codes are as for the [reviewer commands](#give-and-remove-the-reviewer-role). Each change writes one log line, `review_set_loaded` or `review_assigned`, which shows in your terminal. The event also goes to the table `review_audit_events` in the database. It holds the batch number and the role ID, and no account ID.

### Export, close and purge a review

The [review portal spec](specs/review-portal.md#9-admin-commands) gives the full rules of these commands. Find the name of the API container, as for an [invite code](#make-an-invite-code). The apply tool `npm run review:apply` reads the export file and fills the batch files: see [Answers from the portal](review-email.md#answers-from-the-portal). These commands need the Docker host. The [review portal guide](review-portal.md#admin-steps) gives a full round in order.

1. Export the answers and comments that no earlier export holds. Run the command in a POSIX shell. Use a new file name each time, outside every git work tree. The file holds answer text, so `umask 077` lets only you read it.

   ```sh
   (umask 077; docker exec <api container> /usr/local/bin/othertongue-api review export create > <file outside the repository>)
   ```

   The command prints the export ID, the SHA-256 and the number of answers and comments in your terminal. Write down the export ID: it is also the field `export_id` of the file. If the answers are not added to GitHub, delete the file no later than 90 days after collection. Set a private reminder for that day. When there is nothing to export, the command says so and writes nothing to the file. Delete that empty file. After an export, the reviewer can add only a comment to an exported item. If a message says that the export exists but was not printed, release its rows with step 2. Use the export ID in the message. Then export again.

2. If the file is lost or wrong, and you did not apply it, release its rows. The next export takes them again. Delete the old file.

   ```sh
   docker exec <api container> /usr/local/bin/othertongue-api review export void <export ID>
   ```

3. When the answers PR of an export merges, record the UTC date of the merge. It is the date part of `gh pr view <number> --json mergedAt`. The 90 days of its rows start on that date. If you recorded a wrong date, run the command again with the correct date. The date must be from 1 day before the export to 1 day after today (UTC). Then delete the export file. If you do not mark an export applied, `review purge` deletes its rows 90 days after the export ([rule R2](specs/review-portal.md#101-rules)).

   ```sh
   docker exec <api container> /usr/local/bin/othertongue-api review export applied <export ID> --date <YYYY-MM-DD>
   ```

4. Delete rows due under the [retention rules](specs/review-portal.md#10-retention). Run the [recurring purge procedure](#recurring-review-purge), including after each export round and before you close a set. `--dry-run` shows counts and deletes nothing. It does not replace the deletion run.

   ```sh
   docker exec <api container> /usr/local/bin/othertongue-api review purge --dry-run
   docker exec <api container> /usr/local/bin/othertongue-api review purge
   ```

5. Close a set when it must take no more answers and comments. No command opens it again. The next export still takes its rows. `<batch>` is the batch number.

   ```sh
   docker exec <api container> /usr/local/bin/othertongue-api review set close <batch>
   ```

Exit codes are as for the [reviewer commands](#give-and-remove-the-reviewer-role). Only `review export create` writes to standard output. Each change writes one log line and one row of `review_audit_events`, with no answer text and no account ID.

### Recurring review purge

The admin runs `review purge` by hand. There is no automatic timer.

Do these steps before the first pilot. Do not start the pilot until they are complete.

1. Name a primary operator and a backup. Each must be an admin of the portal, because access to the container gives access to all review data.
2. Set a daily reminder for each of them.
3. Make sure that each of them can run the command and gets the reminder.
4. Record the two owners, the reminder, the first due date and the check results in the private operations record. This record is a local bead or a private document. Do not put names or host details in this repository.

Run the purge each day at the same UTC time. Do this also when no review is active, and after the last set closes. Continue for as long as the database holds review data.

After each run:

1. Check the exit status and the output of the command.
2. Run `review purge --dry-run`. If it shows due rows, find the cause and run the purge again.
3. Record the time, the result and the next due time in the private operations record.

A dry run alone is not a purge. The backup checks the record after each due time. If no success is recorded, the backup runs the purge.

If a run is missed or fails, run it as soon as possible. Find and correct the cause. Record the delay and the result. If no run succeeds for 48 hours, tell the person who is responsible for operations. Data can then stay longer than the notice window. Try again each day.

The 90-day rules select a row only when its time has arrived. A voided export record is due on any run. The [reviewer notice](legal/reviewer-notice.md#how-long-it-is-kept) allows up to two days after the 90-day mark. The notice window does not apply to export files on the admin's computer. Delete those files as the row "Export files on the admin's computer" of the notice says.

## Minimum app build

`OT_MIN_APP_BUILD` is the oldest app build that the API accepts ([ADR-0015](adr/0015-api-versioning.md) section 4). A request from a lower build gets `400 update_required`, and the app will show "Update needed" (bead OtherTongue-uei.70). If the variable is not set, the API accepts every build. Raise it only to force users off a build that you cannot support. The format and the check are in [configuration.md](configuration.md#api) and [App build check](building.md#app-build-check).

The [Compose stack](#compose-stack) passes this variable to the API only when `stack.env` or the Portainer stack environment has it. To remove the minimum, delete the line. Do not leave `OT_MIN_APP_BUILD=` with no value: the API does not start with an empty value.

Use an `infra/compose.yaml` from a release that has this variable. An older Compose file ignores the value without an error. Check the file before you use the steps below: it has the line `OT_MIN_APP_BUILD:` under the `api` service.

Do not raise the minimum before the app has the "Update needed" screen (bead OtherTongue-uei.70). Without it, users see a failed request and no reason.

The minimum must never be higher than the build number of the web app that is deployed. If it is, every user gets "Update needed" and no build exists that they can update to.

### Read the build number of a release

Each release has its build number as the line `App build: <number>` in its GitHub release notes. Use that line as the source. The release text holds this line, and a person compares it with the run summary ([Make a release](#steps), step 13). If the line is missing, run `git rev-list --count <tag>` in a full clone ([Build number](building.md#build-number)). A tag that was moved gives a wrong number. The number of the web app that runs now is the number of the release whose Caddy image you deployed.

### Raise the minimum

1. [Make a release](#make-a-release) that has the new web app. Write down its build number from the release notes.
2. [Deploy](#update-to-a-newer-release) that release. Run `otc ps` ([the `otc` function](#start-the-stack)), or look in Portainer, and check that the Caddy image has the digest of the release. Then check that the web app loads.
3. Only then set `OT_MIN_APP_BUILD` in `stack.env`, and in the Portainer stack environment if you use Portainer. Set it to the oldest build that you still support. It must not be higher than the build number of the release that you deployed. Users who have not loaded the new version yet see "Update needed".
4. Restart the API: run `otc up -d`, or update the stack in Portainer. The API reads the variable only at start. If the value is not valid, the API does not start, and its log names the variable. To recover, fix or remove the value and run the same command again.
5. Check that the `api` container has `OT_MIN_APP_BUILD` with your value: open the container in Portainer and look at its environment variables, or run `docker inspect` on it. Then check that the web app loads and works. Users on a lower build now get "Update needed".

### Lower the minimum before you roll back

1. Find the build number of the older release ([above](#read-the-build-number-of-a-release)).
2. Lower `OT_MIN_APP_BUILD` to a number that is not higher than that build number, or remove the variable.
3. Restart the API as in step 4 of [Raise the minimum](#raise-the-minimum).
4. Then [roll back](#roll-back-to-an-earlier-version) to the older release. If you roll back first, the older web app sends a lower build number. Each request to `/api/v1/` then fails with `update_required`. The health check and the OpenAPI document are exempt.

## Database backups

A script on the host dumps the database once each day and encrypts the dump with [`age`](https://age-encryption.org) ([ADR-0005](adr/0005-hosting-deployment-and-tls.md) section 5). The host holds only the public key. So it cannot read its own backups, and a person who takes the host or a backup cannot read them.

| Item | Value |
|---|---|
| Files in the repository | `infra/backup/backup.sh` (the dump job), `offsite.sh` (the daily job with the [off-site copy](#4-set-up-the-off-site-copy)), `lib.sh`, `restore-test.sh`, `Dockerfile` (`age`) |
| Dump | `pg_dump --format=custom` of the database `othertongue`, through `docker exec`. No unencrypted copy goes to the disk. |
| File name | `othertongue-<UTC time>.dump.age`, for example `othertongue-20260131T031500Z.dump.age`. Only root can read it. |
| Retention | The job keeps the newest dump of each of the last 7 days, 4 weeks (Monday to Sunday) and 6 months that have a dump. One dump can count for more than one of these. It deletes the other dumps only after a new dump succeeds. |
| Check order | The job checks its folder, settings file, backup folder and dump dates first. These checks delete nothing. The checks of the container name and recipient come after the 183-day deletion. |
| 183-day limit | Each run deletes dumps more than 183 days old, except the newest, even if the dump fails. A newest dump that is more than 183 days old stops the job before it deletes anything and before it makes a new dump. A new dump would make the old dumps eligible for deletion in the same run, before a person confirms the dates. The job detects a fast host clock only when the newest dump looks more than 183 days old. A smaller clock error is not detected, and the job can then delete older dumps in one run. The job catches a future-dated dump only after the clock is correct again. |
| Delete only | `backup.sh --prune` applies both rules and makes no new dump. |
| Failure | The script prints a `backup: error:` line and exits with an error. If it made no new dump, it deletes no dump that is 183 days old or less. |
| Settings | `backup.env` in the job folder ([configuration.md](configuration.md#database-backup)) |
| Job folder | Owned by root. Only root can write it. It holds `backup.sh`, `lib.sh`, `backup.env` and, for the off-site copy, `offsite.sh` and the folder `rclone`. |
| Backup folder | Owned by root. Only root can write it. The script checks this. |

The host needs Docker, a task scheduler that can run a script as root, and a POSIX shell with `date`, `find`, `head`, `id`, `ls`, `mktemp`, `sed`, `sort`, `sync` and `tail` (BusyBox has all of them). It does not need `age`: the script runs it from a small image that you build once.

The backup holds the database only. Do not back up the ACME account key or the certificate key: after a loss, make new ones ([ADR-0013](adr/0013-tls-at-the-front-reverse-proxy.md) sections 1 and 4). The Caddy data volume holds no key. You can make the [database secret files](#database-secret-files) and the DNS tokens again.

A person must do the steps in the next 5 sections. To update the job later, or to fix a failed run, see [operations.md](operations.md#database-backups).

### 1. Make the key pair

Do this on your own computer, **not on the host**. You need Docker and a copy of the repository. In Git Bash on Windows, first run `export MSYS_NO_PATHCONV=1`.

```sh
docker build -t othertongue-backup-age:local infra/backup
mkdir -p -m 700 ~/.othertongue
(umask 077; docker run --rm --network none --entrypoint /age-keygen othertongue-backup-age:local > ~/.othertongue/backup.key)
grep 'public key' ~/.othertongue/backup.key
```

The last command prints the public key. It starts with `age1`. The file is the private key.

- Keep two copies of the private key in two safe places, for example a password manager and a USB stick that you keep offline.
- When the two copies exist, delete the file on your computer: `rm ~/.othertongue/backup.key`. Put it on your computer again only for a restore test.
- Never copy the private key to the host or into the repository. Never put it with the off-site copy.
- If you lose the private key, nobody can read the backups. Then make a new key pair and put the new public key in `backup.env`.

### 2. Set up the job on the host

Do these steps as root, from a copy of the repository at the version that you deploy.

1. Choose two absolute paths: the job folder and the backup folder. Do not use a shared network folder or a folder in the repository. Only root may write the job folder and each folder above it.
2. Make the folders, copy the scripts and build the image. Replace the two paths:

   ```sh
   JOB=/replace/with/absolute/path/to/backup-job
   BACKUPS=/replace/with/absolute/path/to/backups

   install -d -o root -g root -m 0700 "$JOB" "$BACKUPS"
   install -o root -g root -m 0700 infra/backup/backup.sh "$JOB/backup.sh"
   install -o root -g root -m 0600 infra/backup/lib.sh "$JOB/lib.sh"
   docker build -t othertongue-backup-age:local infra/backup
   ```

3. Find the name of the PostgreSQL container:

   ```sh
   docker ps --filter label=com.docker.compose.project=othertongue --filter label=com.docker.compose.service=postgres --format '{{.Names}}'
   ```

4. Write the settings file. Replace the public key and the container name:

   ```sh
   (umask 077; cat > "$JOB/backup.env" <<EOF
   OT_BACKUP_DIR="$BACKUPS"
   OT_BACKUP_AGE_RECIPIENT=age1replacewithyourpublickey
   OT_BACKUP_CONTAINER=replace-with-postgres-container-name
   EOF
   )
   ```

   If `docker` is not at `/usr/bin/docker`, add this line to `backup.env`. `command -v docker` prints the path.

   ```sh
   OT_BACKUP_DOCKER=<absolute path of docker>
   ```

5. Run the job once with its absolute path: `"$JOB/backup.sh"`. It must print `backup: wrote` and a file name.

### 3. Schedule the daily backup

Add one task to the host task scheduler:

- User: root.
- Time: once each day, at the same time.
- Command: the absolute path of `backup.sh` in the job folder.
- Turn on the notice for a failed run. Without it, you do not learn that the backups stopped.

A task that is deleted or turned off gives no notice. Then no run makes a dump, and no run deletes an old dump. After each system update of the host, check that the task exists and is turned on.

### 4. Set up the off-site copy

A lost disk or a lost host must not lose the backups ([ADR-0005](adr/0005-hosting-deployment-and-tls.md) section 5, question Q5). `infra/backup/offsite.sh` runs `backup.sh` and then copies the dumps to an app folder of a Dropbox account, with [rclone](https://rclone.org/dropbox/) in a pinned image. Set it up before the first user or reviewer.

**Temporary exception (human, 2026-12-22).** The copy goes to the owner's personal Dropbox account, on the Plus plan.

- A provider that processes personal data for you should give you a data processing agreement. A personal Dropbox account has none.
- Dropbox can store the files in the United States or in other countries. The [reviewer notice](legal/reviewer-notice.md) and the [Alpha 1 privacy note](legal/alpha-1-privacy-note.md) tell users this.
- Only encrypted dumps go there. Dropbox has no key that can read them.
- Where they apply, the GDPR and UK GDPR (Article 28(3)) and India's Digital Personal Data Protection Act 2023 (section 8(2)) require a contract with such a provider.
- The exception ends when the copy moves to a provider that gives a data processing agreement. Look at it again before gate G6.
- After a move, delete the dumps in Dropbox permanently, delete the Dropbox app, and update the two notices.

What `offsite.sh` does:

| Item | Value |
|---|---|
| Order | It runs `backup.sh` first. If that fails, it copies nothing and deletes nothing off-site. |
| What it copies | Only a file that has a dump name, has the `age` header and is at most 55 days old, by the date in its name. |
| What it deletes off-site | A file with a dump name that is more than 55 days old, or that is not in the backup folder. It does not delete other files. |
| Delete limit | If more than 5 files are due for deletion, it deletes none of them and fails. It copies the new dump first. |
| A plain file or a link with a dump name | It does not copy the file, deletes nothing off-site and fails. |
| Failure | The script prints an `offsite: error:` line and exits with an error. |
| Private key | Not needed on the host. |

The copy must follow these rules:

- Only you and this job may write the app folder. `age` does not prove who made a dump. A person who has the public key and can write the copy can put a false dump there.
- Do not share the app folder.
- Protect the Dropbox account with a unique password and two-step verification.
- A copy must not stay longer than 183 days. While the job runs, the longest time is 176 days:
  - 56 days in the app folder. The daily run deletes a dump after it is 55 days old.
  - 30 days in which Dropbox Plus can recover a deleted file.
  - Up to 90 more days until Dropbox removes the file ([Dropbox help: deleted files](https://help.dropbox.com/delete-restore/deleted-files)).
- Before you change the plan, check the two Dropbox times. The sum of 56 days and these two times must stay below 183 days. Do not use a plan or add-on that keeps deleted files more than 30 days.
- If the job stops or fails, no run deletes an old dump off-site. Then act on the notice.
- The Dropbox desktop app can copy the app folder to your computer. In its settings, turn off the sync of the `Apps` folder. Never put the private key in Dropbox.
- No snapshot may keep a dump for more than 183 days. This also applies to snapshots of the backup folder on the host.

**If you lose the backup folder,** act before the scheduled task runs again. A run with a new folder can delete off-site dumps, up to the delete limit.

1. Turn off the scheduled task.
2. Copy the off-site dumps back into the backup folder.
3. Then turn on the task again, with `offsite.sh`.

**If you lose the host,** no job deletes the off-site dumps. Do this each week until the job runs again:

1. Delete by hand each dump in the app folder that is more than 55 days old. Keep the newest dump until a restore succeeds.
2. In Dropbox, open **Deleted files**. Select those dumps, then **Delete permanently**.

#### Off-site copy steps

Steps 1 to 3 are on your own computer. It needs a web browser and [rclone](https://rclone.org/downloads/). On Windows, you can use `winget install Rclone.Rclone`.

1. Make a Dropbox app. It limits the token to one folder.
   1. Open the [Dropbox App Console](https://www.dropbox.com/developers/apps/create).
   2. Select **Scoped access**, then **App folder**. Give the app a name that no other app has. Select **Create app**.
   3. On the **Permissions** tab, select `account_info.read`, `files.metadata.read`, `files.metadata.write`, `files.content.read`, `files.content.write` and `sharing.write`. Dropbox then also selects `sharing.read`. rclone always asks for `sharing.write`, although the job does not use it. The app folder still limits the token. Select **Submit**.
   4. On the **Settings** tab, add the redirect URI `http://localhost:53682/`. Keep the **App key** and the **App secret** for step 2.
2. Get the token. Run:

   ```sh
   mkdir -p ~/.othertongue
   rclone --config ~/.othertongue/rclone.conf config
   ```

   Select `n` (new remote). Name it `otdropbox`. Select the storage type `dropbox`. Give the App key as `client_id` and the App secret as `client_secret`. Keep the other defaults. The browser opens: sign in and allow the app. Then quit rclone config.
3. The file `~/.othertongue/rclone.conf` now holds the App secret and the token. Do not put it in the repository or in Dropbox. Copy it to the host in a safe way, for example with `scp`. Keep your copy for restore tests; only you may read it.
4. On the host, as root, from a copy of the repository at the version that you deploy, install the script and get the rclone image. Use the job folder of [step 2 of the job setup](#2-set-up-the-job-on-the-host). The last command reads the image reference from the script:

   ```sh
   JOB=/replace/with/absolute/path/to/backup-job
   install -o root -g root -m 0700 infra/backup/offsite.sh "$JOB/offsite.sh"
   install -d -o root -g root -m 0700 "$JOB/rclone"
   docker pull "$(sed -n 's/^image=${OT_OFFSITE_RCLONE_IMAGE:-\(.*\)}$/\1/p' infra/backup/offsite.sh)"
   ```

5. Move the file from step 3 into the job folder. Replace the first path:

   ```sh
   install -o root -g root -m 0600 /replace/with/path/of/copied/rclone.conf "$JOB/rclone/rclone.conf"
   rm /replace/with/path/of/copied/rclone.conf
   ```

6. Run the job once: `"$JOB/offsite.sh"`. It must print `backup: wrote`, then `offsite: the off-site copy has` and the same file name.
7. In the host task scheduler, change the command of the [daily task](#3-schedule-the-daily-backup) from `backup.sh` to `offsite.sh`, with its absolute path. Keep the notice for a failed run. Run the task once from the scheduler, and check that it succeeds.
8. Test a restore from the off-site copy. On your own computer, copy the dumps into an empty folder:

   ```sh
   rclone --config ~/.othertongue/rclone.conf copy otdropbox:dumps /path/to/empty-folder
   ```

   Then do the [restore test](operations.md#run-the-restore-test) with that folder. After the test, delete the folder with the downloaded dumps, and empty the recycle bin. No job deletes these copies.

### 5. Run the restore test

Do the [restore test](operations.md#run-the-restore-test) on your own computer. Do it after this setup and before gate G2.

## Certificate (ACME client)

The ACME client gets the certificate of `app.othertongue.net` from Let's Encrypt, with DNS-01 at deSEC. The front proxy serves it. Decision: [ADR-0013](adr/0013-tls-at-the-front-reverse-proxy.md) sections 1, 2, 4 and 5. The settings are in [configuration.md](configuration.md#certificate-job).

| Item | Value |
|---|---|
| Client | [lego](https://go-acme.github.io/lego/), the image `goacme/lego`, pinned by tag and digest in `infra/acme/compose.yaml` |
| Files in the repository | `infra/acme/compose.yaml`, `infra/acme/renew-cert.sh` (the daily job), `infra/acme/acme.env.example` |
| Client user | UID 10002, primary group 10002 |
| Certificate group | GID **10002**. Only the client and the front proxy are in it. |
| Certificate folder | Owner 10002, group 10002, mode `0750`. It holds only `fullchain.pem` and `privkey.pem`, both mode `0640`. |
| Account folder | Owner 10002, mode `0700`. It holds the ACME account key and the client copy of the certificate and key. It is not backed up. |
| Token file | The path in `OT_ACME_TOKEN_SECRET_PATH`. Owner 10002, mode `0400`. It holds the `caddy-acme` token. In the container it is `/run/secrets/acme_dns_token`. |
| Propagation wait | 3 minutes (`LEGO_DNS_PROPAGATION_WAIT` in `infra/acme/compose.yaml`). After the client writes the TXT record, it waits this time and then asks Let's Encrypt to check. It does no propagation check of its own. A run with nothing to renew does not wait. |
| Job folder | Owned by root. Only root can write it. It holds `renew-cert.sh`, `compose.yaml`, `acme.env`, the log and the lock. |

The client is a Compose project of its own (`othertongue-acme`). It is not in `infra/compose.yaml`, so a change or removal of the app stack does not touch it. It runs once and exits. It has its own network, no published port, a read-only root file system and no capabilities. It never gets the Docker socket.

The daily job does these steps:

1. It runs the client once. The client gets a certificate if it has none. It renews when 30 days or fewer are left, or earlier if Let's Encrypt asks for it.
2. It checks that the stored key matches the stored certificate, and that the certificate has not expired. If not, it changes nothing.
3. It replaces the two files in the certificate folder. Each file is replaced in one step.
4. It runs the proxy's config test. If the test fails, it does not reload.
5. It reloads the proxy. It never restarts it.

If the client fails, the job still does steps 2 to 5 with the stored certificate, and then reports the failure.

### Set up the host

The host needs Docker with Compose (the `docker compose` command), `openssl` and a task scheduler that can run a script as root. The job uses `flock` if the host has it. Do these steps as root, from a copy of the repository at the version that you deploy.

1. Check the host.
   - Run `docker compose version`. It must print a version. Step 6 checks that this version can read the Compose file.
   - Run `getent passwd 10002` and `getent group 10002`. Both must print nothing. If the host has no `getent`, run `grep -w 10002 /etc/passwd /etc/group`. If a user or a group already has the number 10002, stop and ask the human. That user or group could read the key.
2. Choose four absolute paths: the job folder, the account folder, the certificate folder and the token file.
   - Do not use a shared network folder or a folder in the repository.
   - Do not use a folder that a container mounts, except as this page says.
   - Only root may write the job folder and each folder above it.
   - The job folder and its files must have no access control list (ACL). Step 3 checks this.
   - Put the certificate folder on a file system that the host mounts before Docker starts. The Docker data folder is on such a file system.
   - If the folder is missing when the proxy starts, the proxy can fail to start. Its other sites then go down too.
3. Make the folders. Replace the four paths:

   ```sh
   JOB=/replace/with/absolute/path/to/job-folder
   ACCOUNT=/replace/with/absolute/path/to/acme-account
   CERTS=/replace/with/absolute/path/to/app-cert
   TOKEN=/replace/with/absolute/path/to/acme-token

   install -d -o root -g root -m 0700 "$JOB"
   install -d -o 10002 -g 10002 -m 0700 "$ACCOUNT"
   install -d -o 10002 -g 10002 -m 0750 "$CERTS"
   install -o root -g root -m 0700 infra/acme/renew-cert.sh "$JOB/renew-cert.sh"
   install -o root -g root -m 0600 infra/acme/compose.yaml "$JOB/compose.yaml"
   install -o root -g root -m 0600 infra/acme/acme.env.example "$JOB/acme.env"
   ```

   Then check the job folder for an ACL with the ACL tool of the host. For POSIX ACLs, this command must print nothing:

   ```sh
   getfacl -R --skip-base "$JOB"
   ```

   If the host uses a different type of ACL, use the tool for that type. Do not rely on the job for this check. It sees only an ACL that `ls -l` on the host marks with a `+` after the mode. It refuses to run then.

4. Write the token file. Use bash. The token does not go into the shell history:

   ```bash
   (umask 077; read -rs -p 'caddy-acme token: ' T && printf '%s' "$T" > "$TOKEN")
   chown 10002:0 "$TOKEN"
   chmod 0400 "$TOKEN"
   ```

5. Give the front proxy read access to the certificate folder.
   - Mount the folder read-only into the proxy container.
   - Add the group 10002 to the proxy container (in Compose: `group_add: ['10002']`).
   - Do not add any other user or container to that group.
   - Do not name the files in a site config yet.
6. Edit `$JOB/acme.env`. Set the three paths. Set the name of the proxy container, and its config test command and reload command. Keep `OT_ACME_CA=letsencrypt-staging`. If `docker` or `openssl` is not in `/usr/bin`, set their paths too. The job looks for `flock` in `/usr/sbin`, `/usr/bin`, `/sbin` and `/bin`. If the host has it in a different folder, set `OT_ACME_FLOCK` to its path. Then check that Compose can read the files:

   ```sh
   docker compose --env-file "$JOB/acme.env" -f "$JOB/compose.yaml" config --quiet
   ```

   It must print nothing. An error about a property that is not allowed means that Compose is too old. Update Docker before you go on.

The commands in the next sections use this shell function. Define it in your root shell:

```sh
JOB=/replace/with/absolute/path/to/job-folder
acme() { docker compose --env-file "$JOB/acme.env" -f "$JOB/compose.yaml" "$@"; }
```

### First certificate (staging)

A staging certificate tests the token and the setup without the production rate limits. Browsers do not trust it. Bead OtherTongue-2gt records this test.

1. Run the job with its absolute path:

   ```sh
   "$JOB/renew-cert.sh"
   cat "$JOB/renew-cert.log"
   ```

2. Check the folder and the certificate. Use your path for `$CERTS`:

   ```sh
   ls -ln "$CERTS"
   openssl x509 -in "$CERTS/fullchain.pem" -noout -issuer -enddate -ext subjectAltName
   ```

   The folder must hold `fullchain.pem` and `privkey.pem` only. The issuer name has `(STAGING)`. The only name is `app.othertongue.net`.
3. In the deSEC panel, check that no TXT record at `_acme-challenge.app` is left.
4. Go back to [the front proxy steps](#caddy-behind-the-front-proxy) (step 2). Name the files in the site config, run the config test and restart the proxy (step 3). Come back here for the production certificate.

If the client cannot write the DNS record, do not make the token wider, and do not use a zone-wide token. Record the error, without the token, in bead OtherTongue-ii2. The fallback is HTTP-01 (ADR-0013 section 2). The files for HTTP-01 do not exist yet, so ask the human first.

### Production certificate

1. In `$JOB/acme.env`, set `OT_ACME_CA=letsencrypt`.
2. Run `"$JOB/renew-cert.sh"`. The client makes a second account and gets the production certificate. The job replaces the staging files and reloads the proxy.
3. From outside the home network, open `https://app.othertongue.net`. The browser must accept the certificate.
4. Add the CAA records now. Get the account URI first ([The ACME account and CAA](#the-acme-account-and-caa)).

After this, do not set `letsencrypt-staging` in `acme.env` again. The job would replace the production certificate with a staging one.

### Schedule the daily job

Add one task to the host task scheduler:

- User: root.
- Time: once each day. Choose a minute that is not `00`.
- Command: the absolute path of `renew-cert.sh` in the job folder.
- Turn on the notice for a failed run, if the scheduler has one. The job exits with an error and prints one line when a step fails.

The [certificate monitor](operations.md#certificate-monitor) is the second alarm.

### After a restart of the host

Restart the host once after the setup, and after each change of the storage. Then run:

```sh
"$JOB/renew-cert.sh" --check
```

It checks that both files are in the certificate folder, that they match and that the certificate has not expired. It does not need Docker. Check also that the proxy runs and that its sites answer.

If the check says that a file is missing, check that the file system of the certificate folder is mounted. If the host mounted it after Docker started, do one of these:

- Move the folder to a file system that the host mounts before Docker starts.
- Or change the host so that it mounts this file system first.

### The ACME account and CAA

The client keeps one account for production and one for staging, in the account folder. The CAA record names the account by its URI. Print the URI of the production account. It is the value of `accountURL`:

```sh
acme run --rm --no-deps -T --entrypoint cat client /data/accounts/acme-v02.api.letsencrypt.org/othertongue/account.json
```

Add the CAA records of ADR-0013 section 4 with that URI:

1. In the deSEC panel, open **Domains**, `othertongue.net`. Add one record set with type `CAA`, an empty host name (the apex) and TTL `3600`.
2. Give it these two values. Put the account URI of the command above in place of `<account URI>`. It looks like `https://acme-v02.api.letsencrypt.org/acme/acct/1234567890`. It is not a secret.

   ```text
   0 issue "letsencrypt.org; accounturi=<account URI>"
   0 issuewild ";"
   ```

3. Check the records on a computer with `dig`. Both values must show:

   ```sh
   dig CAA othertongue.net +short @ns1.desec.io
   ```

4. Compare the `accounturi` in the `dig` output with `accountURL` in `account.json`, character by character. A wrong URI gives no error at once. A later renewal fails.
5. Check that `dig CAA app.othertongue.net +short @ns1.desec.io` prints nothing. A CAA record at the app host would replace the apex records.

The deSEC tokens on the host cannot write these records ([Tokens](#tokens)). Then [test the certificate monitor](operations.md#test-the-alert).

**A staging test when CAA is set.** Let's Encrypt staging also checks CAA. The production record does not allow the staging account, so the test fails. Do one of these:

- Add a second `issue` record with the staging account URI. Remove it after the test.
- Or remove the CAA records for the test, and add them again after it.

Wait for the TTL of the CAA record after each change. These commands make the staging account, print its URI, and then test DNS-01. They do not change the certificate folder:

```sh
acme run --rm --no-deps -e LEGO_SERVER=letsencrypt-staging client accounts register
acme run --rm --no-deps -T --entrypoint cat client /data/accounts/acme-staging-v02.api.letsencrypt.org/othertongue/account.json
acme run --rm --no-deps -e LEGO_SERVER=letsencrypt-staging -e LEGO_CERT_NAME=letsencrypt-staging client run --renew-force
```

**A lost account, or a new host.** The account key is not backed up. `docker compose down -v` does not delete it, because it is in the account folder. If you lose that folder:

1. Make a new empty account folder (step 3 of [Set up the host](#set-up-the-host)). If its path is new, set `OT_ACME_ACCOUNT_DIR`, then run `docker volume rm othertongue-acme_account`.
2. Run `acme run --rm --no-deps client accounts register`. Print the new URI with the command above.
3. Add the new URI to CAA. Wait for the TTL of the CAA record.
4. Run the job. It gets a certificate with a new key.
5. Remove the old URI from CAA.

### Replace the token

Make the new token first ([Make the tokens again](#make-the-tokens-again)). Then write it to the file at `OT_ACME_TOKEN_SECRET_PATH` with the commands in step 4 of [Set up the host](#set-up-the-host). No restart is needed: each job run starts a new container. The client uses the token only when it renews, so test it with the staging commands above.

### If the key may have leaked

1. Revoke the certificate: `acme run --rm --no-deps client certificates revoke --reason 1`
2. Run `"$JOB/renew-cert.sh"`. It gets a new certificate with a new key and reloads the proxy.
3. Check the [certificate monitor](operations.md#certificate-monitor).

### If the account key may have leaked

A thief can change the account key before you do. Step 1 shows if this occurred.

1. Run `acme run --rm --no-deps client accounts keyrollover`, and answer `Y`.
2. Read the output, and continue as follows:
   - No `ERROR` line, and a line with `Private key saved`: go to [The new key is accepted](#the-new-key-is-accepted).
   - An error with `JWS verification error` or `unauthorized`: Let's Encrypt rejects the stored key. Go to [The stored key is rejected](#the-stored-key-is-rejected).
   - Any other error, for example a network error: correct the cause, then do step 1 again. If the same error stays for some hours, go to [The stored key is rejected](#the-stored-key-is-rejected).

#### The new key is accepted

The old key no longer works. The account URI did not change, so do not change the CAA records.

1. The certificate key can be exposed too. Do the steps in [If the key may have leaked](#if-the-key-may-have-leaked).
2. In the [certificate monitor](operations.md#certificate-monitor), find certificates that are not yours. Report them to Let's Encrypt.

#### The stored key is rejected

You need a new account. It can revoke the old certificate after it gets its own certificate. Keep the old account folder until step 8, because it holds the old certificate.

1. Turn off the [daily job](#schedule-the-daily-job) in the task scheduler.
2. Make a new account folder at a new path. Do not change or delete the old folder.

   ```sh
   OLD=/replace/with/the/present/OT_ACME_ACCOUNT_DIR
   NEW=/replace/with/absolute/path/to/new-acme-account
   install -d -o 10002 -g 10002 -m 0700 "$NEW"
   ```

3. In `$JOB/acme.env`, set `OT_ACME_ACCOUNT_DIR` to the new path. Then run `docker volume rm othertongue-acme_account`.
4. Run `acme run --rm --no-deps client accounts register`. Print the new URI with the command in [The ACME account and CAA](#the-acme-account-and-caa).
5. In CAA, replace the old URI with the new URI. Do not keep both. Check the record with the `dig` command of that section. Then wait for the TTL of the CAA record.
6. Run `"$JOB/renew-cert.sh"`. The new account gets a certificate with a new key, and the job reloads the proxy. If the job fails, correct the cause before you continue.
7. Copy the old certificate into the new folder, then revoke it:

   ```sh
   install -o 10002 -g 10002 -m 0600 "$OLD/certificates/letsencrypt.crt" "$NEW/certificates/leaked.crt"
   acme run --rm --no-deps client certificates revoke --cert.name leaked --keep --reason 1
   ```

   The output must have `The certificate has been revoked`. Let's Encrypt can record a different reason than `1`.
8. Delete the old account folder. It holds the leaked keys.
9. Turn on the daily job again.
10. Wait until 8 hours after the TTL of step 5 ended. For about 7 hours after a domain check, Let's Encrypt does not read CAA again, so the old account can still get a certificate. The 8 hours include a margin.
11. In the [certificate monitor](operations.md#certificate-monitor), find certificates that are not yours. Report them to Let's Encrypt.

### Update the job

After a change in `infra/acme/`, copy `renew-cert.sh` and `compose.yaml` to the job folder again, with the `install` commands of [Set up the host](#set-up-the-host). Do not overwrite `acme.env`. Then run the job once and read the log.

### Logs and errors

The log is `renew-cert.log` in the job folder. Only root can read it. It has no token and no key. The job moves it to `renew-cert.log.1` when it is larger than 1 MiB. The job reports these errors:

| Error | What to do |
|---|---|
| `... is missing, is a link, has another owner or an ACL, or others can write it` | Check the file or folder that the line names. It must exist, must not be a link and must have root as its owner. Only the owner may write it. It must have no ACL. |
| `... is a link or not a regular file` (from `--check`) | The job writes only regular files to the certificate folder. Ask the human before you delete or replace the file that the line names. |
| `the certificate folder is missing` or `the account folder is missing` | Check that the file system is mounted. Check the path in `acme.env`. |
| `the token file is missing or empty` | Write the token file. |
| `the ACME client failed` | Read the client lines above the error. Fix the cause before the certificate has 14 days left. The outside monitor alerts at that point. |
| `no certificate in the client storage` or `no key in the client storage` | The client never got a certificate. Fix the client error first. |
| `the stored certificate and key do not match, or the certificate has expired` | Run the client again. If the error stays, delete four files in the folder `certificates` of the account folder: `<CA>.crt`, `<CA>.issuer.crt`, `<CA>.key` and `<CA>.json`. `<CA>` is the value of `OT_ACME_CA`, for example `letsencrypt.crt`. Then run the job. |
| `the proxy config test failed` | Fix the proxy config. The running proxy keeps the old certificate. |
| `the proxy reload failed` | Check the proxy container name and the reload command. |
| `another run ... holds the lock` | Wait for the other run. With `flock`, the lock ends with the run, so do not delete `lock.flock`. Without `flock`, if no run is active, delete the folder `lock` in the job folder. |
| `the lock ... has no PID` | If no run is active, delete the folder `lock` in the job folder. The job also removes a lock folder that is more than 6 hours old. |

## Audio mirror

The deployment host holds a second copy of every audio clip ([ADR-0017](adr/0017-render-audio-on-a-local-machine.md) section 6). The main store is the audio releases of this repository on GitHub. A job copies each file of each live `stores/` file on `main` into one folder. A person runs it by hand after each merged import or restore PR. It has no timer, no port and no credential. How to run it: [operations.md](operations.md#audio-mirror).

| Item | Value |
|---|---|
| Files in the repository | `infra/audio-mirror/compose.yaml` (a Compose project of its own, not the app stack) and `mirror.mjs` (the job) |
| User in the container | UID and GID 10003. It can write the mirror folder only. |
| Source | The public repository on GitHub, with no sign-in. The job reads the commit of `main` once, and takes every file list from that commit. |
| Mirror folder | One flat folder. Each file is named `<sha256>.flac` or `<sha256>.webm`. |
| Who can read it | Every user of the host: the folder has mode `0755` and each file `0644`. The files are public. The API of the review portal mounts the folder read-only. |
| Who can write it | UID 10003 and root. No other service mounts it writable. |

The host needs Docker with Compose. It does not need Node. After the setup, it needs no copy of the repository until you [update the job](operations.md#update-the-mirror-job).

### Set up the audio mirror

Do these steps as root, from a copy of the repository at the version that you deploy.

1. Run `getent passwd 10003` and `getent group 10003`. Both must print nothing. If the host has no `getent`, run `grep -w 10003 /etc/passwd /etc/group`. If a user or a group already has the number 10003, stop and ask the human.
2. Choose two absolute paths: the job folder and the mirror folder. Do not use a folder in the repository. Do not use a folder that other people can write. Only root may write the job folder.
3. Make the folders and copy the job. Replace the two paths:

   ```sh
   JOB=/replace/with/absolute/path/to/audio-mirror-job
   MIRROR=/replace/with/absolute/path/to/audio-mirror

   install -d -o root -g root -m 0700 "$JOB"
   install -d -o 10003 -g 10003 -m 0755 "$MIRROR"
   install -o root -g root -m 0600 infra/audio-mirror/compose.yaml "$JOB/compose.yaml"
   install -o root -g root -m 0644 infra/audio-mirror/mirror.mjs "$JOB/mirror.mjs"
   (umask 077; printf 'OT_AUDIO_MIRROR_DIR="%s"\n' "$MIRROR" > "$JOB/.env")
   ```

   The container reads `mirror.mjs` as UID 10003, so that file needs mode `0644`.

4. [Run the mirror](operations.md#run-the-mirror) once. The first run downloads the Node image.
5. For audio review in the portal, set [`OT_AUDIO_MIRROR_DIR`](configuration.md#compose-stack) to the mirror folder in the `stack.env` of the app stack ([step 11](#start-the-stack)) too. If you use Portainer, set it in the stack environment. Then start the stack again. The API mounts the folder read-only.

### Off-host copy of the mirror

A lost disk or a lost host must not lose the second copy ([ADR-0005](adr/0005-hosting-deployment-and-tls.md) section 5). Copy the mirror folder to a second disk or a cloud bucket, for example with the tool that copies the database backups off the host. The files are public, so encryption is not necessary. The rules differ from the [database backup copy](#4-set-up-the-off-site-copy):

- The copy must only add files with new names. It must never overwrite a file that it has: a damaged file on the host must not replace the good copy.
- It must never delete a file because the mirror folder does not have it. An empty folder after a disk loss would then empty the copy.
- Do not reuse the database copy job: that job deletes files. Make a separate copy job with deletion and overwrite off.
- Delete a file from the copy by hand only for a [takedown](operations.md#taken-down-files).
- Do not copy the files whose names start with `.partial-`.
- Copy after each mirror run, or once each day.

Do the [restore test of one file](operations.md#restore-test-of-one-file) after the first mirror run that copies a real import.
