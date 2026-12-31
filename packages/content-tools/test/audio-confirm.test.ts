/** The plan confirmation of a render (ADR-0017 Amendment 1, rule 3). */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { confirmPlan, parseConfirm } from '../src/audio/confirm.ts';

const never = async (): Promise<string> => assert.fail('asked in the terminal');

test('--confirm with the number of keys continues with no question', async () => {
  await confirmPlan('render', 12, parseConfirm('12'), never);
  await confirmPlan('screen-only', 2, 2, undefined);
});

test('a wrong key count stops the render', async () => {
  for (const stated of ['0', '11', '13'])
    await assert.rejects(
      confirmPlan('render', 12, parseConfirm(stated), never),
      new RegExp(`has 12 keys, not ${stated}\\. Nothing was rendered`),
    );
  await assert.rejects(confirmPlan('render', 0, 0, never), /no keys/);
});

test('--confirm takes a whole number only', () => {
  assert.equal(parseConfirm(undefined), undefined);
  assert.equal(parseConfirm('0'), 0);
  for (const value of ['', ' 1', '-1', '1.5', '01', 'render 1'])
    assert.throws(() => parseConfirm(value), /number of keys/);
});

test('with no option, the person types the action and the number', async () => {
  await confirmPlan('render', 3, undefined, async () => ' render 3 ');
  await assert.rejects(
    confirmPlan('render', 3, undefined, async () => '3'),
    /Not confirmed/,
  );
  await assert.rejects(confirmPlan('render', 3, undefined, undefined), /give --confirm/);
});
