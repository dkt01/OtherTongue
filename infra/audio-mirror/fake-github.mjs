// A fake of the 3 GitHub endpoints that mirror.mjs reads, for mirror.test.mjs and test.sh.
// test.sh also runs it as a script in the container, which has no network:
// `node fake-github.mjs <folder>` mirrors one file from the fake into the folder.
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';
import { mirror } from './mirror.mjs';

export const COMMIT = 'a'.repeat(64); // this repository uses SHA-256 object names
export const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
export const canonical = (value) => `${JSON.stringify(value, null, 2)}\n`;

/** `files`: path to text, on main. `assets`: `<tag>/<name>` to bytes. */
export async function fakeGitHub({ files = {}, assets = {}, truncated = false } = {}) {
  const calls = [];
  const server = createServer((req, res) => {
    calls.push(req.url);
    const url = req.url;
    let body;
    if (url === '/api/commits/main') body = COMMIT;
    else if (url === `/api/git/trees/${COMMIT}?recursive=1`)
      body = JSON.stringify({
        truncated,
        tree: Object.keys(files).map((path) => ({ path, type: 'blob' })),
      });
    else if (url.startsWith(`/raw/${COMMIT}/`)) body = files[url.slice(`/raw/${COMMIT}/`.length)];
    else if (url.startsWith('/releases/')) body = assets[url.slice('/releases/'.length)];
    res.writeHead(body === undefined ? 404 : 200);
    res.end(body);
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  return {
    calls,
    source: { api: `${base}/api`, raw: `${base}/raw`, releases: `${base}/releases` },
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}

/** A stores/ file of ADR-0017 section 2 for these bytes, and its release assets. */
export function release(tag, clips, { replaced_by = null, extension = 'webm' } = {}) {
  const language = tag.split('-')[1];
  const list = clips
    .map((bytes) => ({ name: `${sha256(bytes)}.${extension}`, bytes }))
    .sort((a, b) => (a.name < b.name ? -1 : 1));
  return {
    path: `content/audio/${language}/stores/${tag}.json`,
    text: canonical({
      tag,
      language_id: language,
      replaced_by,
      assets: list.map(({ name, bytes }) => ({
        name,
        sha256: name.slice(0, 64),
        bytes: bytes.length,
      })),
    }),
    assets: Object.fromEntries(list.map(({ name, bytes }) => [`${tag}/${name}`, bytes])),
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const store = release('audio-te-20260101-1', [Buffer.from('one test clip')]);
  const fake = await fakeGitHub({ files: { [store.path]: store.text }, assets: store.assets });
  process.exitCode = (await mirror(process.argv[2], fake.source)) ? 0 : 1;
  await fake.close();
}
