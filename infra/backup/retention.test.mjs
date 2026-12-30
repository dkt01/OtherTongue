// Tests for the retention rule of infra/backup/backup.sh. Run: npm run test:infra
// A separate file from backup.test.mjs, so that a part of a split run stays short.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { name, at, days, DAY, MAX_AGE_DAYS, job } from './backup-job.mjs';

// --- Retention ---

for (const args of [[], ['--prune']]) {
  const mode = args[0] ?? 'backup';
  test(`future dump stops ${mode} mode before any deletion or new dump`, (t) => {
    const dumps = [at('2025-01-01T00:00:00'), at('2026-12-11T12:05:01')];
    const j = job(t, { dumps, now: new Date('2026-12-11T12:00:00Z') });
    const result = j.backup(...args);
    assert.notEqual(result.code, 0);
    assert.match(result.out, /dump othertongue-\S+ has a date more than 5 minutes in the future/);
    assert.deepEqual(j.files(), dumps.sort());
    assert.deepEqual(j.calls(), []);
  });
}

test('accepts a dump exactly 300 seconds ahead', (t) => {
  const dumps = [at('2026-12-10T03:15:00'), at('2026-12-11T12:05:00')];
  const j = job(t, { dumps, now: new Date('2026-12-11T12:00:00Z') });
  const { code, out } = j.backup('--prune');
  assert.equal(code, 0, out);
});

test('accepts a newest dump exactly 183 days old and refuses 184 days', (t) => {
  const now = new Date('2026-12-11T12:00:00Z');
  const ok = job(t, { dumps: [at('2026-06-11T12:00:00')], now });
  assert.equal(ok.backup('--prune').code, 0);
  const bad = job(t, { dumps: [at('2026-06-10T12:00:00')], now });
  const { code, out } = bad.backup('--prune');
  assert.notEqual(code, 0, out);
  assert.match(out, /newest dump is more than 183 days old/);
});

test('keeps 7 daily, 4 weekly and 6 monthly dumps', (t) => {
  const j = job(t, {
    dumps: days('2025-11-01', '2026-12-11'),
    now: new Date('2026-12-11T04:00:00Z'),
  });
  const { code, out } = j.backup('--prune');
  assert.equal(code, 0, out);
  // 2026-12-11 is a Friday. A week runs from Monday to Sunday.
  const older = [
    '2026-12-06', // the last day of each of the 4 weeks: this one, and 3 before it
    '2026-11-29',
    '2026-11-22',
    '2026-11-30', // the last day of each of the 6 months: December, and 5 before it
    '2026-10-31',
    '2026-09-30',
    '2026-08-31',
    '2026-07-31',
  ].map((day) => at(`${day}T03:15:00`));
  const expected = [...days('2026-12-05', '2026-12-11'), ...older]; // 7 days, then the rest
  assert.deepEqual(j.files(), [...new Set(expected)].sort());
});

test('keeps only the newest dump of a day', (t) => {
  const dumps = ['01:00:00', '08:09:08', '23:59:59'].map((time) => at(`2026-12-11T${time}`));
  const j = job(t, { dumps, now: new Date('2026-12-12T00:00:00Z') });
  assert.equal(j.backup('--prune').code, 0);
  assert.deepEqual(j.files(), [dumps[2]]);
});

test('deletes a dump that is more than 183 days old, also when the rule would keep it', (t) => {
  // 183 days before 2026-12-11T12:00:00 is 2026-06-11T12:00:00.
  const kept = ['2026-06-11T12:00:00', '2026-08-09T03:15:00', '2026-12-11T03:15:00'].map(at);
  const old = ['2025-12-31T03:15:00', '2026-05-31T03:15:00', '2026-06-11T11:59:59'].map(at);
  const j = job(t, { dumps: [...old, ...kept], now: new Date('2026-12-11T12:00:00Z') });
  const { code, out } = j.backup('--prune');
  assert.equal(code, 0, out);
  assert.deepEqual(j.files(), kept);
});

test('refuses pruning when the newest dump is over 183 days old', (t) => {
  const dumps = ['2020-01-01', '2020-02-29', '2021-08-09'].map((day) => at(`${day}T03:15:00`));
  const j = job(t, { dumps, now: new Date('2026-12-11T12:00:00Z') });
  const { code, out } = j.backup('--prune');
  assert.notEqual(code, 0, out);
  assert.match(out, /newest dump is more than 183 days old/);
  assert.deepEqual(j.files(), dumps);
});

// The same rule in JavaScript, to check the date arithmetic of lib.sh.
function expectedKeep(names, now) {
  const keep = new Set();
  const newestFirst = [...names].sort().reverse();
  const parts = (file) => {
    const [, y, m, d] = /-(\d{4})(\d\d)(\d\d)T/.exec(file);
    const days = Date.UTC(y, m - 1, d) / 864e5;
    return { day: days, week: Math.floor((days + 3) / 7), month: `${y}${m}` };
  };
  for (const [period, count] of [
    ['day', 7],
    ['week', 4],
    ['month', 6],
  ]) {
    const seen = new Set();
    for (const file of newestFirst) {
      const key = parts(file)[period];
      if (!seen.has(key) && seen.size < count) {
        seen.add(key);
        keep.add(file);
      }
    }
  }
  const oldest = name(new Date(now - MAX_AGE_DAYS * DAY));
  return [...keep].filter((file) => file === newestFirst[0] || file >= oldest).sort();
}

test('applies the rule over gaps, year ends and leap days', (t) => {
  // Fixed seed, so each run uses the same dates.
  let seed = 7;
  const next = (below) => (seed = (seed * 48271) % 2147483647) % below;
  for (const [start, step] of [
    ['2027-12-20', 3],
    ['2028-02-20', 2],
    ['2028-12-24', 1],
    ['2026-01-01', 40],
    ['2031-01-01', 9],
  ]) {
    const dumps = [];
    let time = Date.parse(`${start}T00:00:00Z`);
    for (let i = 0; i < 30; i++) {
      time += (next(step) + 1) * 864e5;
      dumps.push(name(new Date(time + next(86400) * 1000)));
    }
    // The run is at the end of the day of the newest dump or later.
    const now = new Date(time + DAY);
    const j = job(t, { dumps, now });
    const { code, out } = j.backup('--prune');
    assert.equal(code, 0, out);
    assert.deepEqual(j.files(), expectedKeep(dumps, now), `from ${start}`);
  }
});

test('leaves other files alone', (t) => {
  const others = ['notes.txt', 'othertongue-latest.dump.age', 'othertongue-20200101T000000Z.dump'];
  const j = job(t, {
    dumps: [...others, ...days('2025-01-01', '2025-03-01')],
    now: new Date('2025-03-02T00:00:00Z'),
  });
  assert.equal(j.backup('--prune').code, 0);
  for (const file of others) assert.ok(j.files().includes(file), file);
});
