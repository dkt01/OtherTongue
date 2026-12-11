#!/bin/sh
# The daily database backup (ADR-0005 section 5). The host task scheduler runs it as root.
#
#   /absolute/path/backup.sh          dump the database, encrypt it, then delete old dumps
#   /absolute/path/backup.sh --prune  delete old dumps only
#
# The folder of this script also holds lib.sh and backup.env (settings). Only root may write
# that folder. The host holds only the public age key, so it cannot read its own backups.
# It exits with an error if any step fails. A failed dump deletes no earlier dump.
# Steps: docs/deploy.md, "Database backups".
set -eu
umask 077
PATH=/usr/sbin:/usr/bin:/sbin:/bin
export PATH
# Settings come from backup.env only, not from the environment of the caller.
unset OT_BACKUP_DIR OT_BACKUP_AGE_RECIPIENT OT_BACKUP_CONTAINER OT_BACKUP_DOCKER \
  OT_BACKUP_AGE_IMAGE DOCKER_HOST DOCKER_CONTEXT DOCKER_CONFIG

# The retention rule (ADR-0005 section 5).
keep_daily=7
keep_weekly=4
keep_monthly=6

fail() {
  printf 'backup: error: %s\n' "$1" >&2
  exit 1
}

mode=backup
case "$#:${1:-}" in
  0:) ;;
  1:--prune) mode=prune ;;
  *) fail 'usage: backup.sh [--prune]' ;;
esac

case "$0" in
  /*) ;;
  *) fail 'run the script with its absolute path' ;;
esac
dir=${0%/*}

# A file or folder that this user (root) owns and that nobody else can write. No symlink
# and no ACL: `ls` marks an ACL with a `+` after the mode.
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

for path in "$dir" "$0" "$dir/lib.sh" "$dir/backup.env"; do
  private "$path" ||
    fail "$path is missing, is a link, has another owner or an ACL, or others can write it"
done
# shellcheck source=lib.sh
. "$dir/lib.sh"
# shellcheck disable=SC1091
. "$dir/backup.env"

case "${OT_BACKUP_DIR:-}" in
  /* | [A-Za-z]:/*) ;; # the second form is a Windows test host
  *) fail 'OT_BACKUP_DIR must be an absolute path' ;;
esac
# A missing folder usually means that its file system is not mounted, so do not make it.
[ -d "$OT_BACKUP_DIR" ] || fail 'the backup folder is missing'

# Keeps the newest dump of each of the last 7 days, 4 weeks and 6 months that have a dump,
# and deletes the other dumps. It never deletes dump $1 (the one that this run made).
# It touches only files with a dump name.
prune() {
  daily=0 weekly=0 monthly=0 last_day='' last_week='' last_month=''
  newest_first=$(list_dumps "$OT_BACKUP_DIR" | LC_ALL=C sort -r)
  for name in $newest_first; do
    read_dump_name "$name"
    keep=''
    if [ "$day" != "$last_day" ] && [ "$daily" -lt "$keep_daily" ]; then
      last_day=$day daily=$((daily + 1)) keep=yes
    fi
    if [ "$week" != "$last_week" ] && [ "$weekly" -lt "$keep_weekly" ]; then
      last_week=$week weekly=$((weekly + 1)) keep=yes
    fi
    if [ "$month" != "$last_month" ] && [ "$monthly" -lt "$keep_monthly" ]; then
      last_month=$month monthly=$((monthly + 1)) keep=yes
    fi
    if [ -z "$keep" ] && [ "$name" != "${1:-}" ]; then
      rm -f "${OT_BACKUP_DIR:?}/${name:?}" || fail "cannot delete the old dump $name"
      echo "backup: deleted $name"
    fi
  done
}

if [ "$mode" = prune ]; then
  prune
  exit 0
fi

docker=${OT_BACKUP_DOCKER:-/usr/bin/docker}
image=${OT_BACKUP_AGE_IMAGE:-othertongue-backup-age:local}
case "${OT_BACKUP_CONTAINER:-}" in
  '' | -* | *[!A-Za-z0-9_.-]*) fail 'OT_BACKUP_CONTAINER must be a container name' ;;
esac
case "${OT_BACKUP_AGE_RECIPIENT:-}" in
  AGE-SECRET-KEY-*)
    fail 'OT_BACKUP_AGE_RECIPIENT holds a private key. Remove it from this host and make a new key pair'
    ;;
  age1*[!a-z0-9]*) fail 'OT_BACKUP_AGE_RECIPIENT must be one public age key (age1...)' ;;
  age1?*) ;;
  *) fail 'OT_BACKUP_AGE_RECIPIENT must be one public age key (age1...)' ;;
esac

name=othertongue-$(date -u +%Y%m%dT%H%M%SZ).dump.age
partial=$OT_BACKUP_DIR/.$name.$$.partial
# A run that the host stopped can leave an unfinished file. Remove it after a day.
find "$OT_BACKUP_DIR" -name '.othertongue-*.partial' -type f -mtime +0 -exec rm -f {} \;
work=$(mktemp -d) || fail 'cannot make a temporary folder'
trap 'rm -rf "${work:?}"; rm -f "${partial:?}"' EXIT
trap 'exit 1' HUP INT TERM

# The dump goes through a pipe to age, so no unencrypted copy is on the disk. A pipe hides the
# status of its first command, so that command leaves a mark when it succeeds. The log driver
# is off, so Docker does not keep a second copy of the output.
{
  "$docker" exec "$OT_BACKUP_CONTAINER" pg_dump -U postgres --no-password --format=custom othertongue \
    </dev/null && : >"$work/dumped"
} | "$docker" run --rm -i --pull never --network none --read-only --cap-drop ALL \
  --security-opt no-new-privileges --log-driver none "$image" -r "$OT_BACKUP_AGE_RECIPIENT" \
  >"$partial" || fail 'age failed; no dump was written'
[ -f "$work/dumped" ] || fail 'pg_dump failed; no dump was written'
[ "$(head -n 1 "$partial")" = age-encryption.org/v1 ] ||
  fail 'the output is not an age file; no dump was written'

sync
mv "$partial" "$OT_BACKUP_DIR/$name" || fail 'cannot write the backup folder'
echo "backup: wrote $name"
prune "$name"
