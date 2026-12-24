#!/bin/sh
# Moves the running stack to another release (docs/deploy.md, "Update with the script").
# Run it as root on the Docker host, with the two digests from the summary of the release run:
#
#   sh upgrade.sh [-y] vX.Y.Z-alpha.N <Caddy digest> <API digest>
#
# 1. Finds compose.yaml and stack.env of the running stack on the labels of its API container.
# 2. Gets the files of the release into a folder next to the folder of the running release.
# 3. Checks the new settings and pulls the images. Up to here, the running stack does not change.
# 4. Asks to continue, then runs backup.sh.
# 5. Writes the new images to stack.env (the old file stays as stack.env.before-<version>),
#    starts the stack and checks it.
#
# It does not change the DNS updater image or a job folder. It tells you when one needs a change.
#
# Optional settings, from the environment:
#   OT_UPGRADE_STACK_ENV, OT_UPGRADE_COMPOSE  the two files, if no API container exists
#   OT_UPGRADE_BACKUP  absolute path of backup.sh (default: backup-job/backup.sh next to stack.env)
#   OT_UPGRADE_TRIES   number of checks of the new stack, 5 seconds apart (default: 24)
set -eu

repo=https://github.com/dkt01/OtherTongue
usage='usage: upgrade.sh [-y] vX.Y.Z[-alpha.N] <Caddy digest> <API digest>'

say() { printf 'upgrade: %s\n' "$1"; }
fail() {
  reason=$1
  printf 'upgrade: error: %s\n' "$1" >&2
  exit 1
}

# What the report of a failed run says. It holds no value of stack.env except the image lines.
command_line="upgrade.sh $*"
step='check the arguments'
reason=''
state='the running stack and stack.env did not change'
rollback=''
version=''
old_version=''
stack_env=''
compose=''
src=''

# Printed to the screen and to a file, for the person or agent who finds the cause.
report() {
  echo '===== upgrade report: paste from here to the end into an agent session ====='
  echo "command: $command_line"
  echo "time: $(date -u +%Y-%m-%dT%H:%M:%SZ)"
  echo "failed step: $step (exit $1)"
  echo "error: ${reason:-a command failed. Its message is above this report}"
  echo "state: $state"
  echo "releases: from ${old_version:-unknown} to ${version:-unknown}"
  echo "stack.env: ${stack_env:-unknown}"
  echo "compose.yaml: ${compose:-unknown}"
  echo "new source folder: ${src:-unknown}"
  echo "host: $(uname -m), $(docker compose version 2>&1)"
  echo "disk: $(df -h "${stack_env%/*}/." 2>&1 | tail -n 1)"
  if [ -f "$stack_env" ]; then
    grep -E '^OT_(API|CADDY|UPDATER)_(IMAGE|DIGEST)=' "$stack_env" || true
  fi
  echo '--- containers'
  docker ps -a --filter label=com.docker.compose.project=othertongue \
    --format '{{.Names}}  {{.Status}}  {{.Image}}' 2>&1 || true
  for service in postgres api caddy updater; do
    name=$(container "$service" 2>/dev/null) || name=''
    [ -n "$name" ] || continue
    echo "--- last log lines of $service"
    docker logs --tail 40 "$name" 2>&1 || true
  done
  [ -z "$rollback" ] || echo "to go back: $rollback"
  echo '===== end of the upgrade report ====='
}
# The log of the updater holds the home address. Take addresses out of the report.
redact() {
  sed -E 's/([0-9]{1,3}\.){3}[0-9]{1,3}/<ip>/g; s/[[:alnum:]._%+-]+@[[:alnum:].-]+\.[[:alpha:]]{2,}/<email>/g'
}

next_env=''
part=''
finish() {
  code=$?
  trap - EXIT
  set +e
  [ -z "$next_env" ] || rm -f "$next_env"
  [ -z "$part" ] || rm -rf "$part"
  # No report for a wrong command line or for a "no" at the question.
  case "$code $step" in
    0* | *'check the arguments' | *'ask to continue') exit "$code" ;;
  esac
  file=${TMPDIR:-/tmp}
  [ ! -d "${stack_env%/*}" ] || file=${stack_env%/*}
  file=$file/upgrade-report.txt
  text=$(report "$code" | redact)
  printf '\n%s\n' "$text" >&2
  (umask 077; printf '%s\n' "$text" >"$file") && printf 'upgrade: report saved in %s\n' "$file" >&2
  exit "$code"
}
trap finish EXIT
trap 'reason=interrupted; exit 1' HUP INT TERM

yes=''
if [ "${1:-}" = -y ]; then
  yes=1
  shift
fi
[ "$#" -eq 3 ] || fail "$usage"
version=$1
caddy_digest=${2#sha256:}
api_digest=${3#sha256:}
printf '%s\n' "$version" | grep -Eqx 'v[0-9]+\.[0-9]+\.[0-9]+(-alpha\.[0-9]+)?' || fail "$usage"
for digest in "$caddy_digest" "$api_digest"; do
  printf '%s\n' "$digest" | grep -Eqx '[0-9a-f]{64}' || fail "not a SHA-256 digest: $digest"
done

# Compose takes a variable of the shell before the same variable of stack.env.
for name in $(env | sed -n 's/^\(OT_[A-Z0-9_]*\)=.*/\1/p;s/^\(COMPOSE_[A-Z0-9_]*\)=.*/\1/p'); do
  case "$name" in
    OT_UPGRADE_*) ;;
    *) unset "$name" ;;
  esac
done

step='find the running stack'

# --- The running stack -------------------------------------------------------------------------

container() { # arguments: service
  docker ps -a --filter label=com.docker.compose.project=othertongue \
    --filter "label=com.docker.compose.service=$1" --format '{{.Names}}' | head -n 1
}
label() { # arguments: container, label
  docker inspect "$1" --format "{{index .Config.Labels \"$2\"}}"
}

stack_env=${OT_UPGRADE_STACK_ENV:-}
compose=${OT_UPGRADE_COMPOSE:-}
if [ -z "$stack_env" ] || [ -z "$compose" ]; then
  api=$(container api)
  [ -n "$api" ] || fail 'no API container. Set OT_UPGRADE_STACK_ENV and OT_UPGRADE_COMPOSE'
  [ -n "$stack_env" ] || stack_env=$(label "$api" com.docker.compose.project.environment_file)
  [ -n "$compose" ] || compose=$(label "$api" com.docker.compose.project.config_files)
fi
[ -f "$stack_env" ] || fail "no stack.env at '$stack_env'. Set OT_UPGRADE_STACK_ENV"
[ -f "$compose" ] || fail "no compose.yaml at '$compose'. Set OT_UPGRADE_COMPOSE"
case "$compose" in
  /*/infra/compose.yaml) ;;
  *) fail "the compose file is not in a release source folder: $compose" ;;
esac
old_src=${compose%/infra/compose.yaml}
src_parent=${old_src%/*}
src=$src_parent/$version

value() { # arguments: variable of stack.env
  [ "$(grep -c "^$1=" "$stack_env")" -eq 1 ] || fail "$stack_env needs exactly one line $1="
  sed -n "s/^$1=//p" "$stack_env"
}
old_caddy_image=$(value OT_CADDY_IMAGE)
old_api_image=$(value OT_API_IMAGE)
old_caddy_digest=$(value OT_CADDY_DIGEST)
old_api_digest=$(value OT_API_DIGEST)
origin=$(value OT_PUBLIC_ORIGIN)
old_version=${old_api_image##*:}
rollback="sh $0 $old_version $old_caddy_digest $old_api_digest"
say "running release: $old_version. New release: $version"

# --- The files of the new release --------------------------------------------------------------

step='get the files of the release'
if [ ! -f "$src/infra/compose.yaml" ]; then
  [ ! -e "$src" ] || fail "$src exists and is not complete. Move it away"
  part=$(mktemp -d "$src_parent/.download.XXXXXX")
  curl -fsSL -o "$part/release.tar.gz" "$repo/archive/refs/tags/$version.tar.gz" ||
    fail "cannot get the files of $version. Is the release published?"
  mkdir "$part/src"
  tar xzf "$part/release.tar.gz" -C "$part/src" --strip-components=1
  [ -f "$part/src/infra/compose.yaml" ] || fail 'the download has no infra/compose.yaml'
  mv "$part/src" "$src"
  rm -rf "$part"
  part=''
fi

if [ -f "$src/infra/upgrade/upgrade.sh" ] && ! cmp -s "$0" "$src/infra/upgrade/upgrade.sh"; then
  say "this release has another version of this script: $src/infra/upgrade/upgrade.sh"
fi

step='check the settings'
# A variable that the new release adds and requires has no line in stack.env yet.
missing=''
for name in $(sed -n 's/^\(OT_[A-Z0-9_]*\)=.*/\1/p' "$src/infra/.env.example"); do
  grep -q "^$name=" "$stack_env" || missing="$missing $name"
done
[ -z "$missing" ] ||
  fail "add these variables to $stack_env (see $src/infra/.env.example), then run again:$missing"

next_env=$stack_env.next
cp -p "$stack_env" "$next_env"
sed -e "s|^OT_CADDY_IMAGE=.*|OT_CADDY_IMAGE=${old_caddy_image%:*}:$version|" \
  -e "s|^OT_CADDY_DIGEST=.*|OT_CADDY_DIGEST=$caddy_digest|" \
  -e "s|^OT_API_IMAGE=.*|OT_API_IMAGE=${old_api_image%:*}:$version|" \
  -e "s|^OT_API_DIGEST=.*|OT_API_DIGEST=$api_digest|" \
  "$stack_env" >"$next_env"

otc() { # arguments: env file, then the Compose command
  env_file=$1
  shift
  docker compose --env-file "$env_file" -p othertongue -f "$src/infra/compose.yaml" "$@"
}
step='check the Compose file'
otc "$next_env" config --quiet || fail "the new compose.yaml does not accept $stack_env"
step='pull the images'
otc "$next_env" pull || fail 'cannot pull the images. Check the digests'

# --- What changes ------------------------------------------------------------------------------

changed() { # arguments: path in the source folder. True if it differs between the two releases.
  [ -e "$old_src/$1" ] || [ -e "$src/$1" ] || return 1
  ! diff -r "$old_src/$1" "$src/$1" >/dev/null 2>&1
}
if changed apps/api/migrations; then
  say 'this release changes the database migrations. A rollback needs docs/building.md,'
  say '"Roll back to an older API", first'
fi
if changed docs/operations.md; then
  say "read the upgrade notes before you continue: $src/docs/operations.md"
fi
step='ask to continue'
if [ -z "$yes" ]; then
  printf 'upgrade: continue? [y/N] '
  read -r answer || answer=''
  case "$answer" in
    y | Y | yes) ;;
    *) fail 'stopped. The running stack did not change' ;;
  esac
fi

# --- Backup, then the change -------------------------------------------------------------------

step='back up the database'
backup=${OT_UPGRADE_BACKUP:-${stack_env%/*}/backup-job/backup.sh}
case "$backup" in
  /*) ;;
  *) fail 'the path of backup.sh must be absolute' ;;
esac
[ -f "$backup" ] || fail "no backup job at $backup. Set OT_UPGRADE_BACKUP"
/bin/sh "$backup" || fail 'the backup failed. The running stack did not change'

step='change stack.env'
# A second run of one version must not replace the file of the release before it.
[ "$old_version" = "$version" ] || cp -p "$stack_env" "$stack_env.before-$version"
mv "$next_env" "$stack_env"
next_env=''
state="stack.env has the images of $version. The running containers can be old, new or both"

step='start the stack'
otc "$stack_env" up -d || fail 'the stack did not start'

# --- Checks ------------------------------------------------------------------------------------

# Prints the first thing that is wrong, or nothing.
problem() {
  for service in postgres api caddy updater; do
    name=$(container "$service")
    [ -n "$name" ] || { echo "no $service container"; return; }
    status=$(docker inspect "$name" --format '{{.State.Status}}')
    [ "$status" = running ] || {
      echo "$service is $status ($(docker inspect "$name" --format 'exit {{.State.ExitCode}}, {{.RestartCount}} restarts'))"
      return
    }
  done
  for pair in "api $api_digest" "caddy $caddy_digest"; do
    image=$(docker inspect "$(container "${pair% *}")" --format '{{.Config.Image}}')
    case "$image" in
      *"${pair#* }") ;;
      *) echo "${pair% *} does not run the new image"; return ;;
    esac
  done
  answer=$(curl -sS -m 10 -w ' (HTTP %{http_code})' "$origin/api/health" 2>&1) || true
  case "$answer" in
    *'"status":"ok"'*) ;;
    *) echo "$origin/api/health does not answer ok: $answer"; return ;;
  esac
  answer=$(curl -fsS -m 10 -o /dev/null "$origin/packs/te-core/manifest.sig" 2>&1) ||
    echo "$origin/packs/te-core/manifest.sig does not answer 200 (are the packs signed?): $answer"
}
step='check the new stack'
tries=${OT_UPGRADE_TRIES:-24}
while wrong=$(problem) && [ -n "$wrong" ]; do
  tries=$((tries - 1))
  [ "$tries" -gt 0 ] || fail "$wrong"
  sleep 5
done

step='report the result'
# A setting that is off gives no error at the start.
docker logs --since 5m "$(container api)" 2>&1 | grep -E 'mail is off|problem reports are off' || true

say "$version runs. To go back: $rollback"
if changed infra/dns; then
  say 'infra/dns changed: publish a new updater image (docs/deploy.md, "Publish the DNS updater image")'
fi
for job in acme backup audio-mirror; do
  if changed "infra/$job"; then
    say "infra/$job changed: update that job folder (docs/deploy.md, \"Update to a newer release\")"
  fi
done
say 'now test on a phone: the installed app updates, keeps its progress and opens offline'
