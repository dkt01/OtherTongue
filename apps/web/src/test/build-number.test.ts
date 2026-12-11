// @vitest-environment node
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { buildNumber } from '../../build-number';

let folder: string;
const full = () => join(folder, 'full');

function git(cwd: string, ...args: string[]) {
  const identity = ['-c', 'user.name=t', '-c', 'user.email=t@example.test'];
  execFileSync('git', [...identity, '-c', 'commit.gpgsign=false', ...args], {
    cwd,
    stdio: 'pipe',
  });
}

describe('the build number (ADR-0015 section 4, rule 3)', () => {
  beforeAll(() => {
    folder = mkdtempSync(join(tmpdir(), 'ot-build-number-'));
    git(folder, 'init', '--quiet', 'full');
    for (const n of [1, 2, 3]) {
      git(full(), 'commit', '--quiet', '--allow-empty', '--no-verify', '-m', `${n}`);
    }
  });
  afterAll(() => rmSync(folder, { recursive: true, force: true }));
  afterEach(() => vi.unstubAllEnvs());

  it('is the number of commits in the history', () => {
    expect(buildNumber(full())).toBe('3');
  });

  it('fails on a shallow clone, and does not count its one commit', () => {
    // `--depth` needs a URL: git ignores it for a local path.
    git(folder, 'clone', '--quiet', '--depth', '1', pathToFileURL(full()).href, 'shallow');
    expect(() => buildNumber(join(folder, 'shallow'))).toThrow(/this clone is shallow/);
  });

  it('fails outside a git repository', () => {
    // Stops git from finding a repository above the temporary folder.
    vi.stubEnv('GIT_CEILING_DIRECTORIES', folder);
    const plain = mkdtempSync(join(folder, 'plain-'));
    expect(() => buildNumber(plain)).toThrow(/No build number: "git rev-parse/);
  });

  it('fails without git', () => {
    vi.stubEnv('PATH', '');
    expect(() => buildNumber(full())).toThrow(/No build number: .*ENOENT/s);
  });
});
