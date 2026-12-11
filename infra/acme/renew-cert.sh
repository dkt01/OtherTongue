#!/bin/sh
# The daily certificate job (ADR-0013 section 1). The host task scheduler runs it as root.
#
#   /absolute/path/renew-cert.sh          run the ACME client once, publish the certificate and
#                                         key, test the proxy config, then reload the proxy
#   /absolute/path/renew-cert.sh --check  check only that the published files exist and match
#
# The folder of this script also holds acme.env (settings), compose.yaml (a copy of
# infra/acme/compose.yaml), the log and the lock. Only root may write that folder.
# The job never restarts the proxy, and it never reads the DNS token.
# Steps: docs/deploy.md, "Certificate (ACME client)".
set -eu
umask 077
PATH=/usr/sbin:/usr/bin:/sbin:/bin
export PATH
# Settings come from acme.env only, not from the environment of the caller.
unset OT_ACME_CA OT_ACME_EMAIL OT_ACME_TOKEN_SECRET_PATH OT_ACME_ACCOUNT_DIR OT_ACME_CERT_DIR \
  OT_ACME_PROXY_CONTAINER OT_ACME_PROXY_TEST_CMD OT_ACME_PROXY_RELOAD_CMD \
  OT_ACME_DOCKER OT_ACME_OPENSSL OT_ACME_FLOCK \
  COMPOSE_FILE COMPOSE_PROJECT_NAME COMPOSE_PROFILES COMPOSE_ENV_FILES \
  DOCKER_HOST DOCKER_CONTEXT DOCKER_CONFIG

# Before the log is open, an error goes to the scheduler only.
fail() {
  printf 'renew-cert: error: %s\n' "$1" >&2
  exit 1
}

mode=renew
case "$#:${1:-}" in
  0:) ;;
  1:--check) mode=check ;;
  *) fail 'usage: renew-cert.sh [--check]' ;;
esac

case "$0" in
  /*) ;;
  *) fail 'run the script with its absolute path' ;;
esac
dir=${0%/*}
conf=$dir/acme.env
compose=$dir/compose.yaml
log=$dir/renew-cert.log
lock=$dir/lock

# A file or folder that this user (root) owns and that nobody else can write. No symlink
# and no ACL: `ls` marks an ACL with a `+` after the mode, and an ACL can give write access.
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

for path in "$dir" "$0" "$conf" "$compose"; do
  private "$path" ||
    fail "$path is missing, is a link, has another owner or an ACL, or others can write it"
done

set -a
# shellcheck disable=SC1090
. "$conf"
set +a
docker=${OT_ACME_DOCKER:-/usr/bin/docker}
openssl=${OT_ACME_OPENSSL:-/usr/bin/openssl}
flock=${OT_ACME_FLOCK:-flock}

for name in OT_ACME_TOKEN_SECRET_PATH OT_ACME_ACCOUNT_DIR OT_ACME_CERT_DIR; do
  value=
  eval "value=\${$name:-}"
  case "$value" in
    /* | [A-Za-z]:/*) ;; # the second form is a Windows test host
    *) fail "$name must be an absolute path" ;;
  esac
done
case "${OT_ACME_CA:-}" in
  letsencrypt-staging | letsencrypt) ;;
  *) fail 'OT_ACME_CA must be letsencrypt-staging or letsencrypt' ;;
esac
case "${OT_ACME_PROXY_CONTAINER:-}" in
  '' | -* | *[!A-Za-z0-9_.-]*) fail 'OT_ACME_PROXY_CONTAINER must be a container name' ;;
esac
[ -n "${OT_ACME_PROXY_TEST_CMD:-}" ] || fail 'OT_ACME_PROXY_TEST_CMD is not set'
[ -n "${OT_ACME_PROXY_RELOAD_CMD:-}" ] || fail 'OT_ACME_PROXY_RELOAD_CMD is not set'

# Reads two PEM texts. Fails unless the key belongs to the certificate and the certificate
# has not expired. The key goes through a pipe, so it is not in the process list.
check_pair() {
  cert_public=$(printf '%s\n' "$1" | "$openssl" x509 -noout -pubkey) || return 1
  key_public=$(printf '%s\n' "$2" | "$openssl" pkey -pubout) || return 1
  [ -n "$cert_public" ] && [ "$cert_public" = "$key_public" ] || return 1
  printf '%s\n' "$1" | "$openssl" x509 -noout -checkend 0 >/dev/null
}

if [ "$mode" = check ]; then
  # Use this after a restart of the host. It needs no Docker.
  missing='a published file is missing. Is the file system of the certificate folder mounted?'
  # The client user can write the folder, and this check reads as root. Follow no link.
  for path in "$OT_ACME_CERT_DIR/fullchain.pem" "$OT_ACME_CERT_DIR/privkey.pem"; do
    [ -e "$path" ] || [ -L "$path" ] || fail "$missing"
    [ -f "$path" ] && [ ! -L "$path" ] || fail "$path is a link or not a regular file"
  done
  fullchain=$(cat "$OT_ACME_CERT_DIR/fullchain.pem") || fail "$missing"
  privkey=$(cat "$OT_ACME_CERT_DIR/privkey.pem") || fail "$missing"
  check_pair "$fullchain" "$privkey" ||
    fail 'the published certificate and key do not match, or the certificate has expired'
  echo 'renew-cert: the published certificate and key are present and match'
  exit 0
fi

[ ! -e "$log" ] || private "$log" ||
  fail "$log is a link, has another owner or an ACL, or others can write it"
if [ -f "$log" ] && [ "$(wc -c <"$log")" -gt 1048576 ]; then
  mv -f "$log" "$log.1"
fi
exec 3>&2
exec >>"$log" 2>&1

say() {
  printf '%s %s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$1"
}
# To the log, and to the scheduler so that it can report the failed run.
die() {
  say "error: $1"
  printf 'renew-cert: error: %s (log: %s)\n' "$1" "$log" >&3
  exit 1
}

if command -v "$flock" >/dev/null 2>&1; then
  # The kernel drops this lock when the run ends in any way, so it cannot be left over.
  exec 9>>"$lock.flock"
  "$flock" -n 9 || die "another run holds the lock $lock.flock"
else
  # Without flock the lock is a folder. A run takes minutes, so a folder older than 6 hours is
  # left over, also when its PID is in use again.
  # This lock is weaker than flock. Runs that find the same left-over lock can both continue,
  # because one can remove the new lock of the other. The first of them to end then removes the
  # lock, so one more run can start. A run that takes more than 6 hours also loses its lock.
  say "no program $flock, so the lock is a folder"
  if ! mkdir "$lock" 2>/dev/null; then
    if [ -z "$(find "$lock" -prune -mmin +360)" ]; then
      pid=$(cat "$lock/pid" 2>/dev/null || true)
      # No PID can mean that another run is starting, so do not take a new lock then.
      [ -n "$pid" ] || die "the lock $lock has no PID. If no run is active, remove it"
      if kill -0 "$pid" 2>/dev/null; then
        die "another run (PID $pid) holds the lock $lock"
      fi
    fi
    say 'removing the lock of a run that ended early'
    rm -rf "$lock"
    mkdir "$lock" || die "cannot make the lock $lock"
  fi
  trap 'rm -rf "$lock"' EXIT
  echo "$$" >"$lock/pid"
fi
trap 'exit 1' HUP INT TERM

say "start (CA: $OT_ACME_CA)"

# A missing folder usually means that its file system is not mounted.
[ -d "$OT_ACME_ACCOUNT_DIR" ] || die 'the account folder is missing'
[ -d "$OT_ACME_CERT_DIR" ] || die 'the certificate folder is missing'
[ -s "$OT_ACME_TOKEN_SECRET_PATH" ] || die 'the token file is missing or empty'

dc() {
  "$docker" compose --project-name othertongue-acme --env-file "$conf" -f "$compose" "$@" </dev/null
}
in_publish() {
  dc run --rm --no-deps -T publish "$1"
}

# A failed renewal does not stop the job: the stored certificate is still published and
# loaded. The job reports the failure at the end.
client_status=0
dc run --rm --no-deps -T client || client_status=$?
[ "$client_status" -eq 0 ] || say "the ACME client failed (status $client_status)"

# The client has exited. Read its storage and check the pair before anything changes.
# shellcheck disable=SC2016
fullchain=$(in_publish 'cat "/data/certificates/$CERT_NAME.crt"') ||
  die 'no certificate in the client storage'
# shellcheck disable=SC2016
privkey=$(in_publish 'cat "/data/certificates/$CERT_NAME.key"') ||
  die 'no key in the client storage'
check_pair "$fullchain" "$privkey" ||
  die 'the stored certificate and key do not match, or the certificate has expired; nothing changed'
unset privkey

# Each file is written under a new name and then renamed, so the proxy never reads half a file.
# shellcheck disable=SC2016
in_publish 'set -eu
umask 027
cd /certs
trap "rm -f .fullchain.pem.new .privkey.pem.new" EXIT
rm -f .fullchain.pem.new .privkey.pem.new
cp "/data/certificates/$CERT_NAME.crt" .fullchain.pem.new
cp "/data/certificates/$CERT_NAME.key" .privkey.pem.new
chmod 0640 .fullchain.pem.new .privkey.pem.new
mv -f .privkey.pem.new privkey.pem
mv -f .fullchain.pem.new fullchain.pem' || die 'cannot write the certificate folder'
say 'certificate and key published'

# The commands are split at spaces, with no file name patterns and no shell in between.
set -f
# shellcheck disable=SC2086
"$docker" exec "$OT_ACME_PROXY_CONTAINER" $OT_ACME_PROXY_TEST_CMD </dev/null ||
  die 'the proxy config test failed; the proxy was not reloaded'
# shellcheck disable=SC2086
"$docker" exec "$OT_ACME_PROXY_CONTAINER" $OT_ACME_PROXY_RELOAD_CMD </dev/null ||
  die 'the proxy reload failed'
say 'proxy reloaded'

[ "$client_status" -eq 0 ] ||
  die "the ACME client failed (status $client_status); the stored certificate is in use"
say 'done'
