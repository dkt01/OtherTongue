// Tests for infra/dns/update.sh against a fake deSEC API and a fake address finder.
// Run: npm run test:infra
// Needs sh and curl on the PATH (Git Bash on Windows).
// The addresses below are well-known public service addresses, used only as test data.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), 'update.sh');
const GOOD = 'good_token-123';
const V4 = '1.1.1.1';
const V4_NEW = '9.9.9.9';
const V6 = '2606:4700::1111';
const V6_NEW = '2620:fe::fe';

// Each fake server is closed after the last test in this file ends, also when a test failed
// before its own close call. An open server keeps the test process alive, so the run stalls.
const fakes = new Set();
after(() => {
  for (const f of fakes) f.close();
});

// A fake deSEC API with a store of rrsets. It records each request.
function startFake({ records = {}, ip4 = V4, ip6 = V6, status = {} } = {}) {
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
function killTree(child) {
  if (child.pid === undefined || child.exitCode !== null || child.signalCode !== null) return;
  if (process.platform === 'win32') {
    spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
  } else {
    child.kill('SIGKILL');
  }
}

function run(fake, { token = GOOD, env = {} } = {}) {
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
  assert.equal([...r.out.matchAll(/A record is current/g)].length, 3);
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
  const waits = [...r.out.matchAll(/retry A in (\d+)s/g)].map((m) => Number(m[1]));
  assert.deepEqual(waits, [1, 2, 4, 4]);
  assert.equal(writes(fake).length, 0);
});

test('a bad address from the finder is rejected', async () => {
  const fake = await startFake({ ip4: '<html>error</html>' });
  const r = await run(fake);
  fake.close();
  assert.notEqual(r.code, 0);
  assert.equal(fake.calls.length, 0);
  assert.match(r.out, /did not return a public address/);
});

test('an unreachable API is an error with back-off, not a crash', async () => {
  const fake = await startFake();
  // Keep the finder up: close only the deSEC side by pointing the API at a dead port.
  const dead = await startFake();
  dead.close();
  const r = await run(fake, { env: { OT_DNS_API: `${dead.base}/api/v1` } });
  fake.close();
  assert.notEqual(r.code, 0);
  assert.match(r.out, /cannot reach deSEC/);
  assert.match(r.out, /retry A in 30s/);
});

test('a deSEC 5xx on read is an error with back-off and no write', async () => {
  const fake = await startFake({ status: { GET: 503 } });
  const r = await run(fake);
  fake.close();
  assert.notEqual(r.code, 0, r.out);
  assert.match(r.out, /read of A failed \(HTTP 503\)/);
  assert.match(r.out, /retry A in 30s/);
  assert.equal(writes(fake).length, 0);
});

test('a 403 on write is reported with no secret', async () => {
  const fake = await startFake({ records: { 'app/A': V4 }, ip4: V4_NEW, status: { PATCH: 403 } });
  const r = await run(fake);
  fake.close();
  assert.notEqual(r.code, 0);
  assert.match(r.out, /refused the token \(HTTP 403\) on write of A/);
  assert.ok(!r.out.includes(GOOD));
  assert.equal(fake.store['app/A'], V4);
});

test('updates the AAAA record when the IPv6 address changes', async () => {
  const fake = await startFake({ records: { 'app/A': V4, 'app/AAAA': V6 }, ip6: V6_NEW });
  const r = await run(fake, { env: { OT_DNS_IPV6: '1' } });
  fake.close();
  assert.equal(r.code, 0, r.out);
  assert.equal(fake.store['app/AAAA'], V6_NEW);
  assert.equal(writes(fake).length, 1);
});

test('an AAAA failure does not delay the A check', async () => {
  const fake = await startFake({ records: { 'app/A': V4 }, ip6: 'fe80::1' });
  const r = await run(fake, { env: { OT_DNS_IPV6: '1', OT_DNS_MAX_CYCLES: '5' } });
  fake.close();
  assert.notEqual(r.code, 0);
  // Virtual clock: A is checked at 0 s and 300 s (interval 300). AAAA fails at 0, 30, 90 and
  // 210 s, and waits 30, 60, 120 and 240 s. AAAA never delays A.
  const waits = [...r.out.matchAll(/retry AAAA in (\d+)s/g)].map((m) => Number(m[1]));
  assert.deepEqual(waits, [30, 60, 120, 240]);
  assert.equal([...r.out.matchAll(/A record is current/g)].length, 2);
});

const BAD4 = [
  '10.1.2.3',
  '172.16.0.1',
  '172.31.255.255',
  '192.168.1.5',
  '127.0.0.1',
  '0.0.0.0',
  '100.64.0.1',
  '100.127.255.254',
  '169.254.1.1',
  '192.0.2.1',
  '192.0.0.9',
  '198.51.100.1',
  '203.0.113.9',
  '198.18.0.1',
  '192.88.99.1',
  '224.0.0.1',
  '255.255.255.255',
  '256.1.1.1',
  '1.2.3',
  '1.2.3.4.5',
  '01.2.3.4',
  '<html>',
  '',
];
for (const bad of BAD4) {
  test(`refuses the IPv4 finder reply "${bad}" and writes nothing`, async () => {
    const fake = await startFake({ ip4: bad });
    const r = await run(fake);
    fake.close();
    assert.notEqual(r.code, 0);
    assert.match(r.out, /did not return a public address/);
    assert.equal(fake.calls.length, 0);
  });
}

for (const good of [
  '3fff:1000::1',
  '2001:200::1',
  '2606:4700:0:0:0:0:0:1111',
  '2a00:1450:4001:81b::200e',
  '2606:4700:1:2:3:4:5::', // 7 groups and "::"
]) {
  test(`accepts the public IPv6 address ${good}`, async () => {
    const fake = await startFake({ records: { 'app/A': V4 }, ip6: good });
    const r = await run(fake, { env: { OT_DNS_IPV6: '1' } });
    fake.close();
    assert.equal(r.code, 0, r.out);
    assert.equal(fake.store['app/AAAA'], good);
  });
}

for (const good of [
  '100.63.255.255',
  '100.128.0.1',
  '172.15.0.1',
  '172.32.0.1',
  '223.255.255.254',
]) {
  test(`accepts the public IPv4 address ${good}`, async () => {
    const fake = await startFake({ ip4: good });
    const r = await run(fake);
    fake.close();
    assert.equal(r.code, 0, r.out);
    assert.equal(fake.store['app/A'], good);
  });
}

for (const bad of [
  'fe80::1',
  '::1',
  'fc00::1',
  'fd12:3456::1',
  '2001:db8::1',
  '2001:0db8::1',
  '::',
  'ff02::1',
  '1.2.3.4',
  'zz::1',
  '3fff::1',
  '3fff:fff::1',
  '2001::1', // 2001::/32 Teredo
  '2001:0::1',
  '2001:1ff::1', // inside 2001::/23
  '2002::1', // 6to4
  '2606:4700::1111::1', // two "::"
  '2606::4700::1',
  '26064:4700::1', // group over 4 digits
  '2606:4700:0:0:0:0:0:0:1', // 9 groups
  '2606:4700:0:0:0:0:0:0:0:1',
  '2606:4700', // too few groups, no "::"
  '2606:4700:1:2:3:4:5', // 7 groups, no "::"
  ':2606:4700::1', // lone colon at the start
  '2606:4700::1:', // lone colon at the end
  '2606:4700:::1',
  '2606:4700:1:2::3:4:5:6', // 8 groups and "::"
  '2606:4700:1:2:3:4:5:6::',
]) {
  test(`refuses the IPv6 finder reply "${bad}" and writes nothing for AAAA`, async () => {
    const fake = await startFake({ records: { 'app/A': V4 }, ip6: bad });
    const r = await run(fake, { env: { OT_DNS_IPV6: '1' } });
    fake.close();
    assert.notEqual(r.code, 0);
    assert.match(r.out, /AAAA finder did not return a public address/);
    assert.equal(writes(fake).length, 0);
    assert.equal(fake.store['app/AAAA'], undefined);
  });
}

test('refuses a plain http URL for a finder that is not loopback', async () => {
  const fake = await startFake();
  const r = await run(fake, { env: { OT_DNS_IP4_URL: 'http://example.invalid/ip' } });
  fake.close();
  assert.notEqual(r.code, 0);
  assert.match(r.out, /must use https/);
  assert.equal(fake.calls.length, 0);
});

test('refuses a plain http URL for the deSEC API that is not loopback', async () => {
  const fake = await startFake();
  const r = await run(fake, { env: { OT_DNS_API: 'http://example.invalid/api/v1' } });
  fake.close();
  assert.notEqual(r.code, 0);
  assert.match(r.out, /must use https/);
});

test('refuses a loopback URL with user info', async () => {
  const fake = await startFake();
  const tricky = await run(fake, {
    env: { OT_DNS_IP4_URL: 'http://127.0.0.1:x@evil.example/ip' },
  });
  assert.notEqual(tricky.code, 0);
  assert.match(tricky.out, /must use https/);
  fake.close();
  assert.equal(fake.calls.length, 0);
});

test('refuses a URL with a line break', async () => {
  const fake = await startFake();
  for (const url of [
    `${fake.base}/ip4\nhttp://evil.example/`,
    `http://evil.example/\n${fake.base}/ip4`,
    'https://example.invalid/\r',
  ]) {
    const r = await run(fake, { env: { OT_DNS_IP4_URL: url } });
    assert.notEqual(r.code, 0, r.out);
    assert.match(r.out, /must use https/);
  }
  fake.close();
  assert.equal(fake.calls.length, 0);
});

test('refuses plain http to 127.0.0.1 outside test mode', { timeout: 20000 }, async (t) => {
  const fake = await startFake();
  const dir = mkdtempSync(join(tmpdir(), 'ot-dns-'));
  const tokenFile = join(dir, 'token');
  writeFileSync(tokenFile, GOOD);
  // Without test mode the script never ends by itself, so stop it after its first retry line.
  const child = spawn('sh', [SCRIPT], {
    env: {
      PATH: process.env.PATH,
      OT_DNS_IP4_URL: `${fake.base}/ip4`,
      OT_DNS_API: `${fake.base}/api/v1`,
      OT_DNS_UPDATER_TOKEN_FILE: tokenFile,
      OT_DNS_BACKOFF_BASE: '1',
      OT_DNS_BACKOFF_MAX: '1',
    },
  });
  t.after(() => {
    killTree(child);
    fake.close();
    rmSync(dir, { recursive: true, force: true });
  });
  let out = '';
  await new Promise((resolve, reject) => {
    child.stdout.on('data', (c) => {
      out += c;
      if (/retry A/.test(out)) resolve();
    });
    // If the script ends before its first retry line, fail at once with its output.
    child.on('close', (code) =>
      reject(new Error(`update.sh ended with code ${code} before a retry line. Output:\n${out}`)),
    );
  });
  assert.match(out, /finder URL for A must use https/);
  assert.equal(fake.calls.length, 0);
});

test('refuses an interval or back-off base of 0 outside test mode', async () => {
  const fake = await startFake();
  for (const env of [{ OT_DNS_INTERVAL: '0' }, { OT_DNS_BACKOFF_BASE: '0' }]) {
    const r = await run(fake, { env: { OT_DNS_TEST_MODE: '0', OT_DNS_MAX_CYCLES: '0', ...env } });
    assert.equal(r.code, 2, r.out);
    assert.match(r.out, /must be at least 1/);
  }
  fake.close();
});

test('refuses a non-numeric setting', async () => {
  const fake = await startFake();
  const r = await run(fake, { env: { OT_DNS_TTL: '3600; id' } });
  fake.close();
  assert.equal(r.code, 2);
  assert.match(r.out, /not a whole number/);
});

test(
  'stops fast on SIGTERM while it waits between checks',
  { skip: process.platform === 'win32', timeout: 10000 },
  async (t) => {
    const fake = await startFake({ records: { 'app/A': V4 } });
    const dir = mkdtempSync(join(tmpdir(), 'ot-dns-'));
    const tokenFile = join(dir, 'token');
    writeFileSync(tokenFile, GOOD);
    const child = spawn('sh', [SCRIPT], {
      detached: true, // own process group, so the cleanup can also kill a left-over sleep
      env: {
        PATH: process.env.PATH,
        OT_DNS_API: `${fake.base}/api/v1`,
        OT_DNS_IP4_URL: `${fake.base}/ip4`,
        OT_DNS_UPDATER_TOKEN_FILE: tokenFile,
        OT_DNS_TEST_MODE: '1', // allows http to the fake; the sleep command stays "sleep"
      },
    });
    t.after(() => {
      try {
        process.kill(-child.pid, 'SIGKILL');
      } catch {
        // The group is gone: this is the normal case.
      }
      fake.close();
      rmSync(dir, { recursive: true, force: true });
    });
    // "close" needs the end of stdout. A sleep that stays behind holds stdout open.
    const closed = new Promise((resolve) => child.on('close', (code) => resolve(code)));
    let out = '';
    // After this line the script is in its 300 s wait.
    await new Promise((resolve) =>
      child.stdout.on('data', (c) => {
        out += c;
        if (/A record is current/.test(out)) resolve();
      }),
    );
    await new Promise((resolve) => setTimeout(resolve, 200)); // let the sleep start
    const started = Date.now();
    child.kill('SIGTERM');
    const code = await closed;
    assert.equal(code, 0);
    assert.ok(Date.now() - started < 10_000);
    assert.match(out, /stopping/);
  },
);

test('refuses to start without a readable token file', async () => {
  const fake = await startFake();
  const r = await run(fake, { env: { OT_DNS_UPDATER_TOKEN_FILE: '/nonexistent/token' } });
  fake.close();
  assert.equal(r.code, 2);
  assert.match(r.out, /OT_DNS_UPDATER_TOKEN_FILE/);
});
