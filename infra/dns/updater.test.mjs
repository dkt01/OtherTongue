// Tests for infra/dns/update.sh against a fake deSEC API and a fake address finder.
// Run: node --test infra/dns/
// Needs sh and curl on the PATH (Git Bash on Windows).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), 'update.sh');
const GOOD = 'good_token-123';
// Documentation-only addresses (RFC 5737, RFC 3849).
const V4 = '192.0.2.10';
const V4_NEW = '192.0.2.11';
const V6 = '2001:db8::10';

// A fake deSEC API with a store of rrsets. It records each request.
function startFake({ records = {}, ip4 = V4, ip6 = V6 } = {}) {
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
      resolve({ base, calls, store, close: () => server.close() });
    }),
  );
}

function run(fake, { token = GOOD, env = {} } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'ot-dns-'));
  const tokenFile = join(dir, 'token');
  writeFileSync(tokenFile, `${token}\n`);
  return new Promise((resolve) => {
    const child = spawn('sh', [SCRIPT], {
      env: {
        PATH: process.env.PATH,
        OT_DNS_API: `${fake.base}/api/v1`,
        OT_DNS_IP4_URL: `${fake.base}/ip4`,
        OT_DNS_IP6_URL: `${fake.base}/ip6`,
        OT_DNS_TOKEN_FILE: tokenFile,
        OT_DNS_INTERVAL: '0',
        OT_DNS_BACKOFF_BASE: '0',
        OT_DNS_MAX_CYCLES: '1',
        ...env,
      },
    });
    let out = '';
    child.stdout.on('data', (c) => (out += c));
    child.stderr.on('data', (c) => (out += c));
    child.on('close', (code) => {
      rmSync(dir, { recursive: true, force: true });
      resolve({ code, out });
    });
  });
}

const writes = (fake) => fake.calls.filter((c) => c.method !== 'GET');

test('creates the A record when it does not exist', async () => {
  const fake = await startFake();
  const r = await run(fake);
  fake.close();
  assert.equal(r.code, 0, r.out);
  assert.equal(fake.store['app/A'], V4);
  assert.equal(writes(fake).length, 1);
});

test('writes nothing when the address has not changed', async () => {
  const fake = await startFake({ records: { 'app/A': V4 } });
  const r = await run(fake, { env: { OT_DNS_MAX_CYCLES: '3' } });
  fake.close();
  assert.equal(r.code, 0, r.out);
  assert.equal(writes(fake).length, 0);
  assert.match(r.out, /A record is current/);
});

test('writes only when the address changes', async () => {
  const fake = await startFake({ records: { 'app/A': V4 }, ip4: V4_NEW });
  const r = await run(fake);
  fake.close();
  assert.equal(r.code, 0, r.out);
  assert.equal(fake.store['app/A'], V4_NEW);
  assert.equal(writes(fake).length, 1);
  assert.equal(writes(fake)[0].method, 'PATCH');
});

test('touches only the app records', async () => {
  const fake = await startFake({ ip4: V4_NEW });
  await run(fake, { env: { OT_DNS_IPV6: '1' } });
  fake.close();
  assert.ok(fake.calls.length > 0);
  for (const c of fake.calls) {
    const url = c.url.replace('/api/v1/domains/othertongue.net/rrsets/', '');
    assert.ok(url === '' || /^app\/(A|AAAA)\/$/.test(url), `unexpected URL ${c.url}`);
    if (c.method === 'POST') assert.match(c.body, /"subname":"app"/);
  }
  assert.equal(fake.store['app/AAAA'], V6);
});

test('skips AAAA unless OT_DNS_IPV6=1', async () => {
  const fake = await startFake();
  await run(fake);
  fake.close();
  assert.equal(fake.store['app/AAAA'], undefined);
});

test('a wrong token logs no secret, fails and backs off', async () => {
  const fake = await startFake();
  const bad = 'wrong_secret_value_999';
  const r = await run(fake, {
    token: bad,
    env: { OT_DNS_MAX_CYCLES: '4', OT_DNS_BACKOFF_BASE: '1', OT_DNS_BACKOFF_MAX: '4' },
  });
  fake.close();
  assert.notEqual(r.code, 0);
  assert.match(r.out, /refused the token \(HTTP 401\)/);
  assert.ok(!r.out.includes(bad), 'the log must not hold the token');
  assert.ok(!r.out.includes(GOOD));
  // Back-off doubles, then stops at the maximum: 1, 2, 4, 4.
  const waits = [...r.out.matchAll(/retry in (\d+)s/g)].map((m) => Number(m[1]));
  assert.deepEqual(waits, [1, 2, 4, 4]);
  assert.equal(writes(fake).length, 0);
});

test('a bad address from the finder is rejected', async () => {
  const fake = await startFake({ ip4: '<html>error</html>' });
  const r = await run(fake);
  fake.close();
  assert.notEqual(r.code, 0);
  assert.equal(fake.calls.length, 0);
  assert.match(r.out, /cannot find the public A address/);
});

test('an unreachable API is an error with back-off, not a crash', async () => {
  const fake = await startFake();
  fake.close();
  const r = await run(fake);
  assert.notEqual(r.code, 0);
  assert.match(r.out, /retry in/);
});

test('refuses to start without a readable token file', async () => {
  const fake = await startFake();
  const r = await run(fake, { env: { OT_DNS_TOKEN_FILE: '/nonexistent/token' } });
  fake.close();
  assert.equal(r.code, 2);
  assert.match(r.out, /OT_DNS_TOKEN_FILE/);
});
