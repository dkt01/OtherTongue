// Tests scripts/ensure-apt-source.sh against a fake /etc/apt and fake apt commands.
// Needs sh on the PATH (Git Bash on Windows).
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const SCRIPT = fileURLToPath(new URL('./ensure-apt-source.sh', import.meta.url));
const TARGET = 'etc/apt/sources.list.d/ubuntu.sources';
const CAUSE = /no Ubuntu apt source \(actions\/runner-images issue 15501\)/;
const MICROSOFT = 'Types: deb\nURIs: https://packages.microsoft.com/ubuntu/26.04/prod\n';

// files: path under the fake root -> content. exit: the exit codes of the fake apt commands.
function run(
  t,
  files,
  { aptGet = 0, aptCache = 0, osRelease = 'VERSION_CODENAME=resolute\n' } = {},
) {
  const root = mkdtempSync(join(tmpdir(), 'ot-apt-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const all = {
    'etc/apt/sources.list.d/microsoft-prod.sources': MICROSOFT,
    'etc/os-release': osRelease,
    'bin/apt-get': `#!/bin/sh\necho "$@" >>"$(dirname "$0")/../apt-get.calls"\nexit ${aptGet}\n`,
    'bin/apt-cache': `#!/bin/sh\nexit ${aptCache}\n`,
    ...files,
  };
  for (const [path, content] of Object.entries(all)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), content, { mode: 0o755 });
  }
  const result = spawnSync('sh', [SCRIPT, root.replaceAll('\\', '/')], {
    encoding: 'utf8',
    env: { PATH: `${join(root, 'bin')}${delimiter}${process.env.PATH}` },
  });
  const read = (path) =>
    existsSync(join(root, path)) ? readFileSync(join(root, path), 'utf8') : null;
  return { status: result.status, output: result.stdout + result.stderr, read };
}

for (const [name, path, content] of [
  ['the mirror list', TARGET, 'Types: deb\nURIs: mirror+file:/etc/apt/apt-mirrors.txt\n'],
  ['an Ubuntu mirror', TARGET, 'Types: deb\nURIs: http://archive.ubuntu.com/ubuntu/\n'],
  [
    'a one-line entry',
    'etc/apt/sources.list',
    'deb http://azure.archive.ubuntu.com/ubuntu resolute main\n',
  ],
]) {
  test(`changes nothing when a source uses ${name}`, (t) => {
    const { status, output, read } = run(t, { [path]: content });
    assert.equal(status, 0, output);
    assert.equal(read(path), content);
    assert.equal(read('apt-get.calls'), null);
  });
}

test('restores an empty source file from the mirror list', (t) => {
  const { status, output, read } = run(t, {
    [TARGET]: '',
    'etc/apt/apt-mirrors.txt': 'http://us-west-2.ec2.archive.ubuntu.com/ubuntu/\n',
  });
  assert.equal(status, 0, output);
  assert.match(output, CAUSE);
  assert.match(read(TARGET), /^URIs: mirror\+file:\/etc\/apt\/apt-mirrors\.txt$/m);
  assert.match(
    read(TARGET),
    /^Suites: resolute resolute-updates resolute-backports resolute-security$/m,
  );
  assert.equal(read('apt-get.calls'), 'update\n');
});

test('uses archive.ubuntu.com when there is no mirror list', (t) => {
  const { status, output, read } = run(t, {});
  assert.equal(status, 0, output);
  assert.match(read(TARGET), /^URIs: http:\/\/archive\.ubuntu\.com\/ubuntu\/$/m);
});

test('does not count a commented line as a source', (t) => {
  const { status, output, read } = run(t, {
    'etc/apt/sources.list': '# deb http://archive.ubuntu.com/ubuntu resolute main\n',
  });
  assert.equal(status, 0, output);
  assert.match(read(TARGET), /^Types: deb$/m);
});

for (const [name, options] of [
  ['apt-get update fails', { aptGet: 100 }],
  ['apt still finds no package', { aptCache: 100 }],
  ['the release has no codename', { osRelease: 'ID=ubuntu\n' }],
]) {
  test(`fails with a message that names the cause when ${name}`, (t) => {
    const { status, output } = run(t, { [TARGET]: '' }, options);
    assert.equal(status, 1, output);
    assert.match(output, new RegExp(`::error::.*${CAUSE.source}`));
  });
}
