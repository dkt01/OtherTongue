// Which IPv4 finder replies infra/dns/update.sh accepts. Run: npm run test:infra
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startFake, run } from './updater-fake.mjs';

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
