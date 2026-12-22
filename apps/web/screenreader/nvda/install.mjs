// Downloads the portable NVDA that the pinned @guidepup/guidepup expects, and checks its SHA-256.
// It changes no Windows setting and does not install NVDA on the system.
//
// `@guidepup/setup install` does the same, but its optional dependency brings ffmpeg (GPL), which
// only macOS recordings need. So this project does not use that package.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

if (process.platform !== 'win32') throw new Error('NVDA runs on Windows only.');

// The same folder rules as the library that starts NVDA.
const require = createRequire(import.meta.url);
const library = dirname(require.resolve('@guidepup/guidepup'));
const { resolveCachePath } = require(join(library, 'resolveCachePath.js'));
const { assets } = require(join(library, '..', 'manifest.json')).screenReaders.find(
  (reader) => reader.id === 'nvda',
);
const { version, repository, asset, sha256 } = assets[0];

const folder = join(resolveCachePath(), 'nvda', 'all', version);
const extracted = join(folder, 'extracted');
if (existsSync(join(extracted, 'nvda.exe'))) {
  console.log(`NVDA ${version} is already in ${extracted}.`);
} else {
  const url = `https://github.com/${repository}/releases/download/${version}/${asset}`;
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  const archive = Buffer.from(await response.arrayBuffer());
  const actual = createHash('sha256').update(archive).digest('hex');
  if (actual !== sha256) throw new Error(`${asset}: SHA-256 is ${actual}, not ${sha256}.`);
  rmSync(extracted, { recursive: true, force: true });
  mkdirSync(extracted, { recursive: true });
  writeFileSync(join(folder, asset), archive);
  // The tar of Windows reads zip files. The GNU tar of Git Bash does not.
  const tar = join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe');
  execFileSync(tar, ['-xf', join(folder, asset), '-C', extracted], { stdio: 'inherit' });
  if (!existsSync(join(extracted, 'nvda.exe'))) throw new Error(`${asset} holds no nvda.exe.`);
  console.log(`NVDA ${version} is in ${extracted}.`);
}
