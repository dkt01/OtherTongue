#!/bin/sh
# Exercise the stack with disposable images, networks, and token. Block DNS traffic.
set -eu
project="ot-compose-test-$$"
tmp=$(mktemp -d)
export OT_CADDY_IMAGE=ot-compose-caddy-test:local OT_UPDATER_IMAGE=ot-compose-updater-test:local
export OT_CADDY_DIGEST=0000000000000000000000000000000000000000000000000000000000000000
export OT_UPDATER_DIGEST=0000000000000000000000000000000000000000000000000000000000000000
export OT_DNS_UPDATER_SECRET_PATH="$tmp/token" OT_HOP_NETWORK="$project-hop"
printf 'test-token\n' > "$OT_DNS_UPDATER_SECRET_PATH"
chmod 644 "$OT_DNS_UPDATER_SECRET_PATH"
: > "$tmp/empty.env"
printf 'services:\n  caddy:\n    image: ot-compose-caddy-test:local\n  updater:\n    image: ot-compose-updater-test:local\nnetworks:\n  updater:\n    internal: true\n' > "$tmp/override.yaml"
cleanup() {
  docker compose -p "$project" -f infra/compose.yaml -f "$tmp/override.yaml" down -v --remove-orphans >/dev/null 2>&1 || true
  docker network rm "$OT_HOP_NETWORK" >/dev/null 2>&1 || true
  rm -rf "$tmp"
}
trap cleanup EXIT HUP INT TERM
docker compose -p "$project" -f infra/compose.yaml config --quiet
images=$(docker compose -p "$project" -f infra/compose.yaml config --images)
printf '%s\n' "$images" | grep -Fx "$OT_CADDY_IMAGE@sha256:$OT_CADDY_DIGEST" >/dev/null
printf '%s\n' "$images" | grep -Fx "$OT_UPDATER_IMAGE@sha256:$OT_UPDATER_DIGEST" >/dev/null
if (unset OT_CADDY_DIGEST; docker compose --env-file "$tmp/empty.env" -p "$project" -f infra/compose.yaml config --quiet >/dev/null 2>&1); then
  echo 'Compose accepted a missing Caddy digest' >&2
  exit 1
fi
if (unset OT_UPDATER_DIGEST; docker compose --env-file "$tmp/empty.env" -p "$project" -f infra/compose.yaml config --quiet >/dev/null 2>&1); then
  echo 'Compose accepted a missing updater digest' >&2
  exit 1
fi
docker build -t "$OT_UPDATER_IMAGE" infra/dns
docker network create --internal "$OT_HOP_NETWORK" >/dev/null
docker compose -p "$project" -f infra/compose.yaml -f "$tmp/override.yaml" up -d
id=$(docker compose -p "$project" -f infra/compose.yaml ps -q caddy)
updater=$(docker compose -p "$project" -f infra/compose.yaml ps -q updater)
test -n "$id" && test -n "$updater"
test -z "$(docker port "$id")"
docker exec "$updater" sh -c 'test -r "$OT_DNS_UPDATER_TOKEN_FILE"'
attempt=0
until docker exec "$id" wget -qO- http://127.0.0.1:8081/ > "$tmp/index.html"; do
  attempt=$((attempt + 1))
  [ "$attempt" -lt 30 ] || exit 1
  sleep 1
done
cmp apps/web/dist/index.html "$tmp/index.html"
docker run --rm --network "$OT_HOP_NETWORK" --entrypoint wget "$OT_CADDY_IMAGE" -qO- http://othertongue-app-caddy:8081/ > "$tmp/alias.html"
cmp apps/web/dist/index.html "$tmp/alias.html"
