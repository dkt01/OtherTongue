# Deployment

This guide is a stub. The full guide (Docker Compose, Portainer, Caddy, TLS, backups) comes with bead OtherTongue-uei.8 (the Alpha 0 stack) and bead OtherTongue-uei.59 (the API, database and backups). The DNS and network part, the email DNS part, and the Caddy part are written so far.

## DNS and network

This part says where the DNS of `othertongue.net` lives and which records it holds. It also says what each API token can change, and how the router and the home network reach the NAS. It holds no tokens and no home IP address. The tokens stay in the owner's password manager and in secret files on the NAS (see bead OtherTongue-uei.8). "pm" in this part means the project manager agent (see [factory.md](factory.md)).

Decisions: [ADR-0005](adr/0005-hosting-deployment-and-tls.md) sections 2 to 4 (D2, D4, D4a) and the questions Q1 to Q3 and Q7 at the end of that ADR. The setup was done in bead OtherTongue-uei.23.

**Design change (human, 2026-12-06).** An existing reverse proxy on the NAS already owns public ports 80 and 443. It gets the Let's Encrypt certificate for `app.othertongue.net` and sends plain HTTP to Caddy on NAS port 8081. Caddy does not terminate TLS. ADR-0005 still describes the earlier plan (Caddy on 8443 and 8080); bead OtherTongue-ii2 amends it and holds the steps that are specific to the proxy. This part follows the new design. The bead OtherTongue-ii2 also settles how the shared proxy gets the certificate: DNS-01 or HTTP-01. The existing proxy may use another method. If it uses HTTP-01, the `caddy-acme` token is not needed. Its name will change when the proxy holds it.

### Facts

| Item | Value |
|---|---|
| Registrar | Namebright. It stays the registrar. |
| DNS host | deSEC (free, non-profit). Namebright delegates the zone to the deSEC nameservers `ns1.desec.io` and `ns2.desec.org` (ADR-0005 D4a; bead OtherTongue-uei.23 records the check). |
| App host | `app.othertongue.net` serves the app and the API. The landing site is at `othertongue.net` (ADR-0005 Q3). |
| Home connection | The address changes, so an updater keeps the A record current. |
| CGNAT | No. The orchestrator checked on 2026-12-06: the home connection has a public IPv4 address and a global IPv6 address. |
| IP version | IPv4 only at first. See [IPv6](#ipv6). |
| NAS | CPU architecture x86_64. Build images for `linux/amd64` only. |
| DNSSEC | Off. See [DNSSEC](#dnssec). |

### DNS records at deSEC

The zone `othertongue.net` at deSEC holds these records. The table lists what this project needs. The zone can hold other records that were copied from Namebright. Check the table against the deSEC web panel (**Domains**, `othertongue.net`). If they differ, fix this page in the same PR.

| Type | Host | Value | Written by | Purpose |
|---|---|---|---|---|
| NS | `othertongue.net` | deSEC nameservers | deSEC | The zone itself. Set at Namebright (the registrar), not in the zone. |
| A | `app.othertongue.net` | The current public IPv4 address of the home connection | Updater (token `home-ip-updater`) | The app host. The updater keeps it current. |
| AAAA | `app.othertongue.net` | Not set at first | Updater (token `home-ip-updater`) | See [IPv6](#ipv6). |
| TXT | `_acme-challenge.app.othertongue.net` | A short-lived challenge value | The reverse proxy (token `caddy-acme`) | Let's Encrypt DNS-01 proof. The proxy creates the record and removes it after the check. It is empty most of the time. |
| TXT | `6162516._domainkey.mail.othertongue.net` | DKIM public key | Human, in the panel | Email. See [Email DNS](#email-dns). |
| CNAME | `bounce-zem.mail.othertongue.net` | `cluster89.zeptomail.com` | Human, in the panel | Email. See [Email DNS](#email-dns). |
| TXT | `_dmarc.othertongue.net` | `v=DMARC1; p=none; ...` | Human, in the panel | Email. See [Email DNS](#email-dns). |
| CAA | `othertongue.net` | Let's Encrypt only, with our ACME account | Human, in the panel | Not set yet. Bead OtherTongue-uei.16 adds it. |

The apex `othertongue.net` has no A record yet. Add it when the landing site is served there (ADR-0005 section 4). The updater token then needs a policy for the apex A record. The token of the certificate holder needs a TXT policy at `_acme-challenge` of the apex too, if the landing site gets a certificate. To add it, run the setup script again (see [Make the tokens again](#make-the-tokens-again)).

### Tokens

deSEC tokens can be limited by domain, host name and record type. We use two secret tokens. Each token can write only the records that it needs. Neither token can make or list tokens.

The policies limit writes only. Every token can read all record sets of the deSEC account. Treat the tokens as secrets for that reason too.

Every deSEC token also has a default policy (domain, host name and type all empty, write off). It allows no write. The policy counts below include it.

| Token | Policies (in the zone `othertongue.net`) | Used by | Writes that fail |
|---|---|---|---|
| `caddy-acme` | 2 policies: the default policy, and TXT at `_acme-challenge.app` with write on. | The reverse proxy, for the DNS-01 certificate check (the proxy holds the token) | An A or AAAA record. A TXT record at any other host. |
| `home-ip-updater` | 3 policies: the default policy, A at `app` with write on, and AAAA at `app` with write on. ADR-0005 section 4 says that deSEC needs both for a dynamic update. | The updater container (bead OtherTongue-uei.52) | A TXT record. A record at any other host, including the apex. |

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

`192.0.2.1` is a documentation address (RFC 5737). Do not write a test value to the real `app` A record. Users would go to the wrong address until the updater runs again. To test that `home-ip-updater` can write, start the updater and read its log (bead OtherTongue-uei.52).

After the check, look in the deSEC panel for a test record that was made by mistake. Delete it. If a write that is not allowed returned a status in the 200 range, the token is too wide. Delete the token and make it again.

#### Make the tokens again

The script `desec-setup.sh` makes the tokens, sets the policies and runs the live tests above. It holds no token. It is not in the repo yet. Bead OtherTongue-uei.52 adds it to `infra/dns/` (PR #76).

It needs `bash`, `curl` and `python3`. It also needs a new `temp-admin` token, because the first one was deleted. Before each run, make a new one in the deSEC panel (**Token management**). The token must be allowed to manage tokens. Set `max_age` to one day or less. The script asks for three secrets and does not echo them. At the end, the script offers to delete `temp-admin`. Accept.

After you make new tokens, replace the secret files on the NAS and restart the stack (bead OtherTongue-uei.8). Replace the token in the reverse proxy too. Then delete the old tokens in the panel.

### DNSSEC

DNSSEC is off. It was off at Namebright, and no DS record is at the registrar.

To turn it on later, add the DS record that deSEC shows for the zone to the Namebright domain settings. A wrong DS record takes the whole domain offline, including the email records. Ask the pm first. To turn it off again, remove the DS record at Namebright first. Wait for the TTL of the DS record (shown in the deSEC panel). Only then change anything at deSEC.

### Router and home network

The traffic path from outside is: public port 443 on the router, then the existing reverse proxy on the NAS. The proxy holds the certificate for `app.othertongue.net`. It sends plain HTTP to Caddy on NAS port 8081. Public port 80 also goes to the proxy, which redirects to HTTPS.

The router already forwards public 80 and 443 to the proxy for another app (owner, 2026-12-06). So no new router forward is needed for `app.othertongue.net`. Do not change, move or remove the existing rules for other apps. The router cannot split traffic by host name, so the proxy must stay the one owner of public 80 and 443.

Do not forward port 8081, the API port, PostgreSQL or the Caddy admin port. Caddy on port 8081 must be reachable from the proxy only. Beads OtherTongue-ii2 and OtherTongue-uei.53 own that bind. Only the proxy is open to the internet. The steps that are specific to the proxy (the site file, the certificate by DNS-01, the header for the client IP) are in bead OtherTongue-ii2.

#### Check the ports on the NAS

Do this check before you deploy the stack. It shows which ports are in use, so the Caddy port does not clash with another container.

1. On the NAS, run `ss -ltn`. As an alternative, open the container list in Portainer and read the published ports.
2. Port 8081 must not be in use. If it is, choose another free port and tell the pm. The proxy site file and the Compose file must use the same port.
3. Write the result in bead OtherTongue-uei.23. Do not write the NAS address.

#### Router steps

Do these steps on the router admin page. The names of the menus differ by router.

1. Give the NAS a fixed LAN address. Add a DHCP reservation for the NAS, or set a static address that is outside the DHCP range. Write the address in your own notes, not in this repo.
2. Check for CGNAT. Read the WAN IPv4 address in the router admin page. Open `https://ifconfig.me` on a computer at home. If the two addresses differ, stop and tell the pm (ADR-0005 "Revisit when"). Do the same if the WAN address is in `100.64.0.0/10` (it starts with `100.64` to `100.127`). The check on 2026-12-06 found no CGNAT. Do it again if the ISP changes the plan or the router.
3. Check that the existing rules for public TCP 80 and 443 point to the NAS. Change nothing.
4. After the stack runs (bead OtherTongue-uei.8), test from outside. On a phone with Wi-Fi off, open `https://app.othertongue.net`.
5. On a computer, check that public DNS gives the home address. Run `dig +short app.othertongue.net @ns1.desec.io`. On Windows, run `nslookup app.othertongue.net ns1.desec.io`. Compare the result with the WAN address in the router admin page. Do not copy either address into a bead or doc.

If the page loads from outside but not from inside the home network, use the next section.

#### LAN DNS record

A device on the home network that asks for `app.othertongue.net` gets the public address. Many routers do not send that traffic back in ("NAT loopback"). ADR-0005 Q2 decided to use a local DNS record on the router.

1. In the router admin page, find the local DNS setting. It can be called "DNS host mapping", "local DNS" or "static DNS".
2. Add a record: `app.othertongue.net` to the NAS LAN address from step 1 of the router steps. The address is that of the reverse proxy, not of Caddy.
3. On a computer on the home network, flush the DNS cache. Run `nslookup app.othertongue.net`. The answer must be the NAS LAN address.
4. Open `https://app.othertongue.net` on that computer. The certificate must be valid and the page must load.
5. On a phone on mobile data, run the same lookup, or open the page. It must still use the public address.

If the router has no local DNS, turn on NAT loopback (it can be called "hairpin NAT"). If it has neither, run a small DNS forwarder on the NAS for the home network. Or open a bead. Do not edit the hosts file on each device. It breaks when the NAS address changes.

A device that uses its own DNS resolver (for example a DNS server set on the device) does not use the local record.

### IPv6

Start with IPv4 only. The home connection has a global IPv6 address. Inbound IPv6 needs a rule in the router firewall that allows TCP 80 and 443 to the NAS. Without it, a client that prefers IPv6 gets a timeout.

- Do not publish an AAAA record for `app.othertongue.net` until that rule exists and a test from outside over IPv6 works.
- Check in the deSEC panel that no AAAA record for `app` exists now. If one exists, delete it, or set up the rule.
- The updater token already has the AAAA policy, so a token change is not needed later. The updater needs a setting to publish IPv6 (bead OtherTongue-uei.52).

### What can go wrong

| Symptom | Likely cause |
|---|---|
| The certificate check fails with an authorization error | The `caddy-acme` token in the reverse proxy is wrong, or the proxy cannot write the record. Read the proxy log, without the token. The steps are in bead OtherTongue-ii2. |
| `dig` gives an old home address | The updater did not run, or its token is wrong. Read the updater log. |
| The page loads on mobile data but not at home | No LAN DNS record, and no NAT loopback. See [LAN DNS record](#lan-dns-record). |
| The page loads at home but not from outside | A router rule is missing, the ISP blocks the port, or a client uses IPv6 and an AAAA record exists. |
| The proxy answers but the page does not load | Caddy is not running, or the proxy uses a different port from Caddy. Check the port (see [Check the ports on the NAS](#check-the-ports-on-the-nas)). |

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
- **DNS tokens:** A token that edits these records must change only these records. See [Tokens](#tokens) and the token rules in [ADR-0005](adr/0005-hosting-deployment-and-tls.md) (bead OtherTongue-uei.23).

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
