// Serves the try-out mockup and saves the comments. No dependencies.
//   node design/OtherTongue-5qc4/server.mjs [--port 8765] [--dir <feedback folder>]
import { appendFileSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

function option(name, fallback) {
  const at = process.argv.indexOf(name);
  return at > -1 && process.argv[at + 1] ? process.argv[at + 1] : fallback;
}

const port = Number(option('--port', '8765'));
const folder = resolve(option('--dir', join(homedir(), 'OtherTongue-mockup-feedback')));
const file = join(folder, 'comments.jsonl');
const repo = fileURLToPath(new URL('../../', import.meta.url));

// The repository is public, so a comment must never land in it.
if (
  (folder + '/')
    .replaceAll('\\', '/')
    .toLowerCase()
    .startsWith(repo.replaceAll('\\', '/').toLowerCase())
) {
  console.error('The feedback folder must be outside the repository.');
  process.exit(1);
}

const MAX_BODY = 16 * 1024;
const MAX_FILE = 5 * 1024 * 1024;
const here = (name) => fileURLToPath(new URL(name, import.meta.url));
const fontFolder = '../../apps/web/public/fonts/noto-sans-telugu/';

// The only files that a request can get. A path that is not a key here gets 404, so there is no
// path traversal and no directory listing.
const js = 'text/javascript; charset=utf-8';
const assets = new Map(
  [
    ['/', 'index.html', 'text/html; charset=utf-8'],
    ['/index.html', 'index.html', 'text/html; charset=utf-8'],
    ['/app.css', 'app.css', 'text/css; charset=utf-8'],
    ['/data.js', 'data.js', js],
    ['/core.js', 'core.js', js],
    ['/learner.js', 'learner.js', js],
    ['/lesson.js', 'lesson.js', js],
    ['/dictionary.js', 'dictionary.js', js],
    ['/portal.js', 'portal.js', js],
    ['/main.js', 'main.js', js],
    ['/telugu.woff2', `${fontFolder}NotoSansTelugu-wght-subset.2a725e16.woff2`, 'font/woff2'],
    ['/OFL.txt', `${fontFolder}OFL.txt`, 'text/plain; charset=utf-8'],
  ].map(([path, name, type]) => [path, { file: here(name), type }]),
);

const headers = {
  'Cache-Control': 'no-store',
  'Content-Security-Policy':
    "default-src 'self'; img-src data:; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
};

function send(response, status, body = '', type = 'text/plain; charset=utf-8') {
  response.writeHead(status, {
    ...headers,
    'Content-Type': type,
    'Content-Length': Buffer.byteLength(body),
  });
  response.end(response.req.method === 'HEAD' ? undefined : body);
}

const RATINGS = ['', 'works', 'confusing', 'wrong-telugu'];
const APPS = ['learner', 'portal', 'mockup'];

/** Keeps only the known fields, each with a limit. `null` for a body that does not fit. */
function comment(input) {
  if (!input || typeof input !== 'object') return null;
  const text = (name, max) =>
    typeof input[name] === 'string' && input[name].length <= max ? input[name] : null;
  const record = {
    id: text('id', 64),
    session: text('session', 64),
    app: APPS.includes(input.app) ? input.app : null,
    screen: text('screen', 120),
    screenLabel: text('screenLabel', 200),
    rating: RATINGS.includes(input.rating) ? input.rating : null,
    text: text('text', 4000),
    time: text('time', 40),
  };
  if (Object.values(record).includes(null)) return null;
  if (!record.id || (!record.text.trim() && !record.rating)) return null;
  return record;
}

const saved = new Set();

function save(request, response) {
  // A page of another site cannot send this type without a preflight, which gets no answer here.
  if (!/^application\/json\b/i.test(request.headers['content-type'] ?? '')) {
    return send(response, 415, 'JSON only');
  }
  const chunks = [];
  let size = 0;
  request.on('data', (chunk) => {
    size += chunk.length;
    if (size <= MAX_BODY) chunks.push(chunk);
  });
  request.on('error', () => {});
  request.on('end', () => {
    if (size > MAX_BODY) return send(response, 413, 'Too long');
    let record = null;
    try {
      record = comment(JSON.parse(Buffer.concat(chunks).toString('utf8')));
    } catch {
      // Not JSON: the answer below is 400.
    }
    if (!record) return send(response, 400, 'Not a comment');
    try {
      // The page sends a comment again if it did not see the answer. Do not store it twice.
      if (!saved.has(record.id)) {
        mkdirSync(folder, { recursive: true });
        const before = statSync(file, { throwIfNoEntry: false })?.size ?? 0;
        if (before > MAX_FILE) return send(response, 507, 'The comment file is full');
        const line = JSON.stringify({ ...record, received: new Date().toISOString() });
        appendFileSync(file, `${line}\n`, 'utf8');
        saved.add(record.id);
      }
    } catch (error) {
      console.error('Could not save a comment:', error.code ?? error.message);
      return send(response, 500, 'Could not save');
    }
    send(response, 201, '{"saved":true}', 'application/json');
  });
}

const server = createServer((request, response) => {
  const path = (request.url ?? '').split('?')[0];
  if (request.method === 'POST' && path === '/comments') return save(request, response);
  if (request.method !== 'GET' && request.method !== 'HEAD') return send(response, 405, 'No');
  const asset = assets.get(path);
  if (!asset) return send(response, 404, 'Not found');
  let body;
  try {
    body = readFileSync(asset.file);
  } catch {
    return send(response, 404, 'Not found');
  }
  send(response, 200, body, asset.type);
});

server.requestTimeout = 15_000;
server.headersTimeout = 10_000;
server.on('error', (error) => {
  console.error(
    error.code === 'EADDRINUSE'
      ? `Port ${port} is in use. Pick another one with --port.`
      : error.message,
  );
  process.exit(1);
});
server.listen(port, '0.0.0.0', () => {
  console.log(`Mockup: http://localhost:${port}/`);
  console.log(`From a phone on the same network: http://<this computer's address>:${port}/`);
  console.log(`Comments go to: ${file}`);
  console.log('Stop with Ctrl+C.');
});
