// A fake deSEC API for infra/acme/test.sh. It holds the policy of the real token: it can read,
// and it can write only the TXT record set at _acme-challenge.app. It publishes the record on
// pebble-challtestsrv, so the ACME test server can look it up.
import { readFileSync } from 'node:fs';
import https from 'node:https';

const TOKEN = 'test-acme-token';
const ZONE = 'othertongue.net';
const SUBNAME = '_acme-challenge.app';
const rrsets = new Map();

async function publish(subname, records) {
  const host = `${subname}.${ZONE}.`;
  const call = (path, body) =>
    fetch(`http://challtestsrv:8055/${path}`, { method: 'POST', body: JSON.stringify(body) });
  await call('clear-txt', { host });
  for (const record of records) await call('set-txt', { host, value: JSON.parse(record) });
}

async function handle(req, body) {
  const url = new URL(req.url, 'https://desec.io');
  if (req.headers.authorization !== `Token ${TOKEN}`) return [401, { detail: 'Invalid token.' }];
  if (url.pathname === '/api/v1/domains/' && req.method === 'GET') {
    return url.searchParams.get('owns_qname')?.endsWith(ZONE)
      ? [200, [{ name: ZONE, minimum_ttl: 3600 }]]
      : [200, []];
  }
  const match = url.pathname.match(
    /^\/api\/v1\/domains\/othertongue\.net\/rrsets\/(?:([^/]+)\/([A-Z]+)\/)?$/,
  );
  if (!match) return [403, { detail: 'Not allowed for this token.' }];
  const payload = body ? JSON.parse(body) : null;
  const subname = match[1] ?? payload?.subname;
  const type = match[2] ?? payload?.type;
  const key = `${subname}/${type}`;
  if (req.method === 'GET') {
    return rrsets.has(key) ? [200, rrsets.get(key)] : [404, { detail: 'Not found.' }];
  }
  if (subname !== SUBNAME || type !== 'TXT') return [403, { detail: 'Not allowed.' }];
  const create = req.method === 'POST' && !match[1];
  const change = req.method === 'PATCH' && match[1];
  if (!create && !change) return [403, { detail: 'Not allowed.' }];
  if (change && !rrsets.has(key)) return [404, { detail: 'Not found.' }];
  const rrset = { ...rrsets.get(key), ...payload, subname, type };
  await publish(subname, rrset.records);
  if (rrset.records.length === 0) {
    rrsets.delete(key);
    return [204];
  }
  rrsets.set(key, rrset);
  return [create ? 201 : 200, rrset];
}

https
  .createServer({ key: readFileSync('/tls/key.pem'), cert: readFileSync('/tls/cert.pem') })
  .on('request', (req, res) => {
    let body = '';
    req.on('data', (chunk) => (body += chunk));
    req.on('end', async () => {
      const [status, reply] = await handle(req, body).catch((error) => [
        500,
        { detail: `${error}` },
      ]);
      console.log(`${req.method} ${req.url} ${status}`);
      res.writeHead(status, { 'Content-Type': 'application/json' });
      res.end(reply ? JSON.stringify(reply) : undefined);
    });
  })
  .listen(443, () => console.log('listening'));
