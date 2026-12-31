// The fake deSEC API and address finder, and the run of update.sh. This is not a test file.
// Needs sh and curl on the PATH (Git Bash on Windows).
// The addresses below are well-known public service addresses, used only as test data.
import { after } from 'node:test';
import http from 'node:http';
import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

export const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), 'update.sh');
export const GOOD = 'good_token-123';
export const V4 = '1.1.1.1';
export const V4_NEW = '9.9.9.9';
export const V6 = '2606:4700::1111';
export const V6_NEW = '2620:fe::fe';

// Each fake server is closed after the last test in this file ends, also when a test failed
// before its own close call. An open server keeps the test process alive, so the run stalls.
const fakes = new Set();
after(() => {
  for (const f of fakes) f.close();
});

// A fake deSEC API with a store of rrsets. It records each request.
export function startFake({ records = {}, ip4 = V4, ip6 = V6, status = {} } = {}) {
  const calls = [];
  const store = { ...records };
  const server = http.createServer((req, res) => {
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => {
      if (req.url === '/ip4') return void res.end(`${ip4}\n`);
      if (req.url === '/ip6') return void res.end(`${ip6}\n`);
      calls.push({ method: req.method, url: req.url, body, auth: req.headers.authorization });
      const send = (code, obj = {}) => {
        res.writeHead(code, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(obj));
      };
      if (req.headers.authorization !== `Token ${GOOD}`)
        return send(401, { detail: 'Invalid token.' });
      // status: force a code for a method, for example { GET: 500 }.
      if (status[req.method]) return send(status[req.method]);
      const m = req.url.match(
        /^\/api\/v1\/domains\/othertongue\.net\/rrsets\/(?:([^/]+)\/([A-Z]+)\/)?$/,
      );
      if (!m) return send(404);
      if (req.method === 'GET' || req.method === 'PATCH') {
        const key = `${m[1]}/${m[2]}`;
        if (!(key in store)) return send(404);
        if (req.method === 'PATCH') store[key] = JSON.parse(body).records[0];
        return send(200, { subname: m[1], type: m[2], records: [store[key]] });
      }
      if (req.method === 'POST') {
        const j = JSON.parse(body);
        store[`${j.subname}/${j.type}`] = j.records[0];
        return send(201, j);
      }
      return send(405);
    });
  });
  return new Promise((resolve) =>
    server.listen(0, '127.0.0.1', () => {
      const base = `http://127.0.0.1:${server.address().port}`;
      const fake = {
        base,
        calls,
        store,
        close: () => {
          server.close();
          server.closeAllConnections();
        },
      };
      fakes.add(fake);
      resolve(fake);
    }),
  );
}

// A run that does not end within 60 s fails its test. It does not stall the other tests.
// A normal run takes a few seconds. The limit leaves room for a slow Windows machine.
const RUN_LIMIT_MS = 60_000;

// Stop the child and everything it started. On Windows, "sh" can resolve to
// "Git\bin\sh.exe". That file only starts "Git\usr\bin\bash.exe". child.kill() ends the
// starter and leaves bash running with the pipes open, so the test process never ends.
// taskkill /T ends the whole tree. Do nothing if the child has ended: Windows can give
// its pid to another program.
export function killTree(child) {
  if (child.pid === undefined || child.exitCode !== null || child.signalCode !== null) return;
  if (process.platform === 'win32') {
    spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
  } else {
    child.kill('SIGKILL');
  }
}

export function run(fake, { token = GOOD, env = {} } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'ot-dns-'));
  const tokenFile = join(dir, 'token');
  writeFileSync(tokenFile, `${token}\n`);
  return new Promise((resolve, reject) => {
    const child = spawn('sh', [SCRIPT], {
      env: {
        PATH: process.env.PATH,
        OT_DNS_API: `${fake.base}/api/v1`,
        OT_DNS_IP4_URL: `${fake.base}/ip4`,
        OT_DNS_IP6_URL: `${fake.base}/ip6`,
        OT_DNS_UPDATER_TOKEN_FILE: tokenFile,
        OT_DNS_TEST_MODE: '1',
        OT_DNS_SLEEP_CMD: 'true', // no real waiting
        OT_DNS_INTERVAL: '300',
        OT_DNS_BACKOFF_BASE: '30',
        OT_DNS_MAX_CYCLES: '1',
        ...env,
      },
    });
    let out = '';
    child.stdout.on('data', (c) => (out += c));
    child.stderr.on('data', (c) => (out += c));
    const timer = setTimeout(() => {
      killTree(child);
      child.stdout.destroy();
      child.stderr.destroy();
      child.unref(); // If taskkill failed, the child must not keep this process alive.
      rmSync(dir, { recursive: true, force: true });
      reject(
        new Error(`update.sh did not end in ${RUN_LIMIT_MS / 1000} s. Output so far:\n${out}`),
      );
    }, RUN_LIMIT_MS);
    child.on('close', (code) => {
      clearTimeout(timer);
      rmSync(dir, { recursive: true, force: true });
      resolve({ code, out });
    });
  });
}

export const writes = (fake) => fake.calls.filter((c) => c.method !== 'GET');
