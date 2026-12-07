#!/bin/sh
# Keep the A (and optionally AAAA) record of the app host at the home address.
# Bead OtherTongue-uei.52. Decision: docs/adr/0005-hosting-deployment-and-tls.md section 4.
#
# Every OT_DNS_INTERVAL seconds:
#   1. find the public address (IPv4, and IPv6 if OT_DNS_IPV6=1);
#   2. read the record at deSEC;
#   3. write the record only if the address differs.
# On an error, wait with exponential back-off (OT_DNS_BACKOFF_BASE up to OT_DNS_BACKOFF_MAX).
# The token comes from a file. It never goes to a log or to a command line.
# POSIX sh and curl only.
set -u

DOMAIN=${OT_DNS_DOMAIN:-othertongue.net}
SUBNAME=${OT_DNS_SUBNAME:-app}
API=${OT_DNS_API:-https://desec.io/api/v1}
TOKEN_FILE=${OT_DNS_TOKEN_FILE:-}
IP4_URL=${OT_DNS_IP4_URL:-https://api4.ipify.org}
IP6_URL=${OT_DNS_IP6_URL:-https://api6.ipify.org}
IPV6=${OT_DNS_IPV6:-0}
TTL=${OT_DNS_TTL:-3600}
INTERVAL=${OT_DNS_INTERVAL:-300}
BACKOFF_BASE=${OT_DNS_BACKOFF_BASE:-30}
BACKOFF_MAX=${OT_DNS_BACKOFF_MAX:-3600}
MAX_CYCLES=${OT_DNS_MAX_CYCLES:-0} # 0 = run for ever (tests set a number)

log() { printf '%s %s\n' "$(date -u +%FT%TZ)" "$*"; }

for v in TTL INTERVAL BACKOFF_BASE BACKOFF_MAX MAX_CYCLES; do
  eval "val=\$$v"
  case "$val" in '' | *[!0-9]*) log "error: setting for $v is not a whole number"; exit 2 ;; esac
done
case "$DOMAIN$SUBNAME" in *[!A-Za-z0-9.-]*) log "error: domain or subname has a bad character"; exit 2 ;; esac
if [ -z "$TOKEN_FILE" ] || [ ! -r "$TOKEN_FILE" ]; then
  log "error: OT_DNS_TOKEN_FILE is not set or not readable"
  exit 2
fi

# Read the token on each call, so a rotated secret file works with no restart.
# The token goes to curl through a config on stdin, not through argv.
TOKEN=
read_token() {
  TOKEN=$(tr -d ' \t\r\n' <"$TOKEN_FILE" 2>/dev/null)
  [ -n "$TOKEN" ] || { log "error: token file is empty"; return 1; }
  case "$TOKEN" in *[!A-Za-z0-9_-]*) log "error: token file has a bad character"; return 1 ;; esac
}

# desec METHOD URL [JSON] -> body in $BODY, HTTP code in $CODE
BODY=
CODE=000
desec() {
  _out=$(printf 'header = "Authorization: Token %s"\n' "$TOKEN" |
    curl -sS -K - --max-time 20 -X "$1" \
      -H 'Content-Type: application/json' ${3:+--data "$3"} \
      -w '\n%{http_code}' "$2" 2>/dev/null) || { BODY=; CODE=000; return 1; }
  CODE=${_out##*
}
  BODY=${_out%
*}
}

# find_ip URL KIND -> address in $IP (empty if none)
IP=
find_ip() {
  IP=$(curl -sS --max-time 15 "$1" 2>/dev/null | tr -d ' \t\r\n')
  case "$2" in
    A) printf '%s' "$IP" | grep -Eq '^([0-9]{1,3}\.){3}[0-9]{1,3}$' && return 0 ;;
    AAAA) printf '%s' "$IP" | grep -Eq '^[0-9A-Fa-f:]+$' && case "$IP" in *:*) return 0 ;; esac ;;
  esac
  IP=
  return 1
}

# sync_record TYPE URL -> 0 ok, 1 error. Sets CHANGED=1 if it wrote.
CHANGED=0
sync_record() {
  _type=$1
  find_ip "$2" "$_type" || { log "error: cannot find the public $_type address"; return 1; }
  _base="$API/domains/$DOMAIN/rrsets"
  desec GET "$_base/$SUBNAME/$_type/" || { log "error: cannot reach deSEC"; return 1; }
  case "$CODE" in
    200)
      _cur=$(printf '%s' "$BODY" | sed -n 's/.*"records":\["\([^"]*\)".*/\1/p')
      if [ "$_cur" = "$IP" ]; then
        log "$_type record is current"
        return 0
      fi
      desec PATCH "$_base/$SUBNAME/$_type/" "{\"ttl\":$TTL,\"records\":[\"$IP\"]}" || { log "error: cannot reach deSEC"; return 1; }
      ;;
    404)
      desec POST "$_base/" "{\"subname\":\"$SUBNAME\",\"type\":\"$_type\",\"ttl\":$TTL,\"records\":[\"$IP\"]}" || { log "error: cannot reach deSEC"; return 1; }
      ;;
    401 | 403) log "error: deSEC refused the token (HTTP $CODE) on read"; return 1 ;;
    *) log "error: deSEC read failed (HTTP $CODE)"; return 1 ;;
  esac
  case "$CODE" in
    200 | 201)
      log "$_type record of $SUBNAME.$DOMAIN set to $IP"
      CHANGED=1
      ;;
    401 | 403) log "error: deSEC refused the token (HTTP $CODE) on write"; return 1 ;;
    *) log "error: deSEC write failed (HTTP $CODE)"; return 1 ;;
  esac
}

cycle() {
  read_token || return 1
  _rc=0
  sync_record A "$IP4_URL" || _rc=1
  if [ "$IPV6" = 1 ]; then sync_record AAAA "$IP6_URL" || _rc=1; fi
  return $_rc
}

log "start: keep $SUBNAME.$DOMAIN at the home address, every ${INTERVAL}s (IPv6: $IPV6)"
fails=0
n=0
while :; do
  n=$((n + 1))
  if cycle; then
    fails=0
    wait_s=$INTERVAL
  else
    fails=$((fails + 1))
    wait_s=$BACKOFF_BASE
    i=1
    while [ "$i" -lt "$fails" ] && [ "$wait_s" -lt "$BACKOFF_MAX" ]; do
      wait_s=$((wait_s * 2))
      i=$((i + 1))
    done
    [ "$wait_s" -gt "$BACKOFF_MAX" ] && wait_s=$BACKOFF_MAX
    log "retry in ${wait_s}s (failure $fails in a row)"
  fi
  if [ "$MAX_CYCLES" -gt 0 ] && [ "$n" -ge "$MAX_CYCLES" ]; then
    [ "$fails" -eq 0 ] && exit 0 || exit 1
  fi
  sleep "$wait_s"
done
