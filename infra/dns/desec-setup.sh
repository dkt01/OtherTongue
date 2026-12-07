#!/usr/bin/env bash
# Set up and test the two scoped deSEC tokens for othertongue.net.
#
#   caddy-acme       may change only TXT at _acme-challenge.app
#   home-ip-updater  may change only A and AAAA at app
#
# You need: bash, curl, python3. Run it in Git Bash, WSL or on the NAS.
# The script asks for the three secrets with no echo. It never prints them,
# never writes them to a file and never puts them on a command line.
#
# Usage: bash desec-setup.sh [--reset] [--no-test]
#   --reset    delete the existing policies of the two tokens first
#   --no-test  set the policies only; skip the live tests
set -uo pipefail

DOMAIN="othertongue.net"
APP_SUB="app"
ACME_SUB="_acme-challenge.app"
CADDY_NAME="caddy-acme"
UPDATER_NAME="home-ip-updater"
TEMP_NAME="temp-admin"
API="https://desec.io/api/v1"
RESET=0
TEST=1
for a in "$@"; do
  case "$a" in
    --reset) RESET=1 ;;
    --no-test) TEST=0 ;;
    *) echo "Unknown option: $a" >&2; exit 2 ;;
  esac
done

for c in curl python3; do
  command -v "$c" >/dev/null || { echo "Missing tool: $c" >&2; exit 2; }
done

die() { echo "ERROR: $*" >&2; exit 1; }

# api TOKEN METHOD URL [JSON]  -> body on stdout, HTTP code in $CODE
# The token goes to curl through a config file on a pipe, not through argv.
api() {
  local tok=$1 method=$2 url=$3 data=${4:-} out
  local args=(-sS -X "$method" -H "Content-Type: application/json" -w $'\n%{http_code}')
  [ -n "$data" ] && args+=(--data "$data")
  out=$(printf 'header = "Authorization: Token %s"\n' "$tok" | curl "${args[@]}" -K - "$url") || { CODE=000; BODY=""; return 1; }
  CODE=${out##*$'\n'}
  BODY=${out%$'\n'*}
}

json_get() { python3 -c "import sys,json
d=json.load(sys.stdin)
$1"; }

read_secret() {
  local var=$1 prompt=$2 v
  read -rs -p "$prompt" v; echo
  [ -n "$v" ] || die "Empty secret."
  printf -v "$var" '%s' "$v"
}

echo "Domain: $DOMAIN"
read_secret MGMT    "Paste the $TEMP_NAME secret (can manage tokens): "
if [ "$TEST" = 1 ]; then
  read_secret CADDY   "Paste the $CADDY_NAME secret: "
  read_secret UPDATER "Paste the $UPDATER_NAME secret: "
fi

# --- find the token ids by name ------------------------------------------
api "$MGMT" GET "$API/auth/tokens/" || die "Cannot reach deSEC."
[ "$CODE" = 200 ] || die "Listing tokens failed (HTTP $CODE). Is the $TEMP_NAME secret right and unexpired?"
TOKENS=$BODY
id_of() { printf '%s' "$TOKENS" | NAME="$1" python3 -c "import sys,json,os
n=os.environ['NAME']
m=[t['id'] for t in json.load(sys.stdin) if t.get('name')==n]
print(m[0] if len(m)==1 else '')"; }
CADDY_ID=$(id_of "$CADDY_NAME");   [ -n "$CADDY_ID" ]   || die "Token '$CADDY_NAME' not found, or the name is not unique."
UPDATER_ID=$(id_of "$UPDATER_NAME"); [ -n "$UPDATER_ID" ] || die "Token '$UPDATER_NAME' not found, or the name is not unique."
TEMP_ID=$(id_of "$TEMP_NAME")
echo "Found tokens: $CADDY_NAME, $UPDATER_NAME"

# --- policies -------------------------------------------------------------
post_policy() { # token_id domain subname type write
  local body
  body=$(python3 -c "import json,sys
a=sys.argv[1:]
n=lambda s: None if s=='-' else s
print(json.dumps({'domain':n(a[0]),'subname':n(a[1]),'type':n(a[2]),'perm_write':a[3]=='true'}))" "$2" "$3" "$4" "$5")
  api "$MGMT" POST "$API/auth/tokens/$1/policies/rrsets/" "$body"
  case "$CODE" in
    201) echo "  ok: domain=$2 subname=$3 type=$4 write=$5" ;;
    *)   echo "  FAILED (HTTP $CODE): $BODY"; return 1 ;;
  esac
}

reset_policies() { # token_id
  local list ids
  api "$MGMT" GET "$API/auth/tokens/$1/policies/rrsets/"
  list=$BODY
  # Delete the specific policies first; the default policy (all null) last.
  ids=$(printf '%s' "$list" | python3 -c "import sys,json
p=json.load(sys.stdin)
p.sort(key=lambda x: x['domain'] is None and x['subname'] is None and x['type'] is None)
print(' '.join(x['id'] for x in p))")
  for pid in $ids; do
    api "$MGMT" DELETE "$API/auth/tokens/$1/policies/rrsets/$pid/"
  done
}

setup_token() { # id name ; then policy triples on stdin: subname type
  local id=$1 name=$2 count
  echo "Setting policies for $name"
  api "$MGMT" GET "$API/auth/tokens/$id/policies/rrsets/"
  [ "$CODE" = 200 ] || die "Cannot read policies of $name (HTTP $CODE)."
  count=$(printf '%s' "$BODY" | json_get "print(len(d))")
  if [ "$count" != 0 ]; then
    if [ "$RESET" = 1 ]; then
      echo "  removing $count existing policies"
      reset_policies "$id"
    else
      echo "  $name already has $count policies; skipping (use --reset to redo)."
      return 0
    fi
  fi
  post_policy "$id" - - - false || die "Could not set the default policy for $name."
  while read -r sub typ; do
    [ -n "$sub" ] || continue
    post_policy "$id" "$DOMAIN" "$sub" "$typ" true || die "Could not set a policy for $name."
  done
}

setup_token "$CADDY_ID" "$CADDY_NAME" <<EOF
$ACME_SUB TXT
EOF
setup_token "$UPDATER_ID" "$UPDATER_NAME" <<EOF
$APP_SUB A
$APP_SUB AAAA
EOF

echo "Policies now set:"
for pair in "$CADDY_ID:$CADDY_NAME" "$UPDATER_ID:$UPDATER_NAME"; do
  api "$MGMT" GET "$API/auth/tokens/${pair%%:*}/policies/rrsets/"
  echo "  ${pair#*:}:"
  printf '%s' "$BODY" | json_get "
for p in d: print('    domain=%s subname=%s type=%s write=%s' % (p['domain'],p['subname'],p['type'],p['perm_write']))"
done

# --- live tests -----------------------------------------------------------
FAILS=0
expect() { # description wanted_code_regex
  if [[ "$CODE" =~ ^($2)$ ]]; then echo "  PASS  $1 (HTTP $CODE)"
  else echo "  FAIL  $1 (HTTP $CODE, wanted $2)"; FAILS=$((FAILS+1)); fi
}
rrset() { # sub type value
  python3 -c "import json,sys
print(json.dumps([{'subname':sys.argv[1],'type':sys.argv[2],'ttl':3600,'records':[sys.argv[3]]}]))" "$1" "$2" "$3"
}

if [ "$TEST" = 1 ]; then
  echo
  echo "Testing $CADDY_NAME"
  api "$CADDY" POST "$API/domains/$DOMAIN/rrsets/" "$(rrset ot-policy-test TXT '"x"')"
  expect "refused: TXT at ot-policy-test" 403
  api "$CADDY" POST "$API/domains/$DOMAIN/rrsets/" "$(rrset "$APP_SUB" A '192.0.2.1')"
  expect "refused: A at $APP_SUB" 403
  api "$CADDY" POST "$API/domains/$DOMAIN/rrsets/" "$(rrset "$ACME_SUB" TXT '"ot-setup-test"')"
  expect "allowed: TXT at $ACME_SUB" 201
  if [ "$CODE" = 201 ]; then
    api "$CADDY" DELETE "$API/domains/$DOMAIN/rrsets/$ACME_SUB/TXT/"
    expect "allowed: delete that test TXT" 204
  fi

  echo "Testing $UPDATER_NAME"
  api "$UPDATER" POST "$API/domains/$DOMAIN/rrsets/" "$(rrset ot-policy-test TXT '"x"')"
  expect "refused: TXT at ot-policy-test" 403
  api "$UPDATER" POST "$API/domains/$DOMAIN/rrsets/" "$(rrset "$ACME_SUB" TXT '"x"')"
  expect "refused: TXT at $ACME_SUB" 403
  api "$UPDATER" POST "$API/domains/$DOMAIN/rrsets/" "$(rrset "$APP_SUB" MX '"10 mail.example.org."')"
  expect "refused: MX at $APP_SUB" 403
  api "$UPDATER" GET "$API/domains/$DOMAIN/rrsets/$APP_SUB/A/"
  if [ "$CODE" = 404 ]; then
    api "$UPDATER" POST "$API/domains/$DOMAIN/rrsets/" "$(rrset "$APP_SUB" A '192.0.2.1')"
    expect "allowed: A at $APP_SUB (test address 192.0.2.1)" 201
    if [ "$CODE" = 201 ]; then
      api "$UPDATER" DELETE "$API/domains/$DOMAIN/rrsets/$APP_SUB/A/"
      expect "allowed: delete that test A record" 204
    fi
  else
    echo "  skip  write test for A at $APP_SUB: a record already exists (not touched)"
  fi
  echo
  if [ "$FAILS" = 0 ]; then echo "All tests passed."; else echo "$FAILS test(s) FAILED. Do not use these tokens until this is fixed."; fi
fi

# --- clean up -------------------------------------------------------------
if [ -n "$TEMP_ID" ]; then
  read -r -p "Delete the $TEMP_NAME token now? [Y/n] " ans
  if [[ ! "$ans" =~ ^[Nn] ]]; then
    api "$MGMT" DELETE "$API/auth/tokens/$TEMP_ID/"
    [ "$CODE" = 204 ] && echo "Deleted $TEMP_NAME." || echo "Could not delete $TEMP_NAME (HTTP $CODE). Delete it in the dashboard."
  fi
fi
unset MGMT CADDY UPDATER
[ "${FAILS:-0}" = 0 ] || exit 1
