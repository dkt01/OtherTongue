// Host mirror of the audio releases (ADR-0017 section 6). No dependencies and no credentials.
//   node mirror.mjs <folder>          copy every asset of every live stores/ file on main
//   node mirror.mjs --check <folder>  no network: every file in the folder matches its name
// It never deletes a mirrored file, only its own temporary files. Steps: docs/deploy.md, "Audio mirror".
import { createHash, randomUUID } from 'node:crypto';
import { realpathSync } from 'node:fs';
import { lstat, open, readdir, readFile, rename, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

// Not a setting: only the tests pass another source, as an argument of mirror().
const GITHUB = {
  api: 'https://api.github.com/repos/dkt01/OtherTongue',
  raw: 'https://raw.githubusercontent.com/dkt01/OtherTongue',
  releases: 'https://github.com/dkt01/OtherTongue/releases/download',
};
const MAX_BYTES = 20 * 1024 * 1024; // of one asset or one stores/ file
const MAX_TREE_BYTES = 50 * 1024 * 1024;
const NAME = /^([a-f0-9]{64})\.(flac|webm)$/;
const HEX = /^[a-f0-9]{64}$/;
const TAG = /^audio-[a-z]{2,3}-[0-9]{8}-[0-9]{1,3}$/;
const PARTIAL = '.partial-';

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

/** The body of a URL. Stops when it is longer than `max` bytes. */
async function get(url, max, accept = '*/*') {
  const res = await fetch(url, {
    headers: { accept, 'user-agent': 'othertongue-audio-mirror' },
    signal: AbortSignal.timeout(300_000),
  });
  if (!res.ok) {
    await res.body?.cancel();
    throw new Error(`HTTP ${res.status} from ${url}`);
  }
  const chunks = [];
  let length = 0;
  for await (const chunk of res.body) {
    length += chunk.length;
    if (length > max) throw new Error(`more than ${max} bytes from ${url}`);
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

/** A content file at one commit, in the canonical form of ADR-0009 section 3, rule 3. */
async function readJson(source, commit, path) {
  const text = (await get(`${source.raw}/${commit}/${path}`, MAX_BYTES)).toString('utf8');
  const data = JSON.parse(text);
  if (`${JSON.stringify(data, null, 2)}\n` !== text) throw new Error('not in the canonical form');
  return data;
}

/** The commit of main and the paths of its files. 2 calls of the REST API (limit: 60 each hour). */
async function listMain(source) {
  const commit = (await get(`${source.api}/commits/main`, 100, 'application/vnd.github.sha'))
    .toString('utf8')
    .trim();
  if (!/^([a-f0-9]{40}|[a-f0-9]{64})$/.test(commit))
    throw new Error('GitHub gave no commit SHA for main');
  const url = `${source.api}/git/trees/${commit}?recursive=1`;
  const { tree, truncated } = JSON.parse(
    await get(url, MAX_TREE_BYTES, 'application/vnd.github+json'),
  );
  // ponytail: one listing of the whole repository. If GitHub cuts it, walk content/audio instead.
  if (truncated !== false || !Array.isArray(tree))
    throw new Error('the file list of main is not complete');
  return { commit, paths: tree.filter((e) => e.type !== 'tree').map((e) => e.path) };
}

/** The SHA-256 values of every takedown list. A bad list throws, and then nothing is copied. */
async function readTakedowns(source, commit, paths) {
  const taken = new Set();
  for (const path of paths) {
    const language = /^content\/audio\/([^/]+)\/takedowns\.json$/.exec(path)?.[1];
    if (language === undefined) continue;
    try {
      const data = await readJson(source, commit, path);
      const list = data?.takedowns;
      if (
        Object.keys(data).join() !== 'language_id,takedowns' ||
        data.language_id !== language ||
        !Array.isArray(list) ||
        !list.every((v, i) => typeof v === 'string' && HEX.test(v) && (i === 0 || list[i - 1] <= v))
      )
        throw new Error('not a takedown list of this language');
      for (const value of list) taken.add(value);
    } catch (error) {
      throw new Error(`${path}: ${error.message}`, { cause: error });
    }
  }
  return taken;
}

/** The assets of one stores/ file, or none if another release replaced it. */
async function readStore(source, commit, path) {
  const match = /^content\/audio\/([a-z]{2,3})\/stores\/(audio-\1-[0-9]{8}-[0-9]{1,3})\.json$/.exec(
    path,
  );
  if (!match) throw new Error('the file name is not a release tag of this language');
  const [, language, tag] = match;
  const store = await readJson(source, commit, path);
  const replaced = store?.replaced_by;
  if (
    store?.tag !== tag ||
    store.language_id !== language ||
    !(replaced === null || (typeof replaced === 'string' && TAG.test(replaced))) ||
    !Array.isArray(store.assets)
  )
    throw new Error('bad tag, language_id, replaced_by or assets');
  return replaced === null ? store.assets.map((asset) => ({ tag, asset })) : [];
}

/** The information of a path, or null if nothing is there. A link is not followed. */
const info = (path) =>
  lstat(path).catch((error) => {
    if (error.code === 'ENOENT') return null;
    throw error;
  });

const matches = async (path, stat, hash) =>
  stat.isFile() && stat.size <= MAX_BYTES && sha256(await readFile(path)) === hash;

/** Write the bytes beside the target and rename, so a file with a final name is always complete. */
async function save(dir, name, bytes) {
  const partial = join(dir, `${PARTIAL}${randomUUID()}`);
  try {
    const file = await open(partial, 'wx');
    try {
      await file.writeFile(bytes);
      await file.chmod(0o644); // the files are public, and other services read them
      await file.sync();
    } finally {
      await file.close();
    }
    await rename(partial, join(dir, name));
  } finally {
    await rm(partial, { force: true });
  }
}

/** Copy one asset of a live stores/ file into `dir`. Returns true if it downloaded the file. */
async function copy(source, dir, tag, asset) {
  const { name, sha256: hash, bytes } = asset ?? {};
  // All checks come before the first use of a value in a path or a URL.
  if (
    typeof name !== 'string' ||
    NAME.exec(name)?.[1] !== hash ||
    !Number.isInteger(bytes) ||
    bytes < 1 ||
    bytes > MAX_BYTES
  )
    throw new Error(`${tag}: bad asset ${JSON.stringify(asset)}`);
  const path = join(dir, name);
  const stat = await info(path);
  if (stat && stat.size === bytes && (await matches(path, stat, hash))) return false;
  const data = await get(`${source.releases}/${tag}/${name}`, bytes);
  if (data.length !== bytes || sha256(data) !== hash)
    throw new Error(`${tag}/${name}: the download does not match its size and SHA-256`);
  await save(dir, name, data);
  return true;
}

/** Copy the audio releases into `dir`. Returns true if no problem remains. */
export async function mirror(dir, source = GITHUB, log = console.log) {
  for (const name of await readdir(dir)) {
    if (name.startsWith(PARTIAL)) await rm(join(dir, name), { force: true });
  }
  const { commit, paths } = await listMain(source);
  const taken = await readTakedowns(source, commit, paths);
  let errors = 0;
  let files = 0;
  let downloaded = 0;
  const fail = (message) => {
    errors += 1;
    log(`error: ${message}`);
  };
  const reason = (error) => [error.message, error.cause?.message].filter(Boolean).join(': ');

  for (const path of paths.filter((p) => /^content\/audio\/[^/]+\/stores\//.test(p))) {
    let assets = [];
    try {
      assets = await readStore(source, commit, path);
    } catch (error) {
      fail(`${path}: ${reason(error)}`);
    }
    for (const { tag, asset } of assets) {
      if (taken.has(asset?.sha256)) {
        log(`taken down, not copied: ${asset.sha256}`);
        continue;
      }
      try {
        if (await copy(source, dir, tag, asset)) downloaded += 1;
        files += 1;
      } catch (error) {
        fail(reason(error));
      }
    }
  }
  for (const hash of taken) {
    for (const name of [`${hash}.flac`, `${hash}.webm`]) {
      if (await info(join(dir, name))) fail(`${name} is taken down. Delete it by hand.`);
    }
  }
  log(`main ${commit}: ${files} files in place, ${downloaded} downloaded, ${errors} errors`);
  return errors === 0;
}

/** No network. True if `dir` holds at least one file and each one matches its name. */
export async function check(dir, log = console.log) {
  const names = await readdir(dir);
  let bad = 0;
  for (const name of names) {
    const hash = NAME.exec(name)?.[1];
    const path = join(dir, name);
    if (hash && (await matches(path, await lstat(path), hash))) continue;
    bad += 1;
    log(`error: ${name}: not a file that matches its name`);
  }
  log(`checked ${names.length} files, ${bad} bad`);
  return names.length > 0 && bad === 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  const args = process.argv.slice(2);
  const checking = args[0] === '--check';
  const [dir, extra] = checking ? args.slice(1) : args;
  if (!dir || dir.startsWith('-') || extra !== undefined) {
    console.error('usage: node mirror.mjs [--check] <folder>');
    process.exitCode = 2;
  } else {
    try {
      process.exitCode = (await (checking ? check(dir) : mirror(dir))) ? 0 : 1;
    } catch (error) {
      console.error(`error: ${[error.message, error.cause?.message].filter(Boolean).join(': ')}`);
      process.exitCode = 1;
    }
  }
}
