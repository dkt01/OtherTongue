# Deployment

This guide is a stub. The full guide (Docker Compose, Portainer, Caddy, TLS, backups) comes with bead OtherTongue-uei.8. Only the email DNS part and the Caddy part are written so far.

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

## Caddy behind SWAG

Decision (human, 2026-12-06): an existing SWAG (nginx) proxy owns public ports 80 and 443. SWAG ends TLS. [ADR-0005](adr/0005-hosting-deployment-and-tls.md) sections 2 and 3 say that Caddy ends TLS. Bead OtherTongue-ii2 updates the ADR.

| Item | Value |
|---|---|
| File | `infra/caddy/Caddyfile`. It has no settings. |
| Listener | Plain HTTP, port 8081 inside the container. |
| Network | Put SWAG and Caddy on one Docker network. SWAG proxies to `http://caddy:8081`. Publish no port. If SWAG cannot join the network, publish the port on the address that SWAG uses, not on all addresses. Never forward it from the router. |
| Certificate | SWAG holds a separate certificate for the app host, from Let's Encrypt by DNS-01 at deSEC. Caddy has no certificate, no DNS plugin and no token. |
| CAA | The CAA record at the apex names the ACME account of SWAG in `accounturi` (bead OtherTongue-uei.16). |
| Image | The official Caddy image, with the built PWA in `/srv`. No plugin is needed. Run it as a non-root user with a read-only root filesystem. Bead OtherTongue-uei.51 builds it. |
| Admin API | Off. |

What Caddy does:

- It serves the PWA. A path with no dot in its name gets `index.html` (the SPA fallback) with `Cache-Control: no-cache`.
- A missing file gets 404, never `index.html`.
- It caches `/assets/*` for one year (`immutable`). It sets `no-cache` on `sw.js` and the other service worker files.
- It compresses responses. It adds the security headers of ADR-0004 section 5 and HSTS with `max-age=86400`.

Set up SWAG:

1. Make a proxy host for the app host name. Proxy to `http://caddy:8081`.
2. Use DNS-01 validation with the deSEC plugin. The token can change only `_acme-challenge.app` TXT records (ADR-0005 section 4). Test that it fails on any other record.
3. Keep the token in a file in the SWAG `dns-conf` folder with mode 600. Do not put it in this repository or in the stack text. Rotate it on a schedule and after any leak.
4. Redirect HTTP to HTTPS in SWAG.
5. Add no security headers in SWAG for this host. Caddy adds them. A second header (for example a second CSP) would apply together with the first.
6. Send `X-Forwarded-Proto`. Do not remove the headers that Caddy adds.

The `/api` block in the Caddyfile is a comment until Alpha 1. It needs a decision on the chain of two proxies (bead OtherTongue-ii2). Caddy always puts its direct peer (SWAG) at the right of `X-Forwarded-For`, so the API cannot read the real client address yet. For Alpha 1, add these lines:

- In the global options: `servers { trusted_proxies static <SWAG address> }` and `trusted_proxies_strict` inside it.
- In the `/api` block: `header_up X-Forwarded-For {client_ip}`.

The CSP is the ADR minimum plus `default-src 'self'`. Check the browser console on the first real build. Audio will probably need `media-src 'self' blob:` (bead OtherTongue-uei.51).

Check the file (needs Docker). The image is the same as in CI:

```sh
docker run --rm -v "$PWD/infra/caddy:/etc/caddy:ro" caddy:2.11.9@sha256:4851e54a46b206517c574821bb5cc67f170d2156041e9fbc4c9193b45e84a75b caddy validate --config /etc/caddy/Caddyfile
docker run --rm -v "$PWD/infra/caddy:/etc/caddy:ro" caddy:2.11.9@sha256:4851e54a46b206517c574821bb5cc67f170d2156041e9fbc4c9193b45e84a75b caddy fmt --diff /etc/caddy/Caddyfile
```
