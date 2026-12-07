#!/bin/sh
# Keep the A (and optionally AAAA) record of the app host at the home address.
# Bead OtherTongue-uei.52. Decision: docs/adr/0005-hosting-deployment-and-tls.md section 4.
#
# Every OT_DNS_INTERVAL seconds, for each record type:
#   1. find the public address (deSEC's own echo service by default);
#   2. refuse it if it is not a public address;
#   3. read the record at deSEC, and write it only if the address differs.
# After an error, wait with exponential back-off. A and AAAA back off on their own.
# The token comes from a file. It never goes to a log or to a command line.
# Needs POSIX sh, curl, grep, sed, tr, wc and date.
set -u

DOMAIN=${OT_DNS_DOMAIN:-othertongue.net}
SUBNAME=${OT_DNS_SUBNAME:-app}
API=${OT_DNS_API:-https://desec.io/api/v1}
TOKEN_FILE=${OT_DNS_UPDATER_TOKEN_FILE:-}
IP4_URL=${OT_DNS_IP4_URL:-https://checkipv4.dedyn.io/}
IP6_URL=${OT_DNS_IP6_URL:-https://checkipv6.dedyn.io/}
IPV6=${OT_DNS_IPV6:-0}
TTL=${OT_DNS_TTL:-3600}
INTERVAL=${OT_DNS_INTERVAL:-300}
BACKOFF_BASE=${OT_DNS_BACKOFF_BASE:-30}
BACKOFF_MAX=${OT_DNS_BACKOFF_MAX:-3600}
MAX_CYCLES=${OT_DNS_MAX_CYCLES:-0} # 0 = run until stopped
# Test mode (tests only): allow a 0 interval, a changed sleep command and a stop after N cycles.
TEST_MODE=${OT_DNS_TEST_MODE:-0}
SLEEP_CMD=sleep
[ "$TEST_MODE" = 1 ] && SLEEP_CMD=${OT_DNS_SLEEP_CMD:-sleep}

log() { printf '%s %s\n' "$(date -u +%FT%TZ)" "$*"; }
fatal() { log "error: $*"; exit 2; }

# whole NAME VALUE MIN: the value must be a whole number of at least MIN.
whole() {
  case "$2" in '' | *[!0-9]*) fatal "setting $1 is not a whole number" ;; esac
  [ "$2" -ge "$3" ] || fatal "setting $1 must be at least $3"
}
_min=1
[ "$TEST_MODE" = 1 ] && _min=0
whole OT_DNS_TTL "$TTL" 1
whole OT_DNS_INTERVAL "$INTERVAL" "$_min"
whole OT_DNS_BACKOFF_BASE "$BACKOFF_BASE" "$_min"
whole OT_DNS_BACKOFF_MAX "$BACKOFF_MAX" "$_min"
whole OT_DNS_MAX_CYCLES "$MAX_CYCLES" 0
[ "$MAX_CYCLES" -eq 0 ] || [ "$TEST_MODE" = 1 ] || fatal "OT_DNS_MAX_CYCLES is for tests only"
case "$IPV6" in 0 | 1) ;; *) fatal "setting OT_DNS_IPV6 must be 0 or 1" ;; esac
case "$DOMAIN$SUBNAME" in *[!A-Za-z0-9.-]*) fatal "domain or subname has a bad character" ;; esac
[ -n "$TOKEN_FILE" ] && [ -r "$TOKEN_FILE" ] || fatal "OT_DNS_UPDATER_TOKEN_FILE is not set or not readable"

# Stop fast on docker stop (SIGTERM) and Ctrl-C. Kill the background sleep too, so it
# does not stay behind and hold the output open.
SLEEP_PID=
trap '[ -z "$SLEEP_PID" ] || kill "$SLEEP_PID" 2>/dev/null; log "stopping"; exit 0' TERM INT

# Read the token on each cycle, so a rotated secret file works with no restart.
# The token goes to curl through a config on stdin, not through argv.
TOKEN=
read_token() {
  TOKEN=$(tr -d ' \t\r\n' <"$TOKEN_FILE" 2>/dev/null)
  [ -n "$TOKEN" ] || { log "error: token file is empty"; return 1; }
  case "$TOKEN" in *[!A-Za-z0-9_-]*) log "error: token file has a bad character"; return 1 ;; esac
}

# proto_for URL: https only. Plain http only in test mode, for 127.0.0.1 with a numeric
# port. The strict pattern refuses http://127.0.0.1:x@host/ (curl reads x as a user name).
# A URL with a line break is refused: grep would check each line on its own.
NL='
'
CR=$(printf '\r')
proto_for() {
  PROTO=
  case "$1" in *"$NL"* | *"$CR"*) return ;; esac
  case "$1" in https://*) PROTO=https; return ;; esac
  if [ "$TEST_MODE" = 1 ] && printf '%s' "$1" | grep -Eq '^http://127\.0\.0\.1:[0-9]+(/|$)'; then
    PROTO=http
  fi
}

# desec METHOD URL [JSON] -> body in $BODY, HTTP code in $CODE. Returns 1 if there is no answer.
BODY=
CODE=000
desec() {
  proto_for "$2"
  [ -n "$PROTO" ] || { log "error: the deSEC URL must use https"; return 1; }
  _out=$(printf 'header = "Authorization: Token %s"\n' "$TOKEN" |
    curl -sS -K - --proto "=$PROTO" --max-time 20 --max-filesize 65536 -X "$1" \
      -H 'Content-Type: application/json' ${3:+--data "$3"} \
      -w '\n%{http_code}' "$2" 2>/dev/null) || { BODY=; CODE=000; log "error: cannot reach deSEC"; return 1; }
  CODE=${_out##*
}
  BODY=${_out%
*}
}

# valid4 ADDRESS: 0 only for a public IPv4 address.
valid4() {
  printf '%s' "$1" | grep -Eq '^[0-9]{1,3}(\.[0-9]{1,3}){3}$' || return 1
  _ifs=$IFS
  IFS=.
  # shellcheck disable=SC2086
  set -- $1
  IFS=$_ifs
  for _o in "$1" "$2" "$3" "$4"; do
    case "$_o" in 0?*) return 1 ;; esac # no leading zero
    [ "$_o" -le 255 ] || return 1
  done
  _a=$1 _b=$2 _c=$3
  # Not public: this network, private, loopback, link-local, CGNAT, protocol and
  # documentation ranges, benchmarking, multicast and reserved.
  [ "$_a" -eq 0 ] || [ "$_a" -eq 10 ] || [ "$_a" -eq 127 ] || [ "$_a" -ge 224 ] && return 1
  [ "$_a" -eq 169 ] && [ "$_b" -eq 254 ] && return 1
  [ "$_a" -eq 192 ] && [ "$_b" -eq 168 ] && return 1
  [ "$_a" -eq 172 ] && [ "$_b" -ge 16 ] && [ "$_b" -le 31 ] && return 1
  [ "$_a" -eq 100 ] && [ "$_b" -ge 64 ] && [ "$_b" -le 127 ] && return 1
  [ "$_a" -eq 198 ] && { [ "$_b" -eq 18 ] || [ "$_b" -eq 19 ]; } && return 1
  [ "$_a" -eq 192 ] && [ "$_b" -eq 0 ] && { [ "$_c" -eq 0 ] || [ "$_c" -eq 2 ]; } && return 1
  [ "$_a" -eq 192 ] && [ "$_b" -eq 88 ] && [ "$_c" -eq 99 ] && return 1
  [ "$_a" -eq 198 ] && [ "$_b" -eq 51 ] && [ "$_c" -eq 100 ] && return 1
  [ "$_a" -eq 203 ] && [ "$_b" -eq 0 ] && [ "$_c" -eq 113 ] && return 1
  return 0
}

# valid6 ADDRESS: 0 only for a well-formed global unicast IPv6 address (2000::/3), not in
# 2001::/23 (Teredo and special use), 2001:db8::/32 (documentation), 2002::/16 (6to4)
# or 3fff::/20 (documentation).
valid6() {
  [ "${#1}" -le 39 ] || return 1
  printf '%s' "$1" | grep -Eq '^[0-9A-Fa-f:]+$' || return 1
  printf '%s' "$1" | grep -Eq '[0-9A-Fa-f]{5}' && return 1 # group over 4 digits
  case "$1" in *:::* | *::*::*) return 1 ;; esac # at most one "::"
  _groups=$(printf '%s' "$1" | tr ':' '\n' | grep -c .)
  _colons=$(($(printf '%s' "$1" | tr -cd ':' | wc -c) + 0))
  case "$1" in
    *::*) [ "$_groups" -le 7 ] || return 1 ;; # "::" stands for at least one group
    *) [ "$_colons" -eq 7 ] && [ "$_groups" -eq 8 ] || return 1 ;; # exactly 8 groups
  esac
  case "$1" in :[!:]* | *[!:]:) return 1 ;; esac # no lone colon at either end
  _lc=$(printf '%s' "$1" | tr 'A-F' 'a-f')
  _g1=${_lc%%:*}
  [ -n "$_g1" ] || return 1
  _rest=${_lc#*:}
  _g2=${_rest%%:*}
  _v1=$((0x$_g1))
  _v2=$((0x${_g2:-0}))
  [ "$_v1" -ge $((0x2000)) ] && [ "$_v1" -le $((0x3fff)) ] || return 1
  [ "$_v1" -ne $((0x2002)) ] || return 1
  if [ "$_v1" -eq $((0x2001)) ]; then
    [ "$_v2" -gt $((0x1ff)) ] && [ "$_v2" -ne $((0xdb8)) ] || return 1
  fi
  if [ "$_v1" -eq $((0x3fff)) ]; then
    [ "$_v2" -gt $((0xfff)) ] || return 1
  fi
  return 0
}

# find_ip URL KIND -> address in $IP. Returns 1 and logs why if there is none.
IP=
find_ip() {
  proto_for "$1"
  [ -n "$PROTO" ] || { log "error: the finder URL for $2 must use https"; return 1; }
  IP=$(curl -sS --proto "=$PROTO" --max-time 15 --max-filesize 100 "$1" 2>/dev/null | tr -d ' \t\r\n')
  _ok=1
  case "$2" in
    A) valid4 "$IP" && _ok=0 ;;
    AAAA) valid6 "$IP" && _ok=0 ;;
  esac
  if [ "$_ok" -ne 0 ]; then
    IP=
    log "error: the $2 finder did not return a public address; no write"
    return 1
  fi
}

# sync_record TYPE URL -> 0 ok, 1 error.
# The record parse needs the compact JSON that deSEC sends: "records":["..."].
sync_record() {
  _type=$1
  find_ip "$2" "$_type" || return 1
  _base="$API/domains/$DOMAIN/rrsets"
  desec GET "$_base/$SUBNAME/$_type/" || return 1
  case "$CODE" in
    200)
      _cur=$(printf '%s' "$BODY" | sed -n 's/.*"records":\["\([^"]*\)".*/\1/p')
      if [ "$_cur" = "$IP" ]; then
        log "$_type record is current"
        return 0
      fi
      desec PATCH "$_base/$SUBNAME/$_type/" "{\"ttl\":$TTL,\"records\":[\"$IP\"]}" || return 1
      ;;
    404)
      desec POST "$_base/" "{\"subname\":\"$SUBNAME\",\"type\":\"$_type\",\"ttl\":$TTL,\"records\":[\"$IP\"]}" || return 1
      ;;
    401 | 403) log "error: deSEC refused the token (HTTP $CODE) on read of $_type"; return 1 ;;
    *) log "error: deSEC read of $_type failed (HTTP $CODE)"; return 1 ;;
  esac
  case "$CODE" in
    200 | 201) log "$_type record of $SUBNAME.$DOMAIN set to $IP" ;;
    401 | 403) log "error: deSEC refused the token (HTTP $CODE) on write of $_type"; return 1 ;;
    *) log "error: deSEC write of $_type failed (HTTP $CODE)"; return 1 ;;
  esac
}

# Each record type has its own failure count and its own due time. An AAAA failure never
# delays the A check. Time is a virtual clock that advances only by the time we wait:
# the time of a request is not counted, so a due time can be a few seconds late.
# The variables below are named per type (due_A, fails_A, last_A, due_AAAA ...). In eval
# the type is only "A" or "AAAA", never input from outside.
TYPES="A"
[ "$IPV6" = 1 ] && TYPES="A AAAA"
CLOCK=0
for t in $TYPES; do
  eval "due_$t=0 fails_$t=0 last_$t=0"
done

# backoff_for FAILS -> seconds in $W: base, doubled for each failure after the first, capped.
W=0
backoff_for() {
  W=$BACKOFF_BASE
  _i=1
  while [ "$_i" -lt "$1" ] && [ "$W" -lt "$BACKOFF_MAX" ]; do
    W=$((W * 2))
    _i=$((_i + 1))
  done
  [ "$W" -le "$BACKOFF_MAX" ] || W=$BACKOFF_MAX
}

record_ok() { # TYPE
  eval "fails_$1=0 last_$1=0 due_$1=$((CLOCK + INTERVAL))"
}

record_fail() { # TYPE
  eval "fails_$1=\$((fails_$1 + 1)) last_$1=1"
  eval "_f=\$fails_$1"
  backoff_for "$_f"
  log "retry $1 in ${W}s (failure $_f in a row)"
  eval "due_$1=$((CLOCK + W))"
}

log "start: keep $SUBNAME.$DOMAIN at the home address, every ${INTERVAL}s (IPv6: $IPV6)"
n=0
while :; do
  n=$((n + 1))
  for t in $TYPES; do
    eval "d=\$due_$t"
    [ "$CLOCK" -ge "$d" ] || continue
    case "$t" in A) u=$IP4_URL ;; *) u=$IP6_URL ;; esac
    if read_token && sync_record "$t" "$u"; then record_ok "$t"; else record_fail "$t"; fi
  done
  if [ "$MAX_CYCLES" -gt 0 ] && [ "$n" -ge "$MAX_CYCLES" ]; then
    for t in $TYPES; do
      eval "l=\$last_$t"
      [ "$l" -eq 0 ] || exit 1
    done
    exit 0
  fi
  next=
  for t in $TYPES; do
    eval "d=\$due_$t"
    if [ -z "$next" ] || [ "$d" -lt "$next" ]; then next=$d; fi
  done
  wait_s=$((next - CLOCK))
  [ "$wait_s" -gt 0 ] || wait_s=0
  # Sleep in the background and wait for it, so the trap runs at once on SIGTERM.
  $SLEEP_CMD "$wait_s" &
  SLEEP_PID=$!
  wait "$SLEEP_PID"
  SLEEP_PID=
  CLOCK=$((CLOCK + wait_s))
done
