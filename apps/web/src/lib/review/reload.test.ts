import { describe, expect, it, vi } from 'vitest';
import type { CheckResult } from '../pwa/update.svelte';
import { reloadToNewVersion } from './reload';

async function press(result: CheckResult) {
  const update = { checkNow: vi.fn(async () => result), reload: vi.fn() };
  const reloadPage = vi.fn();
  await reloadToNewVersion(update, reloadPage);
  expect(update.checkNow).toHaveBeenCalledOnce();
  return [update.reload.mock.calls.length, reloadPage.mock.calls.length];
}

describe('reload to the new version', () => {
  it('lets the waiting version take over', async () => {
    expect(await press('ready')).toEqual([1, 0]);
  });

  it.each(['none', 'unreachable'] as const)('loads the page again after "%s"', async (result) => {
    expect(await press(result)).toEqual([0, 1]);
  });
});
