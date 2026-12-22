import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { X509Certificate } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { createServer as createTlsServer } from 'node:tls';

import { checkExpiry, checkLog, listIssuances, servedEnd } from './cert-monitor.mjs';

const dir = mkdtempSync(join(tmpdir(), 'cert-monitor-'));
after(() => rmSync(dir, { recursive: true, force: true }));

const DAY = 24 * 60 * 60 * 1000;
const noWait = async () => {};

const cert = (id, names = ['app.othertongue.net']) => ({
  id,
  dns_names: names,
  issuer: { name: "C=US, O=Let's Encrypt, CN=YE1" },
});

// A search API that gives `pages` in turn, then an empty page.
function api(pages) {
  const urls = [];
  const fetchFn = async (url) => {
    urls.push(new URL(url));
    const lastId = new URL(url).searchParams.get('after');
    const next = lastId ? pages.findIndex((p) => p.at(-1).id === lastId) + 1 : 0;
    return new Response(JSON.stringify(pages[next] ?? []));
  };
  return { fetchFn, urls };
}

async function run(statePath, options) {
  const lines = [];
  const ok = await checkLog(statePath, { log: (line) => lines.push(line), ...options });
  return { ok, text: lines.join('\n') };
}

test('reads each page of the search', async () => {
  const { fetchFn, urls } = api([[cert('1'), cert('2')], [cert('3')]]);
  const items = await listIssuances({ fetchFn });
  assert.deepEqual(
    items.map((i) => i.id),
    ['1', '2', '3'],
  );
  assert.equal(urls[0].searchParams.get('include_subdomains'), 'true');
  assert.equal(urls[0].searchParams.get('domain'), 'othertongue.net');
  assert.equal(urls.at(-1).searchParams.get('after'), '3');
});

test('alerts once for each new certificate', async () => {
  const state = join(dir, 'state.json');
  const first = await run(state, api([[cert('1')]]));
  assert.equal(first.ok, false);
  assert.match(first.text, /ALERT: 1 new .*\n- names app\.othertongue\.net/);

  assert.equal((await run(state, api([[cert('1')]]))).ok, true);

  const third = await run(state, api([[cert('1'), cert('2', ['evil.othertongue.net'])]]));
  assert.equal(third.ok, false);
  assert.match(third.text, /evil\.othertongue\.net/);
  assert.doesNotMatch(third.text, /names app\./);
  assert.deepEqual(JSON.parse(readFileSync(state, 'utf8')).seen, ['1', '2']);
});

test('keeps certificate fields out of the workflow commands', async () => {
  const bad = cert('1', ['a\n::stop-commands::x']);
  const { text } = await run(join(dir, 'inject.json'), api([[bad]]));
  assert.doesNotMatch(text, /^::/m);
});

test('fails on an empty answer and does not write the state', async () => {
  const state = join(dir, 'empty.json');
  assert.equal((await run(state, api([]))).ok, false);
  assert.throws(() => readFileSync(state));
});

test('tries again on a rate limit, then fails', async () => {
  let calls = 0;
  const fetchFn = async () => {
    calls++;
    return new Response('', { status: 429, headers: { 'retry-after': '1' } });
  };
  await assert.rejects(listIssuances({ fetchFn, wait: noWait }), /HTTP 429/);
  assert.equal(calls, 3);
});

test('does not try again on a bad key, and sends the key', async () => {
  let calls = 0;
  const fetchFn = async (url, { headers }) => {
    calls++;
    assert.equal(headers.authorization, 'Bearer k');
    return new Response('', { status: 401 });
  };
  await assert.rejects(listIssuances({ fetchFn, apiKey: 'k', wait: noWait }), /HTTP 401/);
  assert.equal(calls, 1);
});

test('rejects an answer in an unknown format', async () => {
  const fetchFn = async () => new Response('{"code":"x"}');
  await assert.rejects(listIssuances({ fetchFn }), /unknown format/);
});

test('alerts at 14 days or fewer', async () => {
  const at = (days) =>
    checkExpiry({ read: async () => days * DAY + 1000, now: () => 0, log: () => {} });
  assert.equal(await at(15), true);
  assert.equal(await at(14), false);
  assert.equal(await at(-1), false);
});

const listen = (server) => new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));

test('reads the end date of a trusted certificate only', async (t) => {
  const keyPath = join(dir, 'key.pem');
  const certPath = join(dir, 'cert.pem');
  const args =
    'req -x509 -newkey ec -pkeyopt ec_paramgen_curve:prime256v1 -nodes -days 30 ' +
    '-subj /CN=localhost -addext subjectAltName=DNS:localhost';
  execFileSync('openssl', [...args.split(' '), '-keyout', keyPath, '-out', certPath], {
    stdio: 'ignore',
  });
  const pem = readFileSync(certPath);
  const server = createTlsServer({ key: readFileSync(keyPath), cert: pem }, (socket) => {
    socket.on('error', () => {});
    socket.end();
  });
  server.on('tlsClientError', () => {});
  await listen(server);
  t.after(() => server.close());
  const options = { host: 'localhost', port: server.address().port };

  const end = await servedEnd({ ...options, ca: pem });
  assert.equal(end, Date.parse(new X509Certificate(pem).validTo));
  await assert.rejects(servedEnd(options), /^Error: DEPTH_ZERO_SELF_SIGNED_CERT$/);
});

test('reports only an error code when the host does not answer', async () => {
  // A closed port: the message of the connection error holds the address.
  const server = createServer();
  await listen(server);
  const { port } = server.address();
  await new Promise((resolve) => server.close(resolve));
  const lines = [];
  const ok = await checkExpiry({
    read: () => servedEnd({ host: 'localhost', port }),
    wait: noWait,
    log: (line) => lines.push(line),
  });
  assert.equal(ok, false);
  const text = lines.join('\n');
  assert.match(text, /ECONNREFUSED\./);
  assert.doesNotMatch(text, /127\.0\.0\.1|::1/);
});
