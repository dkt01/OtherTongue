// "Update needed" (ADR-0015 section 5): the refusal check, the stop of sync, and the notice.
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { appUpdate } from './update.svelte';
import {
  createUpdateNeeded,
  guardedFetch,
  isUpdateRequired,
  updateNeeded,
  UpdateNeededError,
} from './update-needed.svelte';
import { updateNeededButton, updateNeededText, type UpdateSituation } from './update-needed-text';
import UpdateNeededNotice from './UpdateNeededNotice.svelte';

const refusal = () =>
  new Response(JSON.stringify({ error: 'update_required' }), {
    status: 400,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });

describe('isUpdateRequired', () => {
  it('is true for the refusal of ADR-0015 section 4', async () => {
    expect(await isUpdateRequired(refusal())).toBe(true);
  });

  it('leaves the body readable for the caller', async () => {
    const response = refusal();
    await isUpdateRequired(response);
    expect(await response.json()).toEqual({ error: 'update_required' });
  });

  it('is false for another 400 error code', async () => {
    expect(await isUpdateRequired(json(400, { error: 'invalid_username' }))).toBe(false);
  });

  it('is false for the same code with another status', async () => {
    expect(await isUpdateRequired(json(401, { error: 'update_required' }))).toBe(false);
    expect(await isUpdateRequired(json(200, { error: 'update_required' }))).toBe(false);
  });

  it('is false for a 400 that is not JSON, or has no object', async () => {
    expect(await isUpdateRequired(new Response('<h1>Bad request</h1>', { status: 400 }))).toBe(
      false,
    );
    expect(await isUpdateRequired(json(400, null))).toBe(false);
    expect(await isUpdateRequired(json(400, 'update_required'))).toBe(false);
  });
});

describe('the guarded fetch', () => {
  it('passes a normal response through and keeps sync on', async () => {
    const state = createUpdateNeeded();
    const base = vi.fn(async () => json(200, { ok: true }));
    const response = await state.guard(base)('/api/v1/events');
    expect(await response.json()).toEqual({ ok: true });
    expect(state.active).toBe(false);
  });

  it('turns "Update needed" on at a refusal, and still returns the response', async () => {
    const state = createUpdateNeeded();
    const response = await state.guard(vi.fn(async () => refusal()))('/api/v1/events');
    expect(response.status).toBe(400);
    expect(state.active).toBe(true);
  });

  it('sends no more request after a refusal', async () => {
    const state = createUpdateNeeded();
    const base = vi.fn(async () => refusal());
    const guarded = state.guard(base);
    await guarded('/api/v1/events');
    await expect(guarded('/api/v1/events')).rejects.toBeInstanceOf(UpdateNeededError);
    await expect(guarded('/api/v1/auth/sign-in')).rejects.toBeInstanceOf(UpdateNeededError);
    expect(base).toHaveBeenCalledOnce();
  });

  it('treats an auth path like any other path', async () => {
    const state = createUpdateNeeded();
    await state.guard(vi.fn(async () => refusal()))('/api/v1/auth/sign-in', { method: 'POST' });
    expect(state.active).toBe(true);
  });

  it('does not turn on for another 400, and a failed request passes its error on', async () => {
    const state = createUpdateNeeded();
    await state.guard(vi.fn(async () => json(400, { error: 'weak_password' })))('/x');
    expect(state.active).toBe(false);
    const offline = new TypeError('Failed to fetch');
    await expect(
      state.guard(
        vi.fn(async () => {
          throw offline;
        }),
      )('/x'),
    ).rejects.toBe(offline);
    expect(state.active).toBe(false);
  });

  it('keeps local data and the session: it touches no storage', async () => {
    localStorage.setItem('session', 'kept');
    const state = createUpdateNeeded();
    await state.guard(vi.fn(async () => refusal()))('/x');
    expect(localStorage.getItem('session')).toBe('kept');
    localStorage.clear();
  });
});

describe('the words', () => {
  const situations: UpdateSituation[] = ['ready', 'checking', 'none', 'unreachable', 'reloading'];

  it('say what to do in each case', () => {
    const say = (s: UpdateSituation) => {
      const { lead, rest } = updateNeededText(s);
      return `${lead}${rest}`;
    };
    expect(say('ready')).toBe(
      'Update needed. This version of the app is too old to sync. Your progress stays on this device. Load the new version, then try again.',
    );
    expect(say('none')).toContain('No newer version is ready yet. Try again later.');
    expect(say('unreachable')).toContain('Connect to the internet');
    expect(say('reloading')).toBe('Reloading…');
  });

  it('make the status text differ from case to case, so a change is announced', () => {
    const texts = situations.map((s) => JSON.stringify(updateNeededText(s)));
    expect(new Set(texts).size).toBe(situations.length);
  });

  it('give a button for each case except "checking"', () => {
    expect(updateNeededButton('ready')).toBe('Load new version');
    expect(updateNeededButton('none')).toBe('Check again');
    expect(updateNeededButton('unreachable')).toBe('Check again');
    expect(updateNeededButton('checking')).toBeNull();
  });
});

describe('the notice', () => {
  let cleanup = () => {};
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  async function show() {
    const target = document.body.appendChild(document.createElement('div'));
    const app = mount(UpdateNeededNotice, { target });
    cleanup = () => {
      void unmount(app);
      target.remove();
    };
    flushSync();
    // The status region gets its text one tick after the mount.
    await vi.waitFor(() => expect(target.querySelector('p')?.textContent).not.toBe(''));
    return target;
  }

  it('shows nothing before a refusal, and the words after one', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => refusal()),
    );
    const target = document.body.appendChild(document.createElement('div'));
    const app = mount(UpdateNeededNotice, { target });
    flushSync();
    await Promise.resolve();
    expect(target.querySelector('p')?.textContent).toBe('');
    expect(target.querySelector('button')).toBeNull();
    void unmount(app);
    target.remove();

    await guardedFetch('/api/v1/events');
    expect(updateNeeded.active).toBe(true);
    const shown = await show();
    // This test page has no service worker, so there is no newer version to load.
    await vi.waitFor(() =>
      expect(shown.querySelector('p')?.textContent).toContain('No newer version is ready yet'),
    );
    expect(shown.querySelector('p')?.getAttribute('role')).toBe('status');
    const button = shown.querySelector('button')!;
    expect(button.textContent?.trim()).toBe('Check again');
    expect(shown.textContent).not.toContain('Later');
  });

  it('offers "Load new version" when a new version waits', async () => {
    vi.spyOn(appUpdate, 'ready', 'get').mockReturnValue(true);
    const reload = vi.spyOn(appUpdate, 'reload').mockImplementation(() => {});
    const shown = await show();
    const button = shown.querySelector('button')!;
    expect(button.textContent?.trim()).toBe('Load new version');
    button.click();
    expect(reload).toHaveBeenCalledOnce();
  });
});
