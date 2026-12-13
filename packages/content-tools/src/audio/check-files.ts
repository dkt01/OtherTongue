/** Rule 4.8.7 of ADR-0009 section 4: no audio file outside `spikes/` (decision D1). */
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import type { Report } from '../report.ts';

export const AUDIO_EXTENSIONS = [
  'opus',
  'ogg',
  'oga',
  'flac',
  'wav',
  'mp3',
  'm4a',
  'mp4',
  'aac',
  'webm',
];
const PATTERN = new RegExp(`\\.(${AUDIO_EXTENSIONS.join('|')})$`, 'i');
const SKIP = new Set(['.git', 'node_modules', 'target']);

/** The files of the repository: tracked files, and untracked files that git does not ignore. */
function listFiles(dir: string): string[] {
  try {
    const out = execFileSync(
      'git',
      ['ls-files', '-z', '--cached', '--others', '--exclude-standard'],
      {
        cwd: dir,
        maxBuffer: 256 * 1024 * 1024,
        stdio: ['ignore', 'pipe', 'ignore'],
      },
    );
    return out
      .toString('utf8')
      .split('\0')
      .filter((path) => path !== '' && existsSync(join(dir, path)));
  } catch {
    // Not a git working folder: walk it.
    const walk = (rel: string): string[] =>
      readdirSync(join(dir, rel), { withFileTypes: true }).flatMap((e) =>
        SKIP.has(e.name)
          ? []
          : e.isDirectory()
            ? walk(rel ? `${rel}/${e.name}` : e.name)
            : [rel ? `${rel}/${e.name}` : e.name],
      );
    return walk('');
  }
}

/** Report each file of `dir` that has an audio extension and is not under `spikes/`. */
export function checkNoAudioFiles(dir: string, report: Report): void {
  for (const path of listFiles(dir)) {
    if (PATTERN.test(path) && !path.startsWith('spikes/'))
      report.error(
        path,
        path.split('/').pop() ?? path,
        '',
        'audio files are assets of a release, not files of the repository; remove it (rule 4.8.7)',
      );
  }
}
