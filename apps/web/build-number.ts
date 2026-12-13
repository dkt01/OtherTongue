// The build number of the app: the number of commits in the history of the built commit
// (ADR-0015 section 4, rule 3). There is no default: a wrong number would let the API accept a
// build that it must refuse, or refuse a good one. Node.js built-in modules only, because
// scripts/release.mjs imports this file too.
import { execFileSync } from 'node:child_process';

/** The build number of the commit that is checked out in `folder`. Throws if it is not sure. */
export function buildNumber(folder: string): string {
  const git = (...args: string[]) => {
    try {
      return execFileSync('git', args, { cwd: folder, encoding: 'utf8', stdio: 'pipe' }).trim();
    } catch (error) {
      const { stderr, message } = error as Error & { stderr?: string };
      throw new Error(
        `No build number: "git ${args.join(' ')}" failed. The web build needs git and a ` +
          `full clone (docs/building.md, "Build number"). ${stderr?.trim() || message}`,
        { cause: error },
      );
    }
  };
  // A shallow clone has only part of the history, so the count would be too low.
  if (git('rev-parse', '--is-shallow-repository') !== 'false') {
    throw new Error(
      'No build number: this clone is shallow. Run "git fetch --unshallow" ' +
        '(docs/building.md, "Build number").',
    );
  }
  return git('rev-list', '--count', 'HEAD');
}
