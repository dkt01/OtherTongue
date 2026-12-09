#!/bin/sh
# Exercise the stack with disposable images, networks, and token. Block DNS traffic.
set -eu
project="ot-compose-test-$$"
tmp=$(mktemp -d)
export OT_CADDY_IMAGE=ot-compose-caddy-test OT_UPDATER_IMAGE=ot-compose-updater-test
export OT_DNS_UPDATER_SECRET_PATH="$tmp/token" OT_HOP_NETWORK="$project-hop"
printf 'test-token\n' > "$OT_DNS_UPDATER_SECRET_PATH"
chmod 644 "$OT_DNS_UPDATER_SECRET_PATH"
printf 'networks:\n  updater:\n    internal: true\n' > "$tmp/override.yaml"
cleanup() {
  docker compose -p "$project" -f infra/compose.yaml -f "$tmp/override.yaml" down -v --remove-orphans >/dev/null 2>&1 || true
  docker network rm "$OT_HOP_NETWORK" >/dev/null 2>&1 || true
  rm -rf "$tmp"
}
trap cleanup EXIT HUP INT TERM
docker compose -p "$project" -f infra/compose.yaml config --quiet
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
