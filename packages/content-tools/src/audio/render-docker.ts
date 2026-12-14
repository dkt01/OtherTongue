/** The `docker run` arguments of the local render (ADR-0017 section 1, rules 3 and 4). */
import { existsSync, readdirSync, realpathSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';

/** True if `path` is `dir` or is in it. Both are resolved real paths. */
export function within(path: string, dir: string): boolean {
  const rel = relative(dir, path);
  return rel !== '..' && !rel.startsWith(`..${sep}`) && !isAbsolute(rel);
}

/** The real path, also of a folder that does not exist yet: check it before you create it. */
export function realPath(path: string): string {
  const full = resolve(path);
  if (existsSync(full)) return realpathSync(full);
  const parent = dirname(full);
  if (parent === full) throw new Error(`The drive or root of the path does not exist: ${full}`);
  return join(realPath(parent), basename(full));
}

/**
 * A mounted path must not overlap the checkout or another mount, and must not hold the home folder
 * (which has the git and GitHub CLI configuration).
 */
export function checkMounts(paths: Record<string, string>, repo: string, home: string): void {
  const all = Object.entries(paths);
  for (const [name, path] of all) {
    if (path.includes(',')) throw new Error(`The ${name} path must not contain a comma`);
    if (within(resolve(home), path)) throw new Error(`The ${name} path holds the home folder`);
    if (within(path, repo) || within(repo, path))
      throw new Error(`The ${name} path must be outside the checkout`);
    for (const [other, dir] of all)
      if (other !== name && within(path, dir))
        throw new Error(`The ${name} path must be outside the ${other} path`);
  }
}

/**
 * The models folder holds only what the download makes. So it cannot be a folder that holds the
 * git or GitHub CLI configuration.
 */
export function checkModels(models: string): void {
  const other = readdirSync(models, { withFileTypes: true })
    .filter((e) => !e.isDirectory() || !['parler', 'desc', 'asr'].includes(e.name))
    .map((e) => e.name);
  if (other.length)
    throw new Error(
      `The models folder must hold only asr/, desc/ and parler/, not: ${other.join(', ')}`,
    );
}

function bind(source: string, target: string, readonly: boolean): string[] {
  // A comma would add a field to the --mount value.
  if (source.includes(',')) throw new Error(`The host path of ${target} must not contain a comma`);
  return ['--mount', `type=bind,source=${source},target=${target}${readonly ? ',readonly' : ''}`];
}

const hardening = (user: string) => [
  'run',
  '--rm',
  '--read-only',
  '--cap-drop',
  'ALL',
  '--security-opt',
  'no-new-privileges:true',
  '--pids-limit',
  '512',
  '--user',
  user,
  '--tmpfs',
  '/tmp:size=512m,mode=1777',
];

/** The only step with a network. The token file is a read-only mount. */
export const downloadArgs = (
  image: string,
  user: string,
  models: string,
  token: string,
  language: string,
) => [
  ...hardening(user),
  ...bind(models, '/models', false),
  ...bind(token, '/run/secrets/hf_token', true),
  image,
  'download',
  language,
];

/** The host folders of a step with no network. */
export interface Mounts {
  models?: string;
  /** The spike clips and their transcripts, for the check of the ASR conversion. */
  spike?: string;
  /** The masters and renditions of existing entries. */
  input?: string;
  out?: string;
}

/**
 * Each step but the download has no network. Only `out` is writable; `convert` also writes the
 * models folder.
 */
export function offlineArgs(
  image: string,
  user: string,
  command: string[],
  mounts: Mounts,
  env: Record<string, string> = {},
) {
  const { models, spike, input, out } = mounts;
  return [
    ...hardening(user),
    '--network',
    'none',
    '--env',
    'HF_HUB_OFFLINE=1',
    '--env',
    'TRANSFORMERS_OFFLINE=1',
    ...(models ? bind(models, '/models', command[0] !== 'convert') : []),
    ...(spike ? bind(spike, '/spike', true) : []),
    ...(input ? bind(input, '/in', true) : []),
    ...(out ? bind(out, '/out', false) : []),
    ...Object.entries(env).flatMap(([name, value]) => ['--env', `${name}=${value}`]),
    image,
    ...command,
  ];
}
