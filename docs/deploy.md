# Deployment

This guide is a stub. The full guide (Docker Compose, Portainer, Caddy, TLS, backups) comes with bead OtherTongue-uei.8. The email DNS part and the DNS updater are written so far.

## Email DNS

This part lists the DNS records that let the API send mail, and how to check, tighten and change them. It holds no secrets. SMTP credentials stay in the owner's password manager and in the environment variables of the API (see `configuration.md` when it exists, bead OtherTongue-uei.7).

Decisions: [ADR-0004](adr/0004-authentication-and-sessions.md) (email provider).

### 1. Setup

| Item | Value |
|---|---|
| Provider | Zoho ZeptoMail (human decision, 2026-12-05) |
| Data center | US. The owner accepted it on 2026-12-06 (the first plan was EU or India). Bead OtherTongue-4be checks the privacy policy and the data processing agreement. |
| Mail agent (the ZeptoMail name for the sending entity) | `mail` |
| Sending domain | `mail.othertongue.net` |
| SMTP host and ports | `cpaas.zoho.com`, port 587 or 465. The credentials come from the mail agent. |
| Account review | Sending works (the owner sent test mail on 2026-12-06). No ZeptoMail review is pending. |
| Sender restriction | On. Only the listed sender addresses can send as `mail.othertongue.net`. |
| From address | Copy it from the sender list on the ZeptoMail Domains page. |
| Reply-To | `othertongue.help@gmail.com` until launch. The API reads it from an environment variable (bead OtherTongue-uei.22). Before launch, move it to a `help@` alias on the domain. |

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
- **DNS tokens:** A token that edits these records must change only these records. See the token rules in [ADR-0005](adr/0005-hosting-deployment-and-tls.md) (bead OtherTongue-uei.23).

## DNS updater

The home IP address changes. A small container keeps the `A` record (and the `AAAA` record, if used) of `app.othertongue.net` at the current address. Decision: [ADR-0005](adr/0005-hosting-deployment-and-tls.md) section 4. Files: `infra/dns/`. The settings are in [building.md](building.md) (DNS updater settings).

### How it works

1. Every 5 minutes, `infra/dns/update.sh` asks deSEC's own address service for the public address (`checkipv4.dedyn.io`, and `checkipv6.dedyn.io` if IPv6 is on). No new party is trusted: deSEC already holds the zone.
2. It refuses an address that is not public. A refused IPv4 address is private (RFC 1918), loopback, link-local, CGNAT (100.64.0.0/10), documentation, reserved or badly formed (for example, an octet above 255). A refused IPv6 address is outside `2000::/3`, in a documentation, Teredo or 6to4 range, or badly formed. It logs `error: the A finder did not return a public address; no write` (or `AAAA`) and writes nothing.
3. It reads the record at deSEC. It writes only if the address differs. It writes only the `app` host and only the types `A` and `AAAA`.
4. After an error it waits 30 seconds, then 60, 120 and so on, up to 1 hour. Each record type has its own wait, so an AAAA problem never delays the A check. A good run resets the wait.
5. curl uses only https and limits the size of each reply. Plain http works in test mode only, and only for `http://127.0.0.1` with a numeric port.
6. On SIGTERM (for example `docker stop`), the script stops at once while it waits between checks. During a check, it stops when the request ends. A request takes 20 seconds at most. If Docker kills the container after its 10 second grace period, no harm is done: the script keeps no state.

The token is the `home-ip-updater` token. It is a secret file, never an environment value. The log has one line for each start, stop, check result, change and error. Each line starts with a UTC time stamp, for example `2026-12-07T04:25:50Z`. The log has no token and no response body. Examples (without the time stamp): `A record is current`, `A record of app.othertongue.net set to <address>`, `error: deSEC refused the token (HTTP 401) on read of A`, `retry A in 60s (failure 2 in a row)`.

### Watch the logs

The updater has no alert of its own. A failure shows only in its log. In Portainer, open the updater container and its **Logs**, or run `docker logs <container>`. The container name comes with bead OtherTongue-uei.53. Look for lines that have `error:` or `retry` after the time stamp. Check after any change of the home connection, and about once a week at first. `deSEC refused the token` means the token is wrong, deleted or lacks a policy. Fix the token file and the script reads it at the next check.

### Things to know

- **AAAA (IPv6).** Before you turn it on, check two things. The NAS must have a stable IPv6 address, not a temporary privacy address. The router firewall must let inbound port 443 reach that address. Then set `OT_DNS_IPV6=1`. A wrong AAAA record sends IPv6 visitors nowhere.
- **Turn IPv6 off.** Setting `OT_DNS_IPV6=0` does not delete the AAAA record. Delete it by hand in the deSEC dashboard.
- **Stale answers.** The TTL is 3600 seconds. After an IP change, a resolver can serve the old address for up to 1 hour. With the 5 minute check, plan for about 65 minutes. This is a short outage, not an error.
- **TTL at deSEC.** Each domain has a smallest TTL that deSEC accepts: the read-only field `minimum_ttl` ([deSEC domain documentation](https://desec.readthedocs.io/en/latest/dns/domains.html)). We did not read its value for our domain. A TTL below it can give `error: deSEC write of A failed (HTTP 400)`. In that case, set `OT_DNS_TTL` to `minimum_ttl` or higher.

### Image

`infra/dns/Dockerfile` builds from `alpine:3.22`, pinned by the digest of the multi-architecture index. On 2026-12-07 the index listed these Linux platforms: amd64, arm/v6, arm/v7, arm64/v8, 386, ppc64le, riscv64 and s390x. Check that your NAS CPU is in the list. It adds `curl` (the `apk` package versions are not pinned). The process runs as user 10001. The root file system can be read-only.

We chose a short script over a ready image (for example `ddns-updater`). The script calls the deSEC REST API with the scoped token, and we can test it. We did not check whether a ready image supports deSEC token policies or reads the token from a file.

Run it like this (the Compose service comes with bead OtherTongue-uei.53):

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

### Set up the deSEC tokens

`infra/dns/desec-setup.sh` creates the policies for the two scoped tokens (`caddy-acme` and `home-ip-updater`). Then it runs live tests. They check that each token is refused for some other records and can write its own record.

It needs `bash`, `curl` and `python3`. It also needs a temporary admin token (`temp-admin`) that can manage tokens. It asks for the secrets with no echo. It never prints or stores them.

Run it once with `bash infra/dns/desec-setup.sh`. At the end, the script asks `Delete the temp-admin token now? [Y/n]`. Press Enter to delete the token. If you answer `n`, or if the script stops early, delete the token in the dashboard.

| Option | Effect |
|---|---|
| `--reset` | Delete the existing policies of the two tokens, then set them again. |
| `--no-test` | Set the policies only. Skip the live tests. |

- **Live tests change the live zone.** Without `--no-test`, the script creates and deletes test records in the live zone. The records are a TXT record at `_acme-challenge.app` and an A record at `app`. It skips the A test if an `app` A record already exists. Run the script before the updater runs, or pass `--no-test`.
- **Do not interrupt `--reset`.** With `--reset`, the script first deletes the policies of a token. A token with no policy can write every record in the zone. If the script stops in that window, run it again with `--reset` at once. As an alternative, delete the token in the dashboard.
- **More.** The full DNS guide is bead OtherTongue-uei.54.
