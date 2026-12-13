#!/bin/sh
# Runs the certificate job with the real ACME client against a local ACME test server (Pebble)
# and a fake deSEC API (fake-desec.mjs). The test network has no route to the internet, so no
# request can reach Let's Encrypt or deSEC. Needs Docker, openssl and a POSIX shell.
# Run from the repository root: sh infra/acme/test.sh
set -eu
project=othertongue-acme # the job uses this fixed name
proxy=ot-acme-test-proxy
ca_source=ot-acme-test-ca # never started; only holds a file to copy
image=$(sed -n 's/.*image: &image //p' infra/acme/compose.yaml)
pebble_image=ghcr.io/letsencrypt/pebble:2.10.3@sha256:0c81f05db371f436c97fb894bd6d2ab8fc9c8e2ce40f8bef8a8e15941bcd75ef
pebble_dns_image=ghcr.io/letsencrypt/pebble-challtestsrv:2.10.3@sha256:0152c8cb506e2ecba2900ed47d23932e27e3e6575a7d2c8ef93c7719ee3dea4c
node_image=node:24-alpine@sha256:0b019592717d952c939500c73f855a8441f7b6d0b9ad4b4cdcaf086c7de477c4

if [ -n "$(docker ps -aq --filter "label=com.docker.compose.project=$project")" ] ||
  docker volume inspect "${project}_account" >/dev/null 2>&1; then
  echo "Containers or a volume of the project $project exist. Do not run this on the deploy host." >&2
  exit 1
fi

tmp=$(mktemp -d)
# Docker Desktop needs Windows paths, and Git Bash must not rewrite the paths in containers.
host=$tmp
repo=$(pwd)
if command -v cygpath >/dev/null 2>&1; then
  host=$(cygpath -m "$tmp")
  repo=$(cygpath -m "$repo")
fi
d() { MSYS_NO_PATHCONV=1 docker "$@"; }
as_root() {
  d run --rm --user 0 --network none -v "$host:/t" --entrypoint /bin/sh "$image" -c "$1"
}
dc() { docker compose -p "$project" -f "$host/job/compose.yaml" "$@"; }
cleanup() {
  status=$?
  if [ "$status" -ne 0 ]; then
    cat "$tmp/job/renew-cert.log" 2>/dev/null || true
    dc logs desec pebble 2>/dev/null | tail -50 || true
  fi
  d rm -f "$proxy" "$ca_source" >/dev/null 2>&1 || true
  dc --profile job down -v --remove-orphans >/dev/null 2>&1 || true
  as_root "chown -R $(id -u):$(id -g) /t && chmod -R u+rwX /t" >/dev/null 2>&1 || true
  rm -rf "$tmp"
}
trap cleanup EXIT
trap 'exit 1' HUP INT TERM

mkdir "$tmp/job" "$tmp/account" "$tmp/cert" "$tmp/tls"
printf 'test-acme-token\n' >"$tmp/token"
export OT_ACME_CA=letsencrypt-staging OT_ACME_EMAIL=
export OT_ACME_TOKEN_SECRET_PATH="$host/token"
export OT_ACME_ACCOUNT_DIR="$host/account"
export OT_ACME_CERT_DIR="$host/cert"

# A throwaway certificate for the fake API, and the CA of the Pebble HTTPS endpoint.
MSYS_NO_PATHCONV=1 openssl req -x509 -newkey ec -pkeyopt ec_paramgen_curve:prime256v1 -nodes \
  -days 1 -subj /CN=desec.io -addext subjectAltName=DNS:desec.io \
  -keyout "$host/tls/key.pem" -out "$host/tls/cert.pem" 2>/dev/null
d create --name "$ca_source" "$pebble_image" >/dev/null
d cp "$ca_source:/test/certs/pebble.minica.pem" "$host/tls/pebble.pem"
d rm "$ca_source" >/dev/null
cat "$tmp/tls/cert.pem" "$tmp/tls/pebble.pem" >"$tmp/tls/bundle.pem"
chmod 755 "$tmp" "$tmp/tls"
chmod 644 "$tmp"/tls/*

cat >"$tmp/override.yaml" <<EOF
services:
  client:
    environment:
      LEGO_SERVER: https://pebble:14000/dir
      # Pebble picks a profile at random, and one lasts only 6 days.
      LEGO_PROFILE: default
      LEGO_DNS_RESOLVERS: challtestsrv:8053
      LEGO_DNS_PROPAGATION_WAIT: 1s
      SSL_CERT_FILE: /test-ca.pem
    volumes:
      - '$host/tls/bundle.pem:/test-ca.pem:ro'
  pebble:
    image: $pebble_image
    command: [-config, /test/config/pebble-config.json, -dnsserver, 'challtestsrv:8053']
    environment:
      PEBBLE_VA_NOSLEEP: '1'
      PEBBLE_WFE_NONCEREJECT: '0'
    networks: [acme]
  challtestsrv:
    image: $pebble_dns_image
    networks: [acme]
  desec:
    image: $node_image
    command: [node, /fake-desec.mjs]
    volumes:
      - '$repo/infra/acme/fake-desec.mjs:/fake-desec.mjs:ro'
      - '$host/tls:/tls:ro'
    networks:
      acme:
        aliases: [desec.io]
networks:
  acme:
    internal: true
EOF

# The hardening rules of ADR-0013 section 1, on the file that gets deployed.
docker compose -f infra/acme/compose.yaml --profile job config --format json >"$tmp/config.json"
d run --rm -i --network none "$node_image" node -e '
  const assert = require("node:assert/strict");
  const config = JSON.parse(require("node:fs").readFileSync(0, "utf8"));
  assert.deepEqual(Object.keys(config.services).sort(), ["client", "publish"]);
  for (const service of Object.values(config.services)) {
    assert.match(service.image, /@sha256:[0-9a-f]{64}$/);
    assert.equal(service.user, "10002:10002");
    assert.equal(service.read_only, true);
    assert.deepEqual(service.cap_drop, ["ALL"]);
    assert.deepEqual(service.security_opt, ["no-new-privileges:true"]);
    assert.equal(service.ports, undefined);
    assert.ok(!JSON.stringify(service).includes("docker.sock"));
  }
  assert.deepEqual(Object.keys(config.services.client.networks), ["acme"]);
  // Without the wait, the DNS-01 check fails at deSEC. The test run below overrides the value.
  assert.equal(config.services.client.environment.LEGO_DNS_PROPAGATION_WAIT, "3m");
  assert.equal(config.services.publish.network_mode, "none");
  assert.equal(config.services.publish.secrets, undefined);
' <"$tmp/config.json"

# The job runs the merged test file as its compose.yaml.
docker compose -f infra/acme/compose.yaml -f "$host/override.yaml" --profile job config \
  >"$tmp/merged.yaml"
cp "$tmp/merged.yaml" "$tmp/job/compose.yaml"
cp infra/acme/renew-cert.sh "$tmp/job/renew-cert.sh"
cat >"$tmp/job/acme.env" <<EOF
OT_ACME_CA=$OT_ACME_CA
OT_ACME_TOKEN_SECRET_PATH="$OT_ACME_TOKEN_SECRET_PATH"
OT_ACME_ACCOUNT_DIR="$OT_ACME_ACCOUNT_DIR"
OT_ACME_CERT_DIR="$OT_ACME_CERT_DIR"
OT_ACME_PROXY_CONTAINER=$proxy
OT_ACME_PROXY_TEST_CMD="test -r certs/privkey.pem -a -r certs/fullchain.pem"
OT_ACME_PROXY_RELOAD_CMD="mkdir tmp/reloaded"
OT_ACME_DOCKER="$(command -v docker.exe || command -v docker)"
OT_ACME_OPENSSL="$(command -v openssl)"
EOF
chmod 700 "$tmp/job"
chmod 600 "$tmp/job/acme.env" "$tmp/job/compose.yaml" "$tmp/job/renew-cert.sh"

# The owners and modes of docs/deploy.md.
as_root 'chown 10002:10002 /t/account /t/cert /t/token &&
  chmod 700 /t/account && chmod 750 /t/cert && chmod 400 /t/token'

# A stand-in for the front proxy: another user, in the certificate group, read-only mount.
d run -d --name "$proxy" --network none --user 10009:10009 --group-add 10002 -w / \
  --mount "type=bind,src=$host/cert,dst=/certs,readonly" --entrypoint /bin/sleep "$image" 600 \
  >/dev/null

dc up -d pebble challtestsrv desec
attempt=0
until dc logs desec | grep -q listening && dc logs pebble | grep -q 'ACME directory available'; do
  attempt=$((attempt + 1))
  [ "$attempt" -lt 30 ] || exit 1
  sleep 1
done

# First run: a new account and a certificate through DNS-01.
sh "$tmp/job/renew-cert.sh"

files=$(as_root 'cd /t/cert && stat -c "%a %u:%g %n" . * .[!.]* 2>/dev/null || true')
echo "$files"
[ "$files" = "750 10002:10002 .
640 10002:10002 fullchain.pem
640 10002:10002 privkey.pem" ]
d exec "$proxy" cat certs/fullchain.pem >"$tmp/served.pem"
openssl x509 -in "$tmp/served.pem" -noout -ext subjectAltName | grep -q 'DNS:app\.othertongue\.net$'
d exec "$proxy" test -d tmp/reloaded
# The proxy cannot write the folder.
if d exec "$proxy" touch certs/x 2>/dev/null; then
  echo 'the proxy could write the certificate folder' >&2
  exit 1
fi

# The client made the record and removed it, and asked for no other write.
dc logs --no-log-prefix desec >"$tmp/desec.log"
cat "$tmp/desec.log"
grep -q '^POST /api/v1/domains/othertongue.net/rrsets/ 201$' "$tmp/desec.log"
grep -q '^PATCH /api/v1/domains/othertongue.net/rrsets/_acme-challenge.app/TXT/ 204$' "$tmp/desec.log"
if grep -E ' (401|403|500)$' "$tmp/desec.log"; then
  echo 'the client sent a request that the scoped token does not allow' >&2
  exit 1
fi
if grep -E 'test-acme-token|PRIVATE KEY' "$tmp/job/renew-cert.log"; then
  echo 'the job log holds a secret' >&2
  exit 1
fi

# The command in docs/deploy.md that reads the account URI for the CAA record.
MSYS_NO_PATHCONV=1 dc run --rm --no-deps -T --entrypoint cat client /data/accounts/pebble_14000/othertongue/account.json |
  grep '"accountURL": "https://'

# Second run: nothing to renew, so no DNS write. The job still publishes and reloads.
d exec "$proxy" rmdir tmp/reloaded
sh "$tmp/job/renew-cert.sh"
d exec "$proxy" test -d tmp/reloaded
[ "$(dc logs --no-log-prefix desec | grep -c '^POST ')" = 1 ]
d exec "$proxy" cat certs/fullchain.pem | cmp - "$tmp/served.pem"

# The leaked-key steps of docs/deploy.md: revoke, then the job gets a new key.
d exec "$proxy" cat certs/privkey.pem >"$tmp/old.key"
d exec "$proxy" rmdir tmp/reloaded
dc run --rm --no-deps -T client certificates revoke --reason 1
sh "$tmp/job/renew-cert.sh"
d exec "$proxy" test -d tmp/reloaded
d exec "$proxy" cat certs/privkey.pem >"$tmp/new.key"
if cmp -s "$tmp/old.key" "$tmp/new.key"; then
  echo 'the key did not change after the revocation' >&2
  exit 1
fi

# The command that makes an account with no certificate (a new account, before CAA).
dc run --rm --no-deps -T client accounts register

# `down -v` removes the volume entry. The account key stays in the host folder.
d rm -f "$proxy" >/dev/null
dc --profile job down -v --remove-orphans >/dev/null 2>&1
as_root 'ls /t/account/accounts/*/othertongue/othertongue.key'

echo 'ACME job test passed'
