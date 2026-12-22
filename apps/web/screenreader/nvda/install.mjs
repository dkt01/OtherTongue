// Downloads the portable NVDA that the pinned @guidepup/guidepup expects, and checks its SHA-256.
// It changes no Windows setting and does not install NVDA on the system.
//
// `@guidepup/setup install` does the same, but its optional dependency brings ffmpeg (GPL), which
// only macOS recordings need. So this project does not use that package.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { asset, extracted, folder, nvdaPath, ruleCommand } from './paths.ts';

if (process.platform !== 'win32') throw new Error('NVDA runs on Windows only.');

const { version, repository, asset: file, sha256 } = asset;
if (existsSync(nvdaPath())) {
  console.log(`NVDA ${version} is already in ${extracted}.`);
} else {
  const url = `https://github.com/${repository}/releases/download/${version}/${file}`;
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  const archive = Buffer.from(await response.arrayBuffer());
  const actual = createHash('sha256').update(archive).digest('hex');
  if (actual !== sha256) throw new Error(`${file}: SHA-256 is ${actual}, not ${sha256}.`);
  rmSync(extracted, { recursive: true, force: true });
  mkdirSync(extracted, { recursive: true });
  writeFileSync(join(folder, file), archive);
  // The tar of Windows reads zip files. The GNU tar of Git Bash does not.
  const tar = join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe');
  execFileSync(tar, ['-xf', join(folder, file), '-C', extracted], { stdio: 'inherit' });
  if (!existsSync(nvdaPath())) throw new Error(`${file} holds no nvda.exe.`);
  console.log(`NVDA ${version} is in ${extracted}.`);
}
console.log(`Before the first test, run this in PowerShell as administrator:\n${ruleCommand()}`);
