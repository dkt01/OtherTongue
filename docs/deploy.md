# Deployment

This guide is a stub. The full guide (Docker Compose, Portainer, Caddy, TLS, backups) comes with bead OtherTongue-uei.8 (the Alpha 0 stack) and bead OtherTongue-uei.59 (the API, database and backups). The DNS and network part and the email DNS part are written so far.

## DNS and network

This part says where the DNS of `othertongue.net` lives, which records it holds, what each of the two API tokens can change, and how the router and the home network reach the NAS. It holds no tokens and no home IP address. Tokens stay in the owner's password manager and in secret files on the NAS (see bead OtherTongue-uei.8).

Decisions: [ADR-0005](adr/0005-hosting-deployment-and-tls.md) sections 2 to 4 (D2, D4, D4a, Q1, Q2). The setup was done in bead OtherTongue-uei.23.

### Facts

| Item | Value |
|---|---|
| Registrar | Namebright. It stays the registrar. |
| DNS host | deSEC (free, non-profit). The Namebright nameservers are `ns1.desec.io` and `ns2.desec.org`. |
| App host | `app.othertongue.net` serves the app and the API. The landing site is at `othertongue.net` (ADR-0005 Q3). |
| Home connection | Xfinity. The address changes, so an updater keeps the A record current. |
| CGNAT | No. The orchestrator checked on 2026-12-06: the home connection has a public IPv4 address and a global IPv6 address. |
| IP version | IPv4 only at first. See [IPv6](#ipv6). |
| NAS | x86_64 (Debian 11, Docker 28). Portainer 2.17 runs on the NAS and is reachable on the home network. Build images for `linux/amd64` only. |
| DNSSEC | Off. See [DNSSEC](#dnssec). |

### DNS records at deSEC

The zone `othertongue.net` at deSEC holds these records. The table lists what this project needs. The zone can hold other records that were copied from Namebright (for example mail records). Check the table against the deSEC web panel (**Domains**, `othertongue.net`) and fix this page in the same PR if they differ.

| Type | Host | Value | Written by | Purpose |
|---|---|---|---|---|
| NS | `othertongue.net` | deSEC nameservers | deSEC | The zone itself. Set at Namebright (the registrar), not in the zone. |
| A | `app.othertongue.net` | The current public IPv4 address of the home connection | Updater (token `home-ip-updater`) | The app host. The updater keeps it current. |
| AAAA | `app.othertongue.net` | Not set at first | Updater (token `home-ip-updater`) | See [IPv6](#ipv6). |
| TXT | `_acme-challenge.app.othertongue.net` | A short-lived challenge value | Caddy (token `caddy-acme`) | Let's Encrypt DNS-01 proof. Caddy creates the record and removes it after the check. It is empty most of the time. |
| TXT | `6162516._domainkey.mail.othertongue.net` | DKIM public key | Human, in the panel | Email. See [Email DNS](#email-dns). |
| CNAME | `bounce-zem.mail.othertongue.net` | `cluster89.zeptomail.com` | Human, in the panel | Email. See [Email DNS](#email-dns). |
| TXT | `_dmarc.othertongue.net` | `v=DMARC1; p=none; ...` | Human, in the panel | Email. See [Email DNS](#email-dns). |
| CAA | `othertongue.net` | Let's Encrypt only, with our ACME account | Human, in the panel | Not set yet. Bead OtherTongue-uei.16 adds it. |

The apex `othertongue.net` has no A record yet. Add it when the landing site is served there (ADR-0005 section 4). The updater token then needs the apex record in its policy. Re-run the setup script (see [Make the tokens again](#make-the-tokens-again)) to add that policy.

### Tokens

deSEC tokens can be limited by domain, host name and record type. We use two secret tokens. Each token can change only what it needs. Neither can read or change other records, and neither can make new tokens.

| Token | Policies (all in the zone `othertongue.net`) | Used by | Can not do |
|---|---|---|---|
| `caddy-acme` | One policy: TXT at `_acme-challenge.app`. | Caddy, for the DNS-01 certificate check | Change an A or AAAA record. Change any TXT record at another host. |
| `home-ip-updater` | Two policies: A at `app`, and AAAA at `app`. deSEC needs both for a dynamic update. | The updater container (bead OtherTongue-uei.52) | Change a TXT record. Change a record at another host, including the apex. |

A third token, `temp-admin`, exists only while the setup script runs. The script offers to delete it at the end. The owner deleted it on 2026-12-05. No admin token exists now.

The tokens are in the owner's password manager. Never paste a token into a bead, a PR, a log or the chat. A token that was shown in any of these places is leaked: delete it in the deSEC panel (**Token management**) and make a new one.

#### Check that a token fails on other records

Run this check after you make or change a token, and again before gate G2. Each write that is not allowed must return HTTP 403.

Run it in bash on a machine you trust, with the token in a file that only you can read. The commands read the token from the file, so it does not appear in the shell history or in the process list. Set `TOKEN_FILE` to the file for the token that you test.

```sh
TOKEN_FILE=/path/to/token-file   # a file that holds only the token
API=https://desec.io/api/v1/domains/othertongue.net/rrsets/

try_write() {  # arguments: subname, type, record value; prints the HTTP status
  printf 'header = "Authorization: Token %s"\n' "$(cat "$TOKEN_FILE")" |
    curl -sS -K - -o /dev/null -w '%{http_code}\n' \
      -H 'Content-Type: application/json' -X POST "$API" \
      -d "[{\"subname\":\"$1\",\"type\":\"$2\",\"ttl\":3600,\"records\":[\"$3\"]}]"
}
```

| Token | Write | Expected status |
|---|---|---|
| `caddy-acme` | `try_write _acme-challenge.app TXT '"scope-test"'` | 201 (allowed). Delete the record afterward in the panel. |
| `caddy-acme` | `try_write scope-test TXT '"scope-test"'` | 403 |
| `caddy-acme` | `try_write app A 192.0.2.1` | 403 |
| `home-ip-updater` | `try_write app TXT '"scope-test"'` | 403 |
| `home-ip-updater` | `try_write scope-test A 192.0.2.1` | 403 |

`192.0.2.1` is a documentation address (RFC 5737). Do not write a test value to the real `app` A record: it would send users to the wrong address until the updater runs again. To test that `home-ip-updater` can write, start the updater and read its log (see bead OtherTongue-uei.8).

After a test, look in the deSEC panel for a test record that was created by mistake (a status of 201 where 403 was expected) and delete it. A 201 where a 403 is expected means the token is too wide. Delete the token and make it again.

#### Make the tokens again

The script `desec-setup.sh` makes the tokens, sets the policies and runs the live tests above. It holds no token. Bead OtherTongue-uei.52 copies it to `infra/dns/`.

Needs: `bash`, `curl` and `python3`, and a new `temp-admin` token. The first `temp-admin` token was deleted, so make a new one in the deSEC panel (**Token management**) before each run. Use a token that is allowed to manage tokens. The script asks for three secrets without echo. Delete `temp-admin` at the end, when the script offers.

After you make new tokens, replace the secret files on the NAS and restart the stack (bead OtherTongue-uei.8). Then delete the old tokens in the panel.

### DNSSEC

DNSSEC is off. It was off at Namebright, and no DS record is at the registrar.

To turn it on later, add the DS record that deSEC shows for the zone to the Namebright domain settings. A wrong DS record takes the whole domain offline, including the email records. Ask the pm first. If you must turn it off again, remove the DS record at Namebright first, and wait for the TTL before you change anything at deSEC.

### Router and home network

The traffic path from outside is: public port 443 on the router, then NAS port 8443 (Caddy). Public port 80 goes to NAS port 8080 (Caddy), which redirects to HTTPS. The DNS-01 certificate check needs no inbound port, so port 80 is only for the redirect.

#### Open check: what public 80 and 443 map to today

Not confirmed. The NAS runs a SWAG proxy (nginx) for another app. Notes from 2026-12-05 say that the router forwards other public ports to SWAG on the NAS ports 80 and 443, so public 80 and 443 are free. The owner has not confirmed this. If the router already forwards public 80 or 443 to SWAG, the plan below breaks that other app.

Check before step 3 of the router steps:

1. In the router admin page, open the port forwarding (or "port mapping") list. Write down each rule that has public port 80 or 443. Do not write the home address in any bead or doc.
2. If a rule maps public 80 or 443 to the NAS, find the NAS port it uses. If it goes to SWAG, stop and tell the pm. One proxy must own public 443 (the router cannot split by host name), so the plan needs a change. Options: SWAG passes `app.othertongue.net` to Caddy by SNI, or SWAG terminates TLS for the host.
3. If no rule uses public 80 or 443, continue.

Record the result in bead OtherTongue-uei.23 and change this section to say what is true.

#### Router steps

Do these steps on the router admin page. The names of the menus differ by router.

1. Give the NAS a fixed LAN address: add a DHCP reservation for the NAS, or set a static address that is outside the DHCP range. Write the address in your own notes, not in this repo.
2. Check for CGNAT. Read the WAN IPv4 address in the router admin page. Open `https://ifconfig.me` on a computer at home. If the two addresses differ, or the WAN address is in `100.64.0.0/10` (it starts with `100.64` to `100.127`), stop and tell the pm (ADR-0005 "Revisit when"). The check on 2026-12-06 found no CGNAT; repeat it if the ISP changes the plan or the router.
3. Do the open check above.
4. Add a rule: public TCP 443 to the NAS LAN address, port 8443.
5. Add a rule: public TCP 80 to the NAS LAN address, port 8080.
6. Do not forward any other port. Do not forward PostgreSQL, the API port or the Caddy admin port. Only Caddy publishes ports (ADR-0005 section 2).
7. Save the rules. If the router has a firewall that blocks inbound ports from the ISP, allow these two.
8. After the stack runs (bead OtherTongue-uei.8), test from outside. On a phone with Wi-Fi off, open `https://app.othertongue.net`. Public DNS must give the home address:

   ```sh
   dig +short app.othertongue.net @ns1.desec.io
   ```

   Compare the result with the WAN address in the router admin page. Do not copy either address into a bead or doc.

If the router blocks the connection from inside the home network only, see the next section.

#### LAN DNS record

Devices on the home network that ask for `app.othertongue.net` get the public address, and many routers do not send that traffic back in ("NAT loopback"). ADR-0005 Q2 decided this: use a local DNS record on the router.

1. In the router admin page, find the local DNS setting (it can be called "DNS host mapping", "local DNS" or "static DNS").
2. Add a record: `app.othertongue.net` to the NAS LAN address from step 1 of the router steps.
3. On a computer on the home network, flush the DNS cache. Run `nslookup app.othertongue.net`. The answer must be the NAS LAN address.
4. Open `https://app.othertongue.net` on that computer. The certificate must be valid and the page must load.
5. On a phone on mobile data, run the same lookup (or open the page). It must still use the public address.

If the router has no local DNS, turn on NAT loopback (it can be called "hairpin NAT") instead. If it has neither, run a small DNS forwarder on the NAS for the home network, or open a bead. Do not edit the hosts file on each device: it breaks when the NAS address changes.

If the router uses an external resolver for devices (for example Google DNS set on the device), the local record does not apply to that device.

### IPv6

Start with IPv4 only. The home connection has a global IPv6 address, but inbound IPv6 needs a rule in the router firewall that allows TCP 80 and 443 to the NAS. Without it, a client that prefers IPv6 gets a timeout.

- Do not publish an AAAA record for `app.othertongue.net` until that rule exists and a test from outside over IPv6 works.
- Check in the deSEC panel that no AAAA record for `app` exists now. If one exists, delete it or set up the rule.
- The updater token already has the AAAA policy, so no token change is needed later. The updater needs a setting to publish IPv6 (bead OtherTongue-uei.52).

### What can go wrong

| Symptom | Likely cause |
|---|---|
| The certificate check fails with an authorization error | The `caddy-acme` token is wrong or too narrow, or the plugin cannot write the record. Read the Caddy log, without the token. Known risk: the deSEC plugin can fail with an RRset write error (<https://talk.desec.io/t/1250>). Bead OtherTongue-uei.50 tests it with the scoped token. |
| `dig` gives an old home address | The updater did not run, or the token is wrong. Read the updater log. |
| The page loads on mobile data but not at home | No LAN DNS record, and no NAT loopback. See [LAN DNS record](#lan-dns-record). |
| The page loads at home but not from outside | A router rule is missing, the ISP blocks the port, or a client uses IPv6 and an AAAA record exists. |
| The other app on the NAS stopped | A router rule for public 80 or 443 replaced its rule. See the open check. |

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
- **DNS tokens:** A token that edits these records must change only these records. See [Tokens](#tokens) and [ADR-0005](adr/0005-hosting-deployment-and-tls.md).
