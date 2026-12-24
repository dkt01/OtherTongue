// Tests scripts/ci-playwright-install.sh against a fake /etc/apt and fake sudo and npx commands.
// Needs sh and timeout on the PATH (Git Bash on Windows).
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const SCRIPT = fileURLToPath(new URL('./ci-playwright-install.sh', import.meta.url));
const AZURE = 'http://azure.archive.ubuntu.com/ubuntu/\tpriority:1\n';
const SOURCES = 'Types: deb\nURIs: http://azure.archive.ubuntu.com/ubuntu/\n';

// The fake npx records each call, with "download" or "install". `slow` and `fail` say what a
// download does while the mirror list still has the Azure mirror, or in each case.
const NPX = `#!/bin/sh
root="$(dirname "$0")/.."
mode=install
[ -f "$root/etc/apt/apt.conf.d/99-download-only" ] && [ "$2" = install-deps ] && mode=download
echo "$mode $*" >>"$root/npx.calls"
[ "$mode" = download ] || exit 0
if grep -q azure "$root/etc/apt/apt-mirrors.txt"; then
  [ "\${FAKE_AZURE:-}" = slow ] && exec sleep 30
  [ "\${FAKE_AZURE:-}" = fail ] && exit 100
else
  [ "\${FAKE_OTHER:-}" = fail ] && exit 100
fi
exit 0
`;

function run(t, { env = {}, args = ['chromium', 'webkit'] } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'ot-pw-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const files = {
    'etc/apt/apt-mirrors.txt': AZURE,
    'etc/apt/sources.list.d/ubuntu.sources': SOURCES,
    'etc/apt/apt.conf.d/keep': '',
    'bin/sudo': '#!/bin/sh\n[ "$1" = -H ] && shift\nexec "$@"\n',
    'bin/npx': NPX,
  };
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), content, { mode: 0o755 });
  }
  const result = spawnSync('sh', [SCRIPT, ...args], {
    encoding: 'utf8',
    env: {
      PATH: `${join(root, 'bin')}${delimiter}${process.env.PATH}`,
      CI_APT_DIR: join(root, 'etc/apt').replaceAll('\\', '/'),
      CI_FIRST_LIMIT: '5',
      CI_SECOND_LIMIT: '5',
      ...env,
    },
  });
  const read = (path) =>
    existsSync(join(root, path)) ? readFileSync(join(root, path), 'utf8') : null;
  return { status: result.status, output: result.stdout + result.stderr, read };
}

const DOWNLOAD = 'download playwright install-deps chromium webkit\n';
const INSTALL =
  'install playwright install-deps chromium webkit\ninstall playwright install chromium webkit\n';

test('downloads, then installs, and keeps the mirror', (t) => {
  const { status, output, read } = run(t);
  assert.equal(status, 0, output);
  assert.equal(read('npx.calls'), DOWNLOAD + INSTALL);
  assert.equal(read('etc/apt/apt-mirrors.txt'), AZURE);
  assert.equal(read('etc/apt/apt.conf.d/99-download-only'), null);
});

for (const azure of ['slow', 'fail']) {
  test(`changes the mirror when the Azure download is ${azure}`, (t) => {
    const { status, output, read } = run(t, { env: { FAKE_AZURE: azure } });
    assert.equal(status, 0, output);
    assert.match(output, /::warning::.*failed or did not finish in 5 s.*archive\.ubuntu\.com/);
    assert.equal(read('npx.calls'), DOWNLOAD + DOWNLOAD + INSTALL);
    assert.equal(
      read('etc/apt/apt-mirrors.txt'),
      'http://archive.ubuntu.com/ubuntu/\tpriority:1\n',
    );
    assert.equal(
      read('etc/apt/sources.list.d/ubuntu.sources'),
      'Types: deb\nURIs: http://archive.ubuntu.com/ubuntu/\n',
    );
  });
}

test('fails and installs nothing when the download fails two times', (t) => {
  const { status, output, read } = run(t, { env: { FAKE_AZURE: 'fail', FAKE_OTHER: 'fail' } });
  assert.equal(status, 1, output);
  assert.match(output, /::error::.*failed two times/);
  assert.equal(read('npx.calls'), DOWNLOAD + DOWNLOAD);
  assert.equal(read('etc/apt/apt.conf.d/99-download-only'), null);
});

test('fails with no browser name', (t) => {
  const { status } = run(t, { args: [] });
  assert.equal(status, 2);
});
