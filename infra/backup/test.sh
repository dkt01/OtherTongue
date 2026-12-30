#!/bin/sh
# Runs the backup, the off-site copy and the restore test with the postgres service of
# infra/compose.yaml, the real age and the real rclone. An rclone alias remote in a local
# folder stands in for Dropbox. It makes a throwaway key pair, and removes the containers, the
# volume, the age image and the key at the end. Needs Docker with Compose and a POSIX shell.
# Run from the repository root: sh infra/backup/test.sh
# BACKUP_TEST_PREFIX sets the start of the names of the containers, the volume and the image
# (default ot-backup-test).
set -eu
# Git Bash on Windows must not rewrite the paths inside containers.
export MSYS_NO_PATHCONV=1
prefix=${BACKUP_TEST_PREFIX:-ot-backup-test}
# A Compose project name cannot have dots.
project="$(printf '%s' "$prefix" | tr -d .)-$$"
image="$prefix-age:$$"
export SCRATCH_PREFIX="$prefix-$$"

tmp=$(mktemp -d)
host=$tmp
if command -v cygpath >/dev/null 2>&1; then
  host=$(cygpath -m "$tmp")
fi
repo=$(pwd)

# Compose reads these for the whole file. Only the postgres service starts here.
unused=0000000000000000000000000000000000000000000000000000000000000000
export OT_CADDY_IMAGE=unused OT_CADDY_DIGEST=$unused
export OT_API_IMAGE=unused OT_API_DIGEST=$unused
export OT_UPDATER_IMAGE=unused OT_UPDATER_DIGEST=$unused
export OT_HOP_NETWORK=unused OT_FRONT_PROXY_RANGE=192.0.2.1/32
export OT_PUBLIC_ORIGIN=https://app.example.test
export OT_DNS_UPDATER_SECRET_PATH="$host/unused" OT_DATABASE_URL_SECRET_PATH="$host/unused"
export OT_POSTGRES_PASSWORD_SECRET_PATH="$host/postgres-password"
export OT_POSTGRES_APP_PASSWORD_SECRET_PATH="$host/postgres-app-password"
printf 'test-only-superuser\n' >"$tmp/postgres-password"
printf 'test-only-app\n' >"$tmp/postgres-app-password"
# The container reads them as another user. These are throwaway values.
chmod 644 "$tmp/postgres-password" "$tmp/postgres-app-password"
: >"$tmp/empty.env"
compose() {
  docker compose --env-file "$host/empty.env" -p "$project" -f infra/compose.yaml "$@"
}
fail() {
  echo "backup-test: $*" >&2
  exit 1
}
cleanup() {
  status=$?
  if [ "$status" -ne 0 ]; then
    compose logs --tail 30 postgres >&2 || true
  fi
  compose down -v >/dev/null 2>&1 || true
  docker image rm "$image" >/dev/null 2>&1 || true
  rm -rf "${tmp:?}"
  exit "$status"
}
trap cleanup EXIT
trap 'exit 1' HUP INT TERM

docker build -t "$image" infra/backup
compose up -d --wait postgres
postgres=$(compose ps -q postgres)
[ -n "$postgres" ] || fail 'postgres has no container'

# Data that the role of the API owns, in a table like the one of the migrations.
marker=ot-backup-test-marker
docker exec "$postgres" psql -U othertongue -d othertongue -v ON_ERROR_STOP=1 -q \
  -c 'CREATE TABLE _sqlx_migrations (version bigint PRIMARY KEY, success boolean NOT NULL)' \
  -c 'INSERT INTO _sqlx_migrations VALUES (1, true)' \
  -c 'CREATE TABLE backup_test (note text)' \
  -c "INSERT INTO backup_test VALUES ('$marker')"

# A throwaway key pair, made now. The private key stays outside the job and backup folders.
docker run --rm --network none --entrypoint /age-keygen "$image" >"$tmp/key" 2>/dev/null
recipient=$(docker run --rm -i --network none --entrypoint /age-keygen "$image" -y <"$tmp/key")

# The job folder of docs/deploy.md.
mkdir "$tmp/job" "$tmp/dumps"
cp infra/backup/backup.sh infra/backup/lib.sh "$tmp/job/"
cat >"$tmp/job/backup.env" <<EOF
OT_BACKUP_DIR="$host/dumps"
OT_BACKUP_AGE_RECIPIENT=$recipient
OT_BACKUP_CONTAINER=$postgres
OT_BACKUP_AGE_IMAGE=$image
OT_BACKUP_DOCKER="$(command -v docker.exe || command -v docker)"
EOF
chmod 700 "$tmp/job" "$tmp/dumps"
chmod 600 "$tmp/job/backup.env" "$tmp/job/backup.sh" "$tmp/job/lib.sh"

echo '--- backup'
sh "$tmp/job/backup.sh"
set -- "$tmp"/dumps/*
[ "$#" -eq 1 ] && [ -f "$1" ] || fail 'the backup folder does not hold exactly one dump'
dump=$1
[ "$(head -n 1 "$dump")" = age-encryption.org/v1 ] || fail 'the dump is not an age file'
if grep -a -e "$marker" -e PGDMP "$dump" >/dev/null; then
  fail 'the dump is not encrypted'
fi

echo '--- restore test'
OT_BACKUP_AGE_IMAGE=$image sh "$repo/infra/backup/restore-test.sh" "$tmp/dumps" "$tmp/key"

# The dump holds the data, not only the tables.
docker run --rm -i --network none --log-driver none --user "$(id -u):$(id -g)" \
  -v "$host/key:/key:ro" "$image" -d -i /key <"$dump" |
  docker exec -i "$postgres" pg_restore -f - | grep -F "$marker" >/dev/null ||
  fail 'the dump does not hold the data'

echo '--- a wrong private key'
docker run --rm --network none --entrypoint /age-keygen "$image" >"$tmp/other-key" 2>/dev/null
if out=$(OT_BACKUP_AGE_IMAGE=$image sh "$repo/infra/backup/restore-test.sh" "$tmp/dumps" "$tmp/other-key" 2>&1); then
  fail 'the restore test passed with a wrong key'
fi
printf '%s\n' "$out"
# The words of age. The error line of restore-test.sh also says "no identity matched".
case "$out" in
  *'no identity matched any'*) ;;
  *) fail 'the restore test failed, but not because of the wrong key' ;;
esac

echo '--- off-site copy'
# The alias remote is in the config folder, which the container can write.
mkdir "$tmp/job/rclone"
printf '[otdropbox]\ntype = alias\nremote = /config/rclone/remote\n' >"$tmp/job/rclone/rclone.conf"
cp infra/backup/offsite.sh "$tmp/job/"
chmod 700 "$tmp/job/rclone"
chmod 600 "$tmp/job/rclone/rclone.conf" "$tmp/job/offsite.sh"
echo "OT_OFFSITE_RCLONE_DIR=\"$host/job/rclone\"" >>"$tmp/job/backup.env"
rclone_image=$(sed -n 's/^image=${OT_OFFSITE_RCLONE_IMAGE:-\(.*\)}$/\1/p' infra/backup/offsite.sh)
docker pull -q "$rclone_image"
copy="$tmp/job/rclone/remote/dumps"
# A dump name from 2000 is due for deletion off-site. A plain file never leaves the host.
mkdir -p "$copy"
echo old >"$copy/othertongue-20000101T000000Z.dump.age"
echo plain >"$tmp/dumps/othertongue.sql"
# The job prunes the first dump of the day, so wait for a new dump name.
sleep 1
sh "$tmp/job/offsite.sh"
rm "$tmp/dumps/othertongue.sql"
dump=$(echo "$tmp"/dumps/*)
[ "$(ls -A "$copy")" = "${dump##*/}" ] || fail 'the off-site copy does not hold exactly the dump'
cmp "$dump" "$copy/${dump##*/}" || fail 'the off-site dump differs'
echo '--- restore test from the off-site copy'
OT_BACKUP_AGE_IMAGE=$image sh "$repo/infra/backup/restore-test.sh" "$copy" "$tmp/key"
# A second run makes a new dump and prunes the earlier one of the day. The off-site copy must
# follow.
sleep 1
sh "$tmp/job/offsite.sh"
dump=$(echo "$tmp"/dumps/*)
[ "$(ls -A "$copy")" = "${dump##*/}" ] || fail 'the second copy does not hold exactly the dump'

echo '--- a stopped database'
compose stop postgres
if sh "$tmp/job/backup.sh"; then
  fail 'the backup of a stopped database passed'
fi
[ "$(ls -A "$tmp/dumps")" = "${dump##*/}" ] ||
  fail 'the failed backup changed the backup folder'
if sh "$tmp/job/offsite.sh"; then
  fail 'the off-site copy of a stopped database passed'
fi
[ "$(ls -A "$copy")" = "${dump##*/}" ] || fail 'the failed backup changed the off-site copy'

if [ -n "$(docker ps -aq --filter "name=$SCRATCH_PREFIX-restore")" ]; then
  fail 'a scratch container is left'
fi
echo 'backup-test: passed'
