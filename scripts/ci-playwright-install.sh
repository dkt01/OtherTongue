#!/bin/sh
# Installs Playwright browsers and their system libraries on a CI runner, with a time limit.
#
# Why: `playwright install --with-deps` downloads the libraries with apt. Some GitHub runners get
# them from azure.archive.ubuntu.com at less than 100 kB/s, so the step ran until the job time
# limit. apt has no minimum speed, so this script sets a limit on the download. After the limit, it
# changes to archive.ubuntu.com and downloads the rest (docs/building.md, "Browser install in CI").
#
# Usage: ci-playwright-install.sh <browser>...
# Only the test (scripts/ci-playwright-install.test.mjs) sets CI_APT_DIR and the two limits.
set -eu

[ "$#" -gt 0 ] || { echo 'usage: ci-playwright-install.sh <browser>...' >&2; exit 2; }

apt_dir="${CI_APT_DIR:-/etc/apt}"
first_limit="${CI_FIRST_LIMIT:-240}"
second_limit="${CI_SECOND_LIMIT:-480}"
download_only="$apt_dir/apt.conf.d/99-download-only"

# Downloads the packages and installs nothing, so that the limit cannot stop dpkg part way. apt
# keeps what it downloaded. sudo runs the command as root, so timeout can also stop apt-get. -H keeps
# root files out of the npm cache of the runner.
download() {
  limit=$1
  shift
  echo 'APT::Get::Download-Only "true";' | sudo tee "$download_only" >/dev/null || return
  status=0
  sudo -H env "PATH=$PATH" timeout -k 10 "$limit" npx playwright install-deps "$@" || status=$?
  sudo rm -f "$download_only"
  return "$status"
}

if ! download "$first_limit" "$@"; then
  echo "::warning::The package download failed or did not finish in $first_limit s. Trying again, with archive.ubuntu.com in place of the Azure mirror."
  for file in "$apt_dir/apt-mirrors.txt" "$apt_dir/sources.list" \
    "$apt_dir"/sources.list.d/*.list "$apt_dir"/sources.list.d/*.sources; do
    [ -f "$file" ] || continue
    sudo sed -i 's|//azure\.archive\.ubuntu\.com/|//archive.ubuntu.com/|g' "$file"
  done
  download "$second_limit" "$@" || {
    echo '::error::The package download failed two times. Run the job again to get another runner.'
    exit 1
  }
fi

# The packages are on the disk now. Only the CI step limit bounds this install and the browser
# download.
sudo -H env "PATH=$PATH" npx playwright install-deps "$@"
npx playwright install "$@"
