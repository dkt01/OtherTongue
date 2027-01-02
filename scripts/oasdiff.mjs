// Installs the pinned oasdiff release for the API contract check, and finds it.
// Run it: node scripts/oasdiff.mjs
// It installs one copy for each user, which every checkout uses. No PATH change is necessary.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

// The same version as OASDIFF_VERSION in .github/workflows/ci.yml (scripts/oasdiff.test.mjs).
export const VERSION = '1.42.0';

// From the checksums.txt file of the release. Change them with VERSION.
export const ARCHIVES = {
  'darwin-arm64': [
    'darwin_all',
    '3c07a587a766a391bbf13cae77458ae41d139280f226ea9df02ec49138e644f8',
  ],
  'darwin-x64': ['darwin_all', '3c07a587a766a391bbf13cae77458ae41d139280f226ea9df02ec49138e644f8'],
  'linux-arm64': [
    'linux_arm64',
    '6a61b7ae41de86fd9b2dcf3ef082ac8394fc1a34e26e6ad9f047578f944d0987',
  ],
  'linux-x64': ['linux_amd64', '38e86350eac8a1cb6e0dfe2e87b0fee04ebb44f552e2db693ce7284cbaed9462'],
  'win32-arm64': [
    'windows_arm64',
    '5363763cf74782dd95bf5e725e3f4f9374176e681031cc5f061bca38288c3983',
  ],
  'win32-x64': [
    'windows_amd64',
    'c21ac4963a53db2429740608df996ee97a29db91664b5b5fedccbe06ba8560ac',
  ],
};

const programName = (platform) => (platform === 'win32' ? 'oasdiff.exe' : 'oasdiff');

/** Where the pinned program goes. The version is in the path, so an old copy is not used. */
export const installedPath = (home = homedir(), platform = process.platform) =>
  join(home, '.cache', 'othertongue', 'oasdiff', VERSION, programName(platform));

/** The program to run: the installed pinned copy, or else `oasdiff` from PATH. */
export function oasdiffProgram(home = homedir()) {
  const path = installedPath(home);
  return existsSync(path) ? path : 'oasdiff';
}

/**
 * Downloads the release archive, checks its SHA-256 and installs the program.
 * Returns the path of the program. It does nothing if the program is there.
 */
export async function install({
  home = homedir(),
  platform = process.platform,
  arch = process.arch,
  archives = ARCHIVES,
  download = fetch,
} = {}) {
  const target = installedPath(home, platform);
  if (existsSync(target)) return target;
  const archive = archives[`${platform}-${arch}`];
  if (!archive) throw new Error(`oasdiff has no release for ${platform} ${arch}.`);
  const [name, sha256] = archive;
  const file = `oasdiff_${VERSION}_${name}.tar.gz`;
  const url = `https://github.com/oasdiff/oasdiff/releases/download/v${VERSION}/${file}`;
  const response = await download(url, { signal: AbortSignal.timeout(120_000) });
  if (!response.ok) throw new Error(`Download failed with status ${response.status}: ${url}`);
  const bytes = Buffer.from(await response.arrayBuffer());
  const actual = createHash('sha256').update(bytes).digest('hex');
  if (actual !== sha256) {
    throw new Error(`Wrong SHA-256 for ${file}: ${actual}. Nothing was installed.`);
  }
  const folder = join(target, '..');
  mkdirSync(folder, { recursive: true });
  // Extract beside the target, so that no session sees a half-written program.
  const staging = mkdtempSync(join(folder, 'staging-'));
  try {
    writeFileSync(join(staging, file), bytes);
    // A relative name: GNU tar reads "C:" in a path as the name of a remote host.
    execFileSync('tar', ['-xzf', file, programName(platform)], { cwd: staging });
    renameSync(join(staging, programName(platform)), target);
  } finally {
    rmSync(staging, { recursive: true, force: true });
  }
  return target;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    console.log(`oasdiff ${VERSION}: ${await install()}`);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
