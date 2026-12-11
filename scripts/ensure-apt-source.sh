#!/bin/sh
# Restores the Ubuntu package source on a CI runner that has none. Run as root, before any apt
# install. It does nothing on a runner that has the source.
#
# Why: https://github.com/actions/runner-images/issues/15501. On some GitHub runners (image
# ubuntu-26.04 20261207.23.1, cloud AWS), /etc/apt/sources.list.d/ubuntu.sources is empty. apt
# then knows only third-party repositories, and each install fails with "Unable to locate package".
#
# Usage: ensure-apt-source.sh [root]. Only the test (scripts/ensure-apt-source.test.mjs) gives a
# root: a folder that stands in for /.
set -eu

root="${1:-}"
apt_dir="$root/etc/apt"
target="$apt_dir/sources.list.d/ubuntu.sources"
cause='The runner has no Ubuntu apt source (actions/runner-images issue 15501)'

fail() {
  echo "::error::$cause. $1 Run the job again to get another runner."
  exit 1
}

# An active line, in either apt format, that names an Ubuntu mirror or the runner's mirror list.
if grep -qsE '^[[:space:]]*(URIs:|deb[[:space:]]).*(ubuntu\.com|apt-mirrors\.txt)' \
  "$apt_dir/sources.list" "$apt_dir"/sources.list.d/*.list "$apt_dir"/sources.list.d/*.sources; then
  echo 'Ubuntu apt source found. No change.'
  exit 0
fi

echo "::warning::$cause. Restoring it."

# shellcheck disable=SC1090
codename="$(. "$root/etc/os-release" && echo "${VERSION_CODENAME:-}")"
[ -n "$codename" ] || fail 'Cannot restore it: /etc/os-release has no VERSION_CODENAME.'

# GitHub images list their mirrors in apt-mirrors.txt. It was intact on the affected runners.
if [ -s "$apt_dir/apt-mirrors.txt" ]; then
  uri='mirror+file:/etc/apt/apt-mirrors.txt'
else
  uri='http://archive.ubuntu.com/ubuntu/'
fi

mkdir -p "$apt_dir/sources.list.d"
cat >"$target" <<EOF
Types: deb
URIs: $uri
Suites: $codename $codename-updates $codename-backports $codename-security
Components: main universe restricted multiverse
Signed-By: /usr/share/keyrings/ubuntu-archive-keyring.gpg
EOF

# apt-get update exits 0 when a mirror does not answer, so check that a package is now known.
# fonts-unifont is one of the packages that Playwright installs.
apt-get update || fail 'apt-get update failed after the source was restored.'
apt-cache show fonts-unifont >/dev/null 2>&1 ||
  fail "The source was restored from $uri, but apt still finds no Ubuntu package."

echo "Ubuntu apt source restored from $uri."
