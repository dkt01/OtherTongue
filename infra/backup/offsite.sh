#!/bin/sh
# The daily database backup with its off-site copy (ADR-0005 section 5, question Q5). The host
# task scheduler runs it as root, in place of backup.sh.
#
#   /absolute/path/offsite.sh
#
# 1. Runs backup.sh. If that fails, nothing is copied and nothing off-site changes.
# 2. Copies to Dropbox, with rclone, each dump that has a dump name, has an age header and is at
#    most 55 days old. No other file leaves the host.
# 3. Deletes the off-site dumps that are not in that set. If they are more than the limit, it
#    deletes none of them and fails.
#
# The folder of this script also holds backup.sh, lib.sh, backup.env and the folder rclone with
# rclone.conf, which holds the Dropbox token. Only root may write them. The private age key is
# not needed. It exits with an error if any step fails.
# Setup: docs/deploy.md, "Set up the off-site copy". Errors: docs/operations.md.
set -eu
umask 077
PATH=/usr/sbin:/usr/bin:/sbin:/bin
export PATH
# Settings come from backup.env only, not from the environment of the caller.
unset OT_BACKUP_DIR OT_BACKUP_DOCKER OT_OFFSITE_REMOTE OT_OFFSITE_RCLONE_IMAGE \
  OT_OFFSITE_RCLONE_DIR OT_OFFSITE_MAX_DELETE DOCKER_HOST DOCKER_CONTEXT DOCKER_CONFIG

# Off-site dumps stay for up to 56 days. Dropbox Plus can then recover a deleted file for 30
# days, and removes it within 90 more days. The sum, 176 days, is below the 183-day limit of
# backup.sh (docs/deploy.md).
max_age_days=55

fail() {
  printf 'offsite: error: %s\n' "$1" >&2
  exit 1
}

[ "$#" -eq 0 ] || fail 'usage: offsite.sh'
case "$0" in
  /*) ;;
  *) fail 'run the script with its absolute path' ;;
esac
dir=${0%/*}

# backup.sh checks that only root can write the job folder, itself, lib.sh and backup.env.
/bin/sh "$dir/backup.sh" || fail 'the backup failed; nothing was copied'

# The same check as in backup.sh.
private() {
  [ ! -L "$1" ] && [ -e "$1" ] || return 1
  set -- "$(ls -ldn "$1")"
  # shellcheck disable=SC2086
  set -- $1
  case "$1" in
    ?????w* | ????????w* | ??????????+*) return 1 ;;
  esac
  [ "$3" = "$(id -u)" ]
}

require_private() {
  private "$1" ||
    fail "$1 is missing, is a link, has another owner or an ACL, or its group or others can write it"
}

require_private "$0"
# shellcheck source=lib.sh
. "$dir/lib.sh"
# shellcheck disable=SC1091
. "$dir/backup.env"

docker=${OT_BACKUP_DOCKER:-/usr/bin/docker}
# Update the tag and the digest together (docs/dependencies.md). docs/deploy.md,
# docs/operations.md and test.sh read the next line with sed, so keep its form.
image=${OT_OFFSITE_RCLONE_IMAGE:-rclone/rclone:1.76.1@sha256:62dae32d3bf7a5d665b6bdb184ae8a154f94a4ef3481de0172d9f25768166134}
remote=${OT_OFFSITE_REMOTE:-otdropbox:dumps}
config=${OT_OFFSITE_RCLONE_DIR:-$dir/rclone}
max_delete=${OT_OFFSITE_MAX_DELETE:-5}
case "$remote" in
  -* | *' '*) fail 'OT_OFFSITE_REMOTE must be an rclone remote and folder, as in otdropbox:dumps' ;;
  ?*:?*) ;;
  *) fail 'OT_OFFSITE_REMOTE must be an rclone remote and folder, as in otdropbox:dumps' ;;
esac
case "$max_delete" in
  '' | *[!0-9]*) fail 'OT_OFFSITE_MAX_DELETE must be a whole number' ;;
esac
require_private "$config"
require_private "$config/rclone.conf"

# rclone sees the dumps read-only, and can write only its own config folder, where it saves the
# token. The log driver is off, as in backup.sh.
rclone() {
  "$docker" run --rm -i --pull never --read-only --cap-drop ALL \
    --security-opt no-new-privileges --log-driver none --user "$(id -u):$(id -g)" \
    --tmpfs /tmp -e HOME=/tmp \
    --mount "type=bind,src=$config,dst=/config/rclone" \
    --mount "type=bind,src=$OT_BACKUP_DIR,dst=/data,readonly" \
    "$image" --config /config/rclone/rclone.conf "$@"
}

# The dumps to keep off-site, separated by spaces. A dump name has no space.
now=$(date -u +%s) || fail 'cannot read the host clock'
keep=''
newest=''
bad=''
for name in $(list_dumps "$OT_BACKUP_DIR"); do
  read_dump_name "$name"
  [ $((now - epoch)) -le $((max_age_days * 86400)) ] || continue
  if [ -L "$OT_BACKUP_DIR/$name" ]; then
    printf 'offsite: error: %s is a link; it was not copied\n' "$name" >&2
    bad=yes
    continue
  fi
  if [ "$(head -n 1 "$OT_BACKUP_DIR/$name")" != age-encryption.org/v1 ]; then
    printf 'offsite: error: %s is not an age file; it was not copied\n' "$name" >&2
    bad=yes
    continue
  fi
  keep="$keep $name"
  newest=$name
done
[ -n "$newest" ] || fail 'there is no encrypted dump to copy'

# --immutable: never replace an off-site dump with different content.
# shellcheck disable=SC2086
printf '%s\n' $keep | rclone copy --files-from-raw - --checksum --immutable /data "$remote" ||
  fail 'the copy failed; nothing was deleted off-site'
listing=$(rclone lsf --files-only "$remote" </dev/null) ||
  fail 'cannot list the off-site copy; nothing was deleted off-site'
printf '%s\n' "$listing" | {
  while IFS= read -r name; do
    [ "$name" != "$newest" ] || exit 0
  done
  exit 1
} || fail "the newest dump ($newest) is not in the off-site copy; nothing was deleted off-site"
echo "offsite: the off-site copy has $newest"

[ -z "$bad" ] || fail 'a file with a dump name is a link or is not encrypted; nothing was deleted off-site'

# Only files with a dump name are candidates. The script never deletes another file.
stale=$(printf '%s\n' "$listing" | while IFS= read -r name; do
  is_dump_name "$name" || continue
  case "$keep " in
    *" $name "*) ;;
    *) printf '%s\n' "$name" ;;
  esac
done)
count=0
for name in $stale; do
  count=$((count + 1))
done
# A lost or changed backup folder must not empty the off-site copy.
[ "$count" -le "$max_delete" ] ||
  fail "$count off-site dumps are due for deletion, more than the limit of $max_delete; nothing was deleted off-site"
for name in $stale; do
  rclone deletefile "$remote/$name" </dev/null || fail "cannot delete $name off-site"
  echo "offsite: deleted $name off-site"
done
