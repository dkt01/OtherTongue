import { afterEach, expect, it, vi } from 'vitest';
import { UpdateNeededError, updateNeeded } from '../pwa/update-needed.svelte';
import { currentSession } from './client';

afterEach(() => {
  vi.unstubAllGlobals();
  updateNeeded.reset();
});

it('the API client of the app sends through guardedFetch', async () => {
  const send = vi.fn(async () => Response.json({ error: 'update_required' }, { status: 400 }));
  vi.stubGlobal('fetch', send);

  await currentSession();
  expect(updateNeeded.active).toBe(true);

  // The second call is not sent. The route returns the error and does not throw it.
  const second = await currentSession();
  expect(second.error).toBeInstanceOf(UpdateNeededError);
  expect(second.response).toBeUndefined();
  expect(send).toHaveBeenCalledTimes(1);
});
