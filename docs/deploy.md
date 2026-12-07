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

The home IP address changes. A small container keeps the `A` record (and the `AAAA` record, if used) of `app.othertongue.net` at the current address. Decision: [ADR-0005](adr/0005-hosting-deployment-and-tls.md) section 4. Files: `infra/dns/`.

### How it works

1. Every 5 minutes, `infra/dns/update.sh` asks an address finder for the public address.
2. It reads the record at deSEC. It writes only if the address differs. It writes only the `app` host and only the types `A` and `AAAA`.
3. On an error it waits 30 seconds, then 60, 120 and so on, up to 1 hour. Then it tries again. A good run resets the wait.
4. The log has one line for each change or error. It has no token and no response body. A wrong token gives `deSEC refused the token (HTTP 401)`.

The settings are in [building.md](building.md) (DNS updater settings). The token is the `home-ip-updater` token. It is a secret file, never an environment value.

### Image

`infra/dns/Dockerfile` builds from `alpine:3.22`, pinned by digest, and adds `curl`. The process runs as user 10001. We chose a short script over a ready image (for example `ddns-updater`). The script calls the deSEC REST API with the scoped token. We did not verify that a ready image respects per-record token policies, and the ready images keep the token in a config file.

Run it like this (the Compose service comes with bead OtherTongue-uei.53):

```sh
docker build -t othertongue-dns-updater infra/dns
docker run --rm --read-only --cap-drop ALL --security-opt no-new-privileges   -e OT_DNS_TOKEN_FILE=/run/secrets/dns_updater_token   -v /path/to/secret-file:/run/secrets/dns_updater_token:ro   othertongue-dns-updater
```

To update the base image: run `docker buildx imagetools inspect alpine:3.22`, copy the new digest into the `FROM` line, rebuild and run `npm run test:infra`.

### Set up the deSEC tokens

`infra/dns/desec-setup.sh` creates the policies for the two scoped tokens (`caddy-acme` and `home-ip-updater`) and tests that each token fails on any other record. It needs `bash`, `curl` and `python3`, and a temporary admin token (`temp-admin`) that can manage tokens. It asks for the secrets with no echo and never prints or stores them. Run it once with `bash infra/dns/desec-setup.sh`. Delete the temporary token afterward. The full DNS guide is bead OtherTongue-uei.54.
