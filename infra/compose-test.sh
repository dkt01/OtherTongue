#!/bin/sh
# Exercise the stack with disposable images, networks, secrets and volumes. Block DNS traffic.
# Needs a Caddy image: ot-compose-caddy-test:local, or the one that CADDY_TEST_IMAGE names
# (docs/building.md, Check and test). The other images get a tag for this run only.
set -eu
project="ot-compose-test-$$"
tmp=$(mktemp -d)
front="$project-front" stranger="$project-stranger" echo_api="$project-echo"
export OT_CADDY_IMAGE="${CADDY_TEST_IMAGE:-ot-compose-caddy-test:local}"
export OT_UPDATER_IMAGE="ot-compose-updater-test:$project" OT_API_IMAGE="ot-compose-api-test:$project"
export OT_CADDY_DIGEST=0000000000000000000000000000000000000000000000000000000000000000
export OT_UPDATER_DIGEST=0000000000000000000000000000000000000000000000000000000000000000
export OT_API_DIGEST=0000000000000000000000000000000000000000000000000000000000000000
export OT_DNS_UPDATER_SECRET_PATH="$tmp/token" OT_HOP_NETWORK="$project-hop"
export OT_DATABASE_URL_SECRET_PATH="$tmp/database-url"
export OT_POSTGRES_PASSWORD_SECRET_PATH="$tmp/postgres-password"
export OT_POSTGRES_APP_PASSWORD_SECRET_PATH="$tmp/postgres-app-password"
# Not the default subnet, so that a running stack does not collide with the test.
export OT_EDGE_SUBNET_PREFIX="10.213.$(($$ % 256))"
export OT_PUBLIC_ORIGIN=https://app.example.test
# Mail starts off. A value from the shell of the developer must not reach the test.
unset OT_SMTP_HOST OT_SMTP_PORT OT_SMTP_TLS OT_SMTP_ALLOW_PLAINTEXT OT_SMTP_USER \
  OT_SMTP_PASSWORD_SECRET_PATH OT_MAIL_FROM OT_MAIL_REPLY_TO \
  OT_GITHUB_APP_ID OT_GITHUB_APP_INSTALLATION_ID OT_GITHUB_APP_KEY_SECRET_PATH
# The minimum app build also starts unset.
unset OT_MIN_APP_BUILD OT_CONTACT_EMAIL OT_AUDIO_MIRROR_DIR
# The real value is the address of the front proxy stand-in, which does not exist yet.
export OT_FRONT_PROXY_RANGE=192.0.2.1/32
app_password=test-only-app
printf 'test-token\n' > "$OT_DNS_UPDATER_SECRET_PATH"
printf 'test-only-superuser\n' > "$OT_POSTGRES_PASSWORD_SECRET_PATH"
printf '%s\n' "$app_password" > "$OT_POSTGRES_APP_PASSWORD_SECRET_PATH"
printf 'postgres://othertongue:%s@postgres:5432/othertongue\n' "$app_password" > "$OT_DATABASE_URL_SECRET_PATH"
# The containers run as other users. These are throwaway values.
chmod 644 "$OT_DNS_UPDATER_SECRET_PATH" "$OT_POSTGRES_PASSWORD_SECRET_PATH" \
  "$OT_POSTGRES_APP_PASSWORD_SECRET_PATH" "$OT_DATABASE_URL_SECRET_PATH"
: > "$tmp/empty.env"
printf 'services:\n  caddy:\n    image: %s\n  updater:\n    image: %s\n  api:\n    image: %s\nnetworks:\n  updater:\n    internal: true\n' \
  "$OT_CADDY_IMAGE" "$OT_UPDATER_IMAGE" "$OT_API_IMAGE" > "$tmp/override.yaml"
# The stack as it deploys. The empty env file keeps a local infra/.env out of the test.
compose() {
  docker compose --env-file "$tmp/empty.env" -p "$project" -f infra/compose.yaml "$@"
}
# The stack with the local test images.
stack() {
  compose -f "$tmp/override.yaml" "$@"
}
fail() {
  echo "compose-test: $*" >&2
  exit 1
}
cleanup() {
  status=$?
  if [ "$status" -ne 0 ]; then
    stack logs --tail 50 >&2 || true
    if docker inspect "$echo_api" >/dev/null 2>&1; then
      echo 'compose-test: logs of the echo server' >&2
      docker logs --tail 50 "$echo_api" >&2 || true
    fi
  fi
  docker rm -f "$front" "$stranger" "$echo_api" >/dev/null 2>&1 || true
  stack down -v --remove-orphans >/dev/null 2>&1 || true
  docker network rm "$OT_HOP_NETWORK" >/dev/null 2>&1 || true
  docker image rm "$OT_UPDATER_IMAGE" "$OT_API_IMAGE" >/dev/null 2>&1 || true
  rm -rf "$tmp"
  exit "$status"
}
trap cleanup EXIT
trap 'exit 1' HUP INT TERM

# --- Configuration ---
compose config --quiet
images=$(compose config --images)
for image in "$OT_CADDY_IMAGE@sha256:$OT_CADDY_DIGEST" "$OT_UPDATER_IMAGE@sha256:$OT_UPDATER_DIGEST" \
  "$OT_API_IMAGE@sha256:$OT_API_DIGEST"; do
  printf '%s\n' "$images" | grep -Fx "$image" >/dev/null || fail "missing image $image"
done
printf '%s\n' "$images" | grep -E '^postgres:[0-9]+-alpine@sha256:[0-9a-f]{64}$' >/dev/null ||
  fail 'postgres is not pinned by major version and digest'
for name in OT_CADDY_DIGEST OT_UPDATER_DIGEST OT_API_IMAGE OT_API_DIGEST OT_DATABASE_URL_SECRET_PATH \
  OT_POSTGRES_PASSWORD_SECRET_PATH OT_POSTGRES_APP_PASSWORD_SECRET_PATH OT_FRONT_PROXY_RANGE \
  OT_PUBLIC_ORIGIN; do
  if (unset "$name"; compose config --quiet >/dev/null 2>&1); then
    fail "Compose accepted a missing $name"
  fi
done
# A deploy gives the minimum app build in an env file, not in the shell.
printf 'OT_MIN_APP_BUILD=100\n' > "$tmp/min-app-build.env"
(unset OT_MIN_APP_BUILD
  docker compose --env-file "$tmp/min-app-build.env" -p "$project" -f infra/compose.yaml config) |
  grep -F 'OT_MIN_APP_BUILD: "100"' >/dev/null ||
  fail 'a minimum app build in an env file does not reach the API environment'
(unset OT_EDGE_SUBNET_PREFIX; compose config) | grep -F 'OT_TRUSTED_PROXY: 172.30.80.2' >/dev/null ||
  fail 'the default address of Caddy is not 172.30.80.2'

# --- Start ---
# --load puts the image in the Docker image store, for Compose. CI selects the builder with
# BUILDX_BUILDER, and only then is it necessary: a Docker Engine with no Buildx has no --load.
docker build ${BUILDX_BUILDER:+--load} -t "$OT_UPDATER_IMAGE" infra/dns
# API_BUILD_CACHE: a local build cache folder that CI restores. APP_OPT_LEVEL: CI sets it; without
# it, the Dockerfile default applies.
docker build ${BUILDX_BUILDER:+--load} -f apps/api/Dockerfile --build-arg APP_OPT_LEVEL \
  ${API_BUILD_CACHE:+--cache-from "type=local,src=$API_BUILD_CACHE"} -t "$OT_API_IMAGE" .
docker network create --internal "$OT_HOP_NETWORK" >/dev/null
# Two containers on the hop network: a stand-in for the front proxy, and one that Caddy must not trust.
for name in "$front" "$stranger"; do
  docker run -d --name "$name" --network "$OT_HOP_NETWORK" --entrypoint sleep "$OT_CADDY_IMAGE" 900 >/dev/null
done
address() { # container, network
  docker inspect -f "{{(index .NetworkSettings.Networks \"$2\").IPAddress}}" "$1"
}
front_address=$(address "$front" "$OT_HOP_NETWORK")
stranger_address=$(address "$stranger" "$OT_HOP_NETWORK")
export OT_FRONT_PROXY_RANGE="$front_address/32"
stack up -d
caddy=$(stack ps -q caddy)
updater=$(stack ps -q updater)
api=$(stack ps -q api)
postgres=$(stack ps -q postgres)

# --- Ports and networks ---
for id in "$caddy" "$updater" "$api" "$postgres"; do
  test -n "$id" || fail 'a service has no container'
  bindings=$(docker inspect -f '{{len .HostConfig.PortBindings}}' "$id")
  [ "$bindings" = 0 ] && [ -z "$(docker port "$id")" ] || fail 'a service publishes a host port'
done
networks() { # container: the names of its networks, sorted, on one line
  docker inspect -f '{{range $name, $_ := .NetworkSettings.Networks}}{{println $name}}{{end}}' "$1" |
    sed '/^$/d' | sort | tr '\n' ' '
}
[ "$(networks "$postgres")" = "${project}_backend " ] || fail 'postgres is not on backend only'
[ "$(networks "$api")" = "${project}_backend ${project}_edge ${project}_mail " ] ||
  fail 'api is not on backend, edge and mail only'
[ "$(networks "$caddy")" = "$(printf '%s\n' "$OT_HOP_NETWORK" "${project}_edge" | sort | tr '\n' ' ')" ] ||
  fail 'caddy is not on hop and edge only'
for network in backend edge; do
  [ "$(docker network inspect -f '{{.Internal}}' "${project}_$network")" = true ] ||
    fail "$network is not internal"
done
[ "$(docker network inspect -f '{{.Internal}}' "${project}_mail")" = false ] ||
  fail 'mail is internal, so the API cannot reach an SMTP relay'
caddy_address="$OT_EDGE_SUBNET_PREFIX.2"
[ "$(address "$caddy" "${project}_edge")" = "$caddy_address" ] || fail 'caddy does not have its fixed address'
has_env() { # container, NAME=value
  docker inspect -f '{{range .Config.Env}}{{println .}}{{end}}' "$1" | grep -Fx "$2" >/dev/null
}
has_env "$api" "OT_TRUSTED_PROXY=$caddy_address" || fail 'the API does not trust the Caddy address'
has_env "$api" "OT_PUBLIC_ORIGIN=$OT_PUBLIC_ORIGIN" || fail 'the API does not get the public origin'
# Empty on purpose: without a password path the API gets no password file.
has_env "$api" OT_SMTP_PASSWORD_FILE= || fail 'the API gets a password file without a password path'
has_env "$api" OT_GITHUB_APP_KEY_FILE= || fail 'the API gets an App key file without a key path'
# Not even an empty value: the API does not start with one. For a variable that is not set, the
# container gets no variable. The check looks for NAME=, because docker inspect can list the bare name.
if docker inspect -f '{{range .Config.Env}}{{println .}}{{end}}' "$api" | grep '^OT_MIN_APP_BUILD=' >/dev/null; then
  fail 'the API gets a minimum app build although none is set'
fi

docker exec "$updater" sh -c 'test -r "$OT_DNS_UPDATER_TOKEN_FILE"'

# --- Static files ---
attempt=0
until docker exec "$caddy" wget -qO- http://127.0.0.1:8081/ > "$tmp/index.html"; do
  attempt=$((attempt + 1))
  [ "$attempt" -lt 30 ] || fail 'Caddy does not answer'
  sleep 1
done
cmp apps/web/dist/index.html "$tmp/index.html"
docker exec "$front" wget -qO- http://othertongue-app-caddy:8081/ > "$tmp/alias.html"
cmp apps/web/dist/index.html "$tmp/alias.html"

# --- API through Caddy ---
wait_for_api() {
  attempt=0
  until docker exec "$front" wget -qO- http://othertongue-app-caddy:8081/api/health 2>/dev/null |
    grep -F '"status":"ok"' >/dev/null; do
    attempt=$((attempt + 1))
    [ "$attempt" -lt 60 ] || fail '/api/health does not answer through Caddy'
    sleep 1
  done
}
wait_for_api
mail_off='OT_SMTP_HOST is not set: mail is off'
docker logs "$api" 2>&1 | grep -F "$mail_off" >/dev/null || fail 'without settings, mail is not off'
docker logs "$api" 2>&1 | grep -F 'problem reports are off' >/dev/null || fail 'without settings, problem reports are not off'

# --- Response headers: each one comes from one layer, once (docs/specs/auth.md section 5.11) ---
# Caddy drops a proxied request when the client closes its side, and BusyBox nc closes it when its
# input ends. So the input stays open until the blank line that ends the response headers arrives:
# a FIFO holds it. The timeout only stops a hang. The last group reads all of the output of nc.
exchange='d=$(mktemp -d) && mkfifo "$d/answered" || exit 1
{ cat; read -r _ <"$d/answered"; } |
  timeout 30 nc othertongue-app-caddy 8081 |
  {
    while IFS= read -r line; do
      printf "%s\n" "$line"
      [ "${#line}" -gt 1 ] || break # the blank line is one carriage return
    done
    echo >"$d/answered"
    cat >/dev/null
  }
rm -r "$d"'
response() { # method, path, extra header lines: the status line and the headers, from the front proxy
  {
    printf '%s %s HTTP/1.1\r\n' "$1" "$2"
    shift 2
    printf '%s\r\n' 'Host: app' 'Connection: close' 'Content-Length: 0' "$@" ''
  } | docker exec -i "$front" sh -c "$exchange" | tr -d '\r'
}
header_is() { # headers, name, value: the header is there once, with this value
  [ "$(printf '%s\n' "$1" | grep -i "^$2:")" = "$2: $3" ] ||
    fail "not exactly one '$2: $3' in: $1"
}
check_headers() { # status, referrer policy, method, path, extra header lines
  status=$1 referrer=$2
  shift 2
  headers=$(response "$@")
  printf '%s\n' "$headers" | head -n 1 | grep -F " $status " >/dev/null || fail "$1 $2 is not $status: $headers"
  header_is "$headers" Referrer-Policy "$referrer"
  header_is "$headers" Strict-Transport-Security 'max-age=86400'
  header_is "$headers" X-Content-Type-Options nosniff
  header_is "$headers" Cross-Origin-Opener-Policy same-origin
  for name in Content-Security-Policy Permissions-Policy; do
    [ "$(printf '%s\n' "$headers" | grep -ci "^$name:")" = 1 ] || fail "not exactly one $name in: $headers"
  done
  if [ "$status" = 200 ] && printf '%s\n' "$headers" | grep -i '^Server:' >/dev/null; then
    fail "$1 $2 has a Server header: $headers"
  fi
  case $2 in
    /api/*) header_is "$headers" Cache-Control no-store ;;
  esac
}
default_referrer=strict-origin-when-cross-origin
check_headers 200 "$default_referrer" GET /
check_headers 200 no-referrer GET /reset-password
check_headers 200 no-referrer GET /verify-email
check_headers 404 "$default_referrer" GET /assets/missing.js
check_headers 200 "$default_referrer" GET /api/health
check_headers 404 "$default_referrer" GET /api/nothing
# The Origin check: none and a foreign one are refused. The public origin passes to the session check.
logout=/api/v1/auth/logout
build='OT-App-Build: 5000'
check_headers 403 "$default_referrer" POST "$logout" "$build"
check_headers 403 "$default_referrer" POST "$logout" "$build" 'Origin: https://evil.example.test'
check_headers 401 "$default_referrer" POST "$logout" "$build" "Origin: $OT_PUBLIC_ORIGIN"

# --- Content packs: manifests are never cached, version files always (docs/deploy.md) ---
pack=/packs/te-core
# The manifest is one line, and only the pack version has the exact key "version".
version=$(sed -n 's/.*"version":\([0-9][0-9]*\).*/\1/p' apps/web/dist/packs/te-core/manifest.json)
[ -n "$version" ] || fail 'the pack manifest has no version'
immutable='public, max-age=31536000, immutable'
check_pack() { # status, Cache-Control ('' for none), path
  check_headers "$1" "$default_referrer" GET "$3"
  if [ -n "$2" ]; then
    header_is "$headers" Cache-Control "$2"
  elif printf '%s\n' "$headers" | grep -i '^Cache-Control:' >/dev/null; then
    fail "$3 has a Cache-Control header: $headers"
  fi
}
check_pack 200 no-store "$pack/manifest.json"
# The build of a pull request is not signed. `npm run test:e2e:stack` checks a signature that exists.
signature_status=404
[ ! -f apps/web/dist/packs/te-core/manifest.sig ] || signature_status=200
check_pack "$signature_status" no-store "$pack/manifest.sig"
check_pack 404 no-store /packs/xx-core/manifest.json
check_pack 404 no-store /packs/xx-core/manifest.sig
check_pack 200 "$immutable" "$pack/$version/pack.json"
check_pack 404 '' "$pack/$version/missing.opus"
check_pack 404 '' "$pack/999999/pack.json"
# A folder, and a name with no dot: neither is a file, and neither gets the app page.
check_pack 404 '' "$pack/$version/"
check_pack 404 '' "$pack/missing"

# --- Database: the API role owns its database, is not a superuser, and the API migrated it ---
sql() {
  docker exec "$postgres" psql -U postgres -d othertongue -v ON_ERROR_STOP=1 -tAc "$1"
}
[ "$(sql "SELECT rolsuper OR rolcreaterole OR rolcreatedb OR rolreplication OR rolbypassrls
  FROM pg_roles WHERE rolname = 'othertongue'")" = f ] || fail 'the application role has too many rights'
[ "$(sql "SELECT pg_get_userbyid(datdba) FROM pg_database WHERE datname = 'othertongue'")" = othertongue ] ||
  fail 'the application role does not own its database'
migrations=$(find apps/api/migrations -name '*.up.sql' | wc -l | tr -d ' ')
[ "$(sql 'SELECT count(*) FROM _sqlx_migrations WHERE success')" = "$migrations" ] ||
  fail 'the API did not apply the migrations at start'

# --- Mail on: the API accepts every setting and reads the password file ---
# The API sends no mail at start, so the relay does not need to exist.
# The same start sets the minimum app build and turns problem reports on.
printf 'test-only-smtp\n' > "$tmp/smtp-password"
# The API runs as UID 10001 and the test runner does not, so the file must be world-readable here.
chmod 644 "$tmp/smtp-password"
mail_settings='OT_SMTP_HOST=smtp.example.test OT_SMTP_PORT=2525 OT_SMTP_TLS=starttls
OT_SMTP_USER=test-user OT_MAIL_FROM=noreply@mail.example.test OT_MAIL_REPLY_TO=help@example.test'
# A key of no App, in two parts so that no secret scanner takes these lines for a key. The API
# calls GitHub only for a report, and this test sends none.
key_kind='PRIVATE KEY'
{
  printf -- '-----BEGIN RSA %s-----\n' "$key_kind"
  tr -d '\r\n' < apps/api/tests/common/throwaway_app_key.b64
  printf -- '\n-----END RSA %s-----\n' "$key_kind"
} > "$tmp/app-key.pem"
chmod 644 "$tmp/app-key.pem"
report_settings='OT_GITHUB_APP_ID=Iv23liEXAMPLE OT_GITHUB_APP_INSTALLATION_ID=12345'
(
  for setting in $mail_settings $report_settings; do
    export "${setting?}"
  done
  export OT_SMTP_PASSWORD_SECRET_PATH="$tmp/smtp-password"
  export OT_GITHUB_APP_KEY_SECRET_PATH="$tmp/app-key.pem"
  export OT_MIN_APP_BUILD=100
  stack up -d api
)
api=$(stack ps -q api)
for setting in $mail_settings OT_SMTP_PASSWORD_FILE=/run/secrets/smtp_password \
  $report_settings OT_GITHUB_APP_KEY_FILE=/run/secrets/github_app_key; do
  has_env "$api" "$setting" || fail "the API does not get $setting"
done
docker cp "$api:/run/secrets/smtp_password" "$tmp/mounted-password"
cmp "$tmp/smtp-password" "$tmp/mounted-password" || fail 'the SMTP password secret is not mounted'
docker cp "$api:/run/secrets/github_app_key" "$tmp/mounted-app-key"
cmp "$tmp/app-key.pem" "$tmp/mounted-app-key" || fail 'the App key secret is not mounted'
wait_for_api
if docker logs "$api" 2>&1 | grep -F "$mail_off" >/dev/null; then
  fail 'with all the settings, mail is off'
fi
if docker logs "$api" 2>&1 | grep -F 'problem reports are off' >/dev/null; then
  fail 'with all the settings, problem reports are off'
fi

# --- Minimum app build: a set value reaches the API and takes effect ---
has_env "$api" OT_MIN_APP_BUILD=100 || fail 'the API does not get the minimum app build'
check_headers 400 "$default_referrer" POST "$logout" 'OT-App-Build: 99' "Origin: $OT_PUBLIC_ORIGIN"
check_headers 401 "$default_referrer" POST "$logout" 'OT-App-Build: 100' "Origin: $OT_PUBLIC_ORIGIN"

# --- Client address: put a server that repeats the address headers in the place of the API ---
stack stop api >/dev/null
docker run -d --name "$echo_api" --network "${project}_edge" --network-alias api --entrypoint sh \
  "$OT_CADDY_IMAGE" -c 'printf ":8080 {\n respond \"xff={header.X-Forwarded-For} forwarded={header.Forwarded} realip={header.X-Real-IP} peer={remote_host}\"\n}\n" > /tmp/echo &&
    exec caddy run --config /tmp/echo --adapter caddyfile' >/dev/null
seen_by_api() { # the container that sends the request, with headers that a client made up
  attempt=0
  until docker exec "$1" wget -qO- --header 'X-Forwarded-For: 198.51.100.9, 203.0.113.7' \
    --header 'Forwarded: for=198.51.100.9' --header 'X-Real-IP: 198.51.100.9' \
    http://othertongue-app-caddy:8081/api/echo 2>/dev/null; do
    attempt=$((attempt + 1))
    [ "$attempt" -lt 30 ] || return 1
    sleep 1
  done
}
# The front proxy appends the client address at the right. Only that value reaches the API, and the
# other two headers do not.
got=$(seen_by_api "$front") || fail 'from the front proxy, the echo server did not answer through Caddy'
[ "$got" = "xff=203.0.113.7 forwarded= realip= peer=$caddy_address" ] ||
  fail "from the front proxy, the API got: $got"
# Caddy ignores the header from any other address.
got=$(seen_by_api "$stranger") || fail 'from another address, the echo server did not answer through Caddy'
[ "$got" = "xff=$stranger_address forwarded= realip= peer=$caddy_address" ] ||
  fail "from another address, the API got: $got"
echo 'compose-test: passed'
