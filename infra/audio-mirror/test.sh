#!/bin/sh
# Runs the audio mirror service of compose.yaml with a fake GitHub inside the container
# (fake-github.mjs). The container has no network, so no request can reach GitHub.
# Needs Docker with Compose and a POSIX shell. Do not run it on the deploy host.
# Run from the repository root: sh infra/audio-mirror/test.sh
set -eu
project=ot-audio-mirror-test-$$
image=$(sed -n 's/^ *image: //p' infra/audio-mirror/compose.yaml)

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
  d run --rm --user 0 --network none -v "$host:/t" "$image" /bin/sh -c "$1"
}
dc() {
  MSYS_NO_PATHCONV=1 docker compose -p "$project" \
    -f "$repo/infra/audio-mirror/compose.yaml" -f "$host/override.yaml" "$@"
}
cleanup() {
  dc down --remove-orphans >/dev/null 2>&1 || true
  as_root "chown -R $(id -u):$(id -g) /t && chmod -R u+rwX /t" >/dev/null 2>&1 || true
  rm -rf "${tmp:?}"
}
trap cleanup EXIT
trap 'exit 1' HUP INT TERM

mkdir "$tmp/mirror" "$tmp/copy"
export OT_AUDIO_MIRROR_DIR="$host/mirror"
printf 'services:\n  mirror:\n    network_mode: none\n' >"$tmp/override.yaml"

# The hardening rules, on the file that gets deployed.
docker compose -f infra/audio-mirror/compose.yaml config --format json >"$tmp/config.json"
d run --rm -i --network none "$image" node -e '
  const assert = require("node:assert/strict");
  const config = JSON.parse(require("node:fs").readFileSync(0, "utf8"));
  assert.deepEqual(Object.keys(config.services), ["mirror"]);
  const service = config.services.mirror;
  assert.match(service.image, /^node:[0-9]+-alpine@sha256:[0-9a-f]{64}$/);
  assert.equal(service.user, "10003:10003");
  assert.equal(service.read_only, true);
  assert.deepEqual(service.cap_drop, ["ALL"]);
  assert.deepEqual(service.security_opt, ["no-new-privileges:true"]);
  assert.equal(service.ports, undefined);
  assert.equal(service.secrets, undefined);
  assert.equal(service.environment, undefined);
  assert.deepEqual(Object.keys(config.networks), ["default"]);
  assert.deepEqual(
    service.volumes.map((v) => [v.type, v.target, v.read_only === true]),
    [["bind", "/app/mirror.mjs", true], ["bind", "/mirror", false]],
  );
  assert.ok(!JSON.stringify(service).includes("docker.sock"));
' <"$tmp/config.json"
grep -q "^node:$(cat .nvmrc)-alpine@" <<EOF
$image
EOF

# The owner and mode of docs/deploy.md.
as_root 'chown 10003:10003 /t/mirror && chmod 755 /t/mirror'

# One file from the fake release into the folder.
dc run --rm -T -v "$repo/infra/audio-mirror/fake-github.mjs:/app/fake-github.mjs:ro" \
  --entrypoint node mirror /app/fake-github.mjs /mirror
name=$(printf 'one test clip' | sha256sum | cut -d' ' -f1).webm
files=$(as_root 'cd /t/mirror && stat -c "%a %u %n" *')
echo "$files"
[ "$files" = "644 10003 $name" ]

# --check of the whole folder, then the restore test of one file from a copy.
dc run --rm -T mirror --check /mirror
as_root "cp '/t/mirror/$name' /t/copy/ && chmod 755 /t/copy"
dc run --rm -T -v "$host/copy:/copy:ro" mirror --check /copy
as_root "echo damaged >'/t/copy/$name'"
if dc run --rm -T -v "$host/copy:/copy:ro" mirror --check /copy; then
  echo 'the check passed a damaged file' >&2
  exit 1
fi

# A missing folder stops the run, and nothing makes it. Docker Desktop makes it anyway, so
# this part needs a Linux Docker Engine (CI).
if [ "$(docker info --format '{{.OperatingSystem}}')" = 'Docker Desktop' ]; then
  echo 'skipped on Docker Desktop: the missing folder test'
else
  export OT_AUDIO_MIRROR_DIR="$host/missing"
  if dc run --rm -T mirror --check /mirror; then
    echo 'the service started without its folder' >&2
    exit 1
  fi
  [ ! -e "$tmp/missing" ]
fi

echo 'audio mirror test passed'
