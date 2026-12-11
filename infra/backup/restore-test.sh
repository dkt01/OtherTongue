#!/bin/sh
# Restores the newest dump into a scratch database, and checks that it is less than 26 hours
# old (ADR-0005 section 5). It needs the private age key, so run it on your own computer,
# never on the host that makes the backups. It does not touch the live database.
#
#   sh infra/backup/restore-test.sh <folder with dumps> <age private key file>
#
# The scratch database is a new PostgreSQL container with no network. Its data is in memory.
# The script removes it at the end. Needs Docker, a POSIX shell and the age image
# (docs/deploy.md, "Database backups"). Steps: docs/operations.md, "Run the restore test".
set -eu
umask 077
# Git Bash on Windows must not rewrite the paths inside containers.
export MSYS_NO_PATHCONV=1
max_age=$((26 * 3600))

fail() {
  printf 'restore-test: error: %s\n' "$1" >&2
  exit 1
}

[ "$#" -eq 2 ] || fail 'usage: restore-test.sh <folder with dumps> <age private key file>'
folder=$1
key=$2
here=$(cd "$(dirname "$0")" && pwd)
# shellcheck source=lib.sh
. "$here/lib.sh"
[ -d "$folder" ] || fail 'the folder with dumps is missing'
[ -f "$key" ] || fail 'the private key file is missing'

newest=$(list_dumps "$folder" | tail -n 1)
[ -n "$newest" ] || fail 'the folder has no dump'
read_dump_name "$newest"
age_seconds=$(($(date -u +%s) - epoch))
# 5 minutes for the difference between two clocks.
[ "$age_seconds" -ge -300 ] || fail "the newest dump ($newest) has a date in the future"
[ "$age_seconds" -lt "$max_age" ] ||
  fail "the newest dump ($newest) is $((age_seconds / 3600)) hours old; it must be less than 26"

docker=${OT_BACKUP_DOCKER:-docker}
image=${OT_BACKUP_AGE_IMAGE:-othertongue-backup-age:local}
# The same PostgreSQL image as the stack.
postgres_image=$(sed -n 's/^ *image: \(postgres:[^ ]*\)$/\1/p' "$here/../compose.yaml")
[ -n "$postgres_image" ] || fail 'cannot find the PostgreSQL image in infra/compose.yaml'
key_path=$(cd "$(dirname "$key")" && pwd)/$(basename "$key")
dump_folder=$(cd "$folder" && pwd)
if command -v cygpath >/dev/null 2>&1; then
  key_path=$(cygpath -m "$key_path")
fi

# The tests set SCRATCH_PREFIX, so that their containers have their own names.
scratch=${SCRATCH_PREFIX:-ot-backup}-restore-$$
work=$(mktemp -d) || fail 'cannot make a temporary folder'
cleanup() {
  "$docker" rm -f -v "$scratch" >/dev/null 2>&1 || true
  rm -rf "${work:?}"
}
trap cleanup EXIT
trap 'exit 1' HUP INT TERM

# No password: the container has no network, so only `docker exec` reaches it.
"$docker" run -d --name "$scratch" --network none --log-driver none \
  --security-opt no-new-privileges --tmpfs /var/lib/postgresql \
  -e POSTGRES_HOST_AUTH_METHOD=trust "$postgres_image" >/dev/null ||
  fail 'cannot start the scratch PostgreSQL container'
# Check over TCP: the temporary server of the first start listens on a socket only.
attempt=0
until "$docker" exec "$scratch" pg_isready -h 127.0.0.1 -U postgres >/dev/null 2>&1; do
  attempt=$((attempt + 1))
  [ "$attempt" -lt 60 ] || fail 'the scratch database does not start'
  sleep 1
done

sql() { # database, statement
  "$docker" exec "$scratch" psql -U postgres -d "$1" -v ON_ERROR_STOP=1 -tAc "$2"
}
# The dump gives its objects to the role of the API.
sql postgres 'CREATE ROLE othertongue' >/dev/null || fail 'cannot make the role'
sql postgres 'CREATE DATABASE restore_test OWNER othertongue' >/dev/null ||
  fail 'cannot make the scratch database'

# The private key file is mounted read-only. The decrypted dump goes through a pipe only.
{
  "$docker" run --rm -i --pull never --network none --read-only --cap-drop ALL \
    --security-opt no-new-privileges --log-driver none --user "$(id -u):$(id -g)" \
    --mount "type=bind,src=$key_path,dst=/key,readonly" "$image" -d -i /key \
    <"$dump_folder/$newest" && : >"$work/decrypted"
} | "$docker" exec -i "$scratch" pg_restore -U postgres -d restore_test \
  --exit-on-error --single-transaction ||
  fail "cannot restore $newest (read the messages above; \"no identity matched\" means a wrong key)"
[ -f "$work/decrypted" ] || fail "cannot decrypt $newest"

# The API records each migration, so a real dump has at least one.
migrations=$(sql restore_test 'SELECT count(*) FROM _sqlx_migrations WHERE success') ||
  fail 'the restored database has no migration table'
[ "$migrations" -gt 0 ] || fail 'the restored database has no applied migration'

echo "restore-test: passed. $newest is $((age_seconds / 3600)) hours old and restores with $migrations migrations."
