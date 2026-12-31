// Which IPv6 finder replies infra/dns/update.sh accepts. Run: npm run test:infra
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { V4, startFake, run, writes } from './updater-fake.mjs';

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
