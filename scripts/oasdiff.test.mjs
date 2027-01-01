// The oasdiff install. A fake download gives the archive, so the tests need no network.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, describe, test } from 'node:test';

import { ARCHIVES, install, installedPath, oasdiffProgram, VERSION } from './oasdiff.mjs';

const root = mkdtempSync(join(tmpdir(), 'oasdiff-install-'));
after(() => rmSync(root, { recursive: true, force: true }));

const home = () => mkdtempSync(join(root, 'home-'));

// An archive that holds one file with the name of the program.
writeFileSync(join(root, 'oasdiff'), 'program');
execFileSync('tar', ['-czf', 'release.tar.gz', 'oasdiff'], { cwd: root });
const bytes = readFileSync(join(root, 'release.tar.gz'));
const sha256 = createHash('sha256').update(bytes).digest('hex');
const linux = { platform: 'linux', arch: 'x64' };
const archives = { 'linux-x64': ['linux_amd64', sha256] };
const download = async () => new Response(bytes);

describe('the pin', () => {
  test('is the version and the Linux checksum of CI', () => {
    const ci = readFileSync(new URL('../.github/workflows/ci.yml', import.meta.url), 'utf8');
    assert.equal(/OASDIFF_VERSION: (\S+)/.exec(ci)?.[1], VERSION);
    assert.equal(/OASDIFF_SHA256: (\S+)/.exec(ci)?.[1], ARCHIVES['linux-x64'][1]);
  });
});

describe('install', () => {
  test('installs the program from the release of the platform', async () => {
    const folder = home();
    const urls = [];
    const path = await install({
      ...linux,
      home: folder,
      archives,
      download: async (url) => {
        urls.push(url);
        return new Response(bytes);
      },
    });
    assert.equal(path, installedPath(folder, 'linux'));
    assert.equal(readFileSync(path, 'utf8'), 'program');
    assert.deepEqual(readdirSync(dirname(path)), ['oasdiff']);
    assert.deepEqual(urls, [
      `https://github.com/oasdiff/oasdiff/releases/download/v${VERSION}/oasdiff_${VERSION}_linux_amd64.tar.gz`,
    ]);
  });

  test('downloads nothing when the program is there', async () => {
    const folder = home();
    await install({ ...linux, home: folder, archives, download });
    await install({
      ...linux,
      home: folder,
      download: () => assert.fail('a second download'),
    });
  });

  test('installs nothing when the checksum is wrong', async () => {
    const folder = home();
    await assert.rejects(
      install({ ...linux, home: folder, download }),
      /Wrong SHA-256 .* Nothing was installed/,
    );
    assert.equal(existsSync(installedPath(folder, 'linux')), false);
  });

  test('reports a failed download and an unknown platform', async () => {
    await assert.rejects(
      install({
        ...linux,
        home: home(),
        download: async () => new Response('', { status: 404 }),
      }),
      /status 404/,
    );
    await assert.rejects(
      install({ platform: 'aix', arch: 'ppc64', home: home(), download }),
      /no release for aix ppc64/,
    );
  });
});

describe('the program to run', () => {
  test('is the installed copy, or else the one on PATH', async () => {
    const folder = home();
    assert.equal(oasdiffProgram(folder), 'oasdiff');
    const { platform } = process;
    const path = installedPath(folder, platform);
    await install({ ...linux, home: folder, archives, download });
    if (platform === 'win32') writeFileSync(path, 'program');
    assert.equal(oasdiffProgram(folder), path);
  });
});
