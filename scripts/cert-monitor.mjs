// The outside certificate monitor of ADR-0005 section 4 and ADR-0013 section 1. It runs on a GitHub
// runner (.github/workflows/cert-monitor.yml). A failed run tells the owner.
//
//   node scripts/cert-monitor.mjs ct <state-file>   fail on each certificate not seen before
//   node scripts/cert-monitor.mjs expiry            fail when the served certificate is near its end
//
// Steps: docs/operations.md, "Certificate monitor". The log of a run is public, so print no error
// message of a connection: it can hold the IP address of the host.
import { readFileSync, writeFileSync } from 'node:fs';
import { connect } from 'node:tls';
import { fileURLToPath } from 'node:url';

const DOMAIN = 'othertongue.net';
const HOST = 'app.othertongue.net';
const ALERT_DAYS = 14;

const API = 'https://api.certspotter.com/v1/issuances';
const MAX_PAGES = 100;
const DAY = 24 * 60 * 60 * 1000;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Certificate fields come from other parties. Keep them out of the workflow commands of the log.
const clean = (value) => String(value ?? '?').replace(/[^\w .*'=,:-]/g, '?');

async function getPage(url, { fetchFn, apiKey, wait }) {
  const headers = apiKey ? { authorization: `Bearer ${apiKey}` } : {};
  for (let attempt = 1; ; attempt++) {
    let status = 'no answer';
    let retrySeconds = 30;
    let retryable = true;
    try {
      const res = await fetchFn(url, { headers, signal: AbortSignal.timeout(60_000) });
      if (res.ok) return await res.json();
      status = `HTTP ${res.status}`;
      retrySeconds = Number(res.headers.get('retry-after')) || retrySeconds;
      retryable = res.status === 429 || res.status >= 500;
    } catch {
      // A network error or a body that is not JSON. Try again.
    }
    // A long Retry-After means that the hourly limit is used up. Do not wait for it.
    if (!retryable || attempt >= 3 || retrySeconds > 120) {
      throw new Error(`the certificate search failed: ${status}`);
    }
    await wait(retrySeconds * 1000);
  }
}

export async function listIssuances({ fetchFn = fetch, apiKey, wait = sleep } = {}) {
  const all = [];
  let last = '';
  for (let page = 0; page < MAX_PAGES; page++) {
    const query = new URLSearchParams([
      ['domain', DOMAIN],
      ['include_subdomains', 'true'],
      ['expand', 'dns_names'],
      ['expand', 'issuer'],
    ]);
    if (last) query.set('after', last);
    const items = await getPage(`${API}?${query}`, { fetchFn, apiKey, wait });
    if (!Array.isArray(items) || items.some((item) => typeof item?.id !== 'string')) {
      throw new Error('the certificate search gave an answer in an unknown format');
    }
    if (items.length === 0) return all;
    all.push(...items);
    last = items.at(-1).id;
  }
  throw new Error('the certificate search gave too many pages');
}

function readSeen(path) {
  try {
    const { seen } = JSON.parse(readFileSync(path, 'utf8'));
    return Array.isArray(seen) ? seen : [];
  } catch {
    // No state: each certificate is new. That gives too many alerts, never too few.
    return [];
  }
}

export async function checkLog(statePath, { log = console.log, ...options } = {}) {
  const issuances = await listIssuances(options);
  // The app host has a certificate, so an empty list means that the search is wrong.
  if (issuances.length === 0) {
    log(`FAIL: the certificate search shows no certificate for ${DOMAIN}.`);
    return false;
  }
  const seen = new Set(readSeen(statePath));
  const fresh = issuances.filter((item) => !seen.has(item.id));
  for (const item of issuances) seen.add(item.id);
  writeFileSync(statePath, JSON.stringify({ seen: [...seen] }));
  if (fresh.length === 0) {
    log(`OK: no new certificate for ${DOMAIN} (${issuances.length} known).`);
    return true;
  }
  log(`ALERT: ${fresh.length} new certificate(s) for ${DOMAIN}. Check that you expect each one.`);
  for (const item of fresh) {
    log(
      `- names ${clean(item.dns_names?.join(' '))}; issuer ${clean(item.issuer?.name)}; ` +
        `valid ${clean(item.not_before)} to ${clean(item.not_after)}; SHA-256 ${clean(item.cert_sha256)}`,
    );
  }
  return false;
}

// Reads the end date of the certificate that HOST serves. Rejects with a short error code only.
export function servedEnd({ host = HOST, port = 443, ca } = {}) {
  return new Promise((resolve, reject) => {
    const socket = connect({ host, port, servername: host, family: 4, ca });
    const fail = (code) => {
      socket.destroy();
      reject(new Error(code));
    };
    socket.setTimeout(20_000, () => fail('TIMEOUT'));
    socket.once('error', (error) => fail(clean(error.code ?? 'ERROR')));
    socket.once('secureConnect', () => {
      const end = Date.parse(socket.getPeerCertificate().valid_to);
      socket.end();
      if (Number.isNaN(end)) fail('NO_END_DATE');
      else resolve(end);
    });
  });
}

export async function checkExpiry({
  read = servedEnd,
  now = Date.now,
  wait = sleep,
  log = console.log,
} = {}) {
  let end;
  for (let attempt = 1; end === undefined; attempt++) {
    try {
      end = await read();
    } catch (error) {
      if (attempt >= 3) {
        log(`FAIL: no valid certificate from ${HOST}: ${clean(error.message)}.`);
        return false;
      }
      await wait(60_000);
    }
  }
  const days = Math.floor((end - now()) / DAY);
  const date = new Date(end).toISOString().slice(0, 10);
  if (days <= ALERT_DAYS) {
    log(`ALERT: the certificate of ${HOST} ends on ${date}, in ${days} day(s).`);
    return false;
  }
  log(`OK: the certificate of ${HOST} ends on ${date}, in ${days} days.`);
  return true;
}

async function main([command, statePath]) {
  if (command === 'ct' && statePath) {
    return checkLog(statePath, { apiKey: process.env.CERTSPOTTER_API_KEY });
  }
  if (command === 'expiry') return checkExpiry();
  console.error('usage: node scripts/cert-monitor.mjs ct <state-file> | expiry');
  return false;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    process.exitCode = (await main(process.argv.slice(2))) ? 0 : 1;
  } catch (error) {
    console.log(`FAIL: ${clean(error.message)}`);
    process.exitCode = 1;
  }
}
