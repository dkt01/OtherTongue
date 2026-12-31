// The wait, the listener and the last moment of a visit to home (docs/specs/whats-new.md
// section 4). The decision has its own tests (decide.test.ts).
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createVisits,
  LAST_MOMENT_MS,
  LONGEST_WAIT_MS,
  type LoadFacts,
  type Popup,
} from './visit.svelte';

const page = vi.hoisted(() => ({
  events: [] as object[],
  lastSuccessAt: undefined as string | undefined,
  failRead: false,
  counts: null as { lastSuccessAt: string } | null,
  stored: [] as string[],
  auth: {
    user: { userId: 'u1' },
    signedUpHere: false,
    status: 'signedIn',
    get ownerId(): string {
      return this.user.userId;
    },
    get dataHere(): boolean {
      return this.status === 'guest' || this.signedUpHere;
    },
    expired: false,
    renewingCodes: false,
    newAccount: null,
  },
  update: { visible: false },
  needed: { active: false },
  sheet: Promise.resolve(),
}));
vi.mock('../auth/auth.svelte', () => ({ getAuth: () => page.auth }));
vi.mock('../events/log', () => ({
  getEventLog: () => ({
    database: async () => ({
      kv: { get: async () => page.lastSuccessAt && { value: page.lastSuccessAt } },
    }),
    events: async () => {
      if (page.failRead) throw new Error('no storage');
      return page.events;
    },
  }),
}));
vi.mock('../events/release-seen', () => ({
  markReleaseSeen: async (_log: unknown, version: string) => void page.stored.push(version),
}));
vi.mock('../pwa/update.svelte', () => ({ appUpdate: page.update }));
vi.mock('../pwa/update-needed.svelte', () => ({ updateNeeded: page.needed }));
vi.mock('../sync/store.svelte', () => ({
  syncStore: {
    get counts() {
      return page.counts;
    },
  },
}));
vi.mock('./WhatsNewSheet.svelte', async () => {
  await page.sheet;
  return { default: 'sheet' };
});

const NEWEST = '0.1.0-alpha.4';
/** An old account with all its data, that saw no release text. */
const OLD: LoadFacts = {
  synced: true,
  onboardingDone: true,
  hasProgress: true,
  releaseSeen: null,
  rejectedRelease: null,
};
const done = {
  type: 'onboarding.done',
  v: 1,
  id: '01',
  occurredAt: '2026-01-01T10:00:00.000Z',
  payload: {},
};

// The popup chunk is there at once, as from the precache.
beforeAll(() => import('./WhatsNewSheet.svelte'));
beforeEach(() => {
  vi.useFakeTimers({
    toFake: ['setTimeout', 'setInterval', 'clearTimeout', 'clearInterval', 'performance', 'Date'],
  });
  page.events = [done];
  page.lastSuccessAt = '2020-01-01T00:00:00.000Z';
  page.failRead = false;
  page.counts = null;
  page.stored = [];
  page.auth.user = { userId: 'u1' };
  page.auth.signedUpHere = false;
  page.auth.status = 'signedIn';
  page.update.visible = false;
  page.needed.active = false;
});
afterEach(() => {
  vi.useRealTimers();
  document.body.replaceChildren();
});

/** Home with a load step: the check, then its content shows. */
async function visit(visits = createVisits(NEWEST), facts: LoadFacts = OLD) {
  const open = vi.fn<(popup: Popup) => void>();
  const started = visits.startVisit(open);
  await started.check(facts);
  started.show();
  await vi.advanceTimersByTimeAsync(0);
  return { open, visits, ...started };
}
const pass = (ms: number) => vi.advanceTimersByTimeAsync(ms);

describe('a visit to home', () => {
  it('opens after the longest wait for the pull', async () => {
    const { open } = await visit();
    await pass(LONGEST_WAIT_MS - 200);
    expect(open).not.toHaveBeenCalled();
    await pass(300);
    expect(open).toHaveBeenCalledTimes(1);
    expect(open.mock.calls[0]![0].seen).toBeNull();
    expect(page.stored).toEqual([]);
    open.mock.calls[0]![0].store();
    await pass(0);
    expect(page.stored).toEqual([NEWEST]);
  });

  it('opens when a sync of this page load ends, before the longest wait', async () => {
    const { open } = await visit();
    page.counts = { lastSuccessAt: '2999-01-01T00:00:00.000Z' };
    await pass(200);
    expect(open).toHaveBeenCalledTimes(1);
  });

  it.each(['pointerdown', 'keydown', 'click', 'wheel'])(
    'does not open in this page load after a %s',
    async (type) => {
      const { open, visits } = await visit();
      window.dispatchEvent(new Event(type));
      await pass(LAST_MOMENT_MS);
      expect(open).not.toHaveBeenCalled();
      const again = await visit(visits);
      await pass(LAST_MOMENT_MS);
      expect(again.open).not.toHaveBeenCalled();
    },
  );

  it('does not open after the learner left home', async () => {
    const { open, end } = await visit();
    end();
    await pass(LAST_MOMENT_MS);
    expect(open).not.toHaveBeenCalled();
  });

  it.each([
    [
      'a dialog is open',
      () => document.body.append(Object.assign(document.createElement('dialog'), { open: true })),
    ],
    ['"Update ready" shows', () => (page.update.visible = true)],
    ['"Update needed" shows', () => (page.needed.active = true)],
  ])('waits for a later visit while %s', async (_, make) => {
    const { open, visits } = await visit();
    make();
    await pass(LAST_MOMENT_MS);
    expect(open).not.toHaveBeenCalled();
    document.body.replaceChildren();
    page.update.visible = false;
    page.needed.active = false;
    const later = await visit(visits);
    await pass(LAST_MOMENT_MS);
    expect(later.open).toHaveBeenCalledTimes(1);
  });

  it('waits for a later visit after a press on "Later" of "Update ready"', async () => {
    const { open, visits } = await visit();
    page.update.visible = true;
    window.dispatchEvent(new Event('pointerdown'));
    page.update.visible = false;
    await pass(LAST_MOMENT_MS);
    expect(open).not.toHaveBeenCalled();
    const later = await visit(visits);
    await pass(LAST_MOMENT_MS);
    expect(later.open).toHaveBeenCalledTimes(1);
  });

  it.each([
    [
      'loads after the last moment',
      () => new Promise((resolve) => setTimeout(resolve, LAST_MOMENT_MS * 2, { default: 'sheet' })),
    ],
    ['cannot load', () => Promise.reject(new Error('no chunk'))],
  ])('waits for a later visit when the popup chunk %s', async (_, first) => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const load = vi.fn().mockImplementationOnce(first).mockResolvedValue({ default: 'sheet' });
    const { open, visits } = await visit(createVisits(NEWEST, load));
    await pass(LAST_MOMENT_MS * 2);
    expect(open).not.toHaveBeenCalled();
    expect(page.stored).toEqual([]);
    const later = await visit(visits);
    await pass(LAST_MOMENT_MS);
    expect(later.open).toHaveBeenCalledTimes(1);
    warn.mockRestore();
  });

  it('writes the version for a new account, and shows nothing', async () => {
    page.auth.signedUpHere = true;
    const { open } = await visit(undefined, { ...OLD, onboardingDone: false, hasProgress: false });
    await pass(LAST_MOMENT_MS);
    expect(open).not.toHaveBeenCalled();
    expect(page.stored).toEqual([NEWEST]);
  });

  it('opens for a guest with no wait for a pull, and writes for a new guest', async () => {
    page.auth.status = 'guest';
    const { open } = await visit(undefined, { ...OLD, synced: false });
    await pass(200);
    expect(open).toHaveBeenCalledTimes(1);

    const fresh = { ...OLD, synced: false, onboardingDone: false, hasProgress: false };
    await createVisits(NEWEST).askOtherPlace(fresh);
    expect(page.stored).toEqual([NEWEST]);
  });

  it('writes nothing when the log cannot be read after the wait', async () => {
    const { open } = await visit();
    page.failRead = true;
    await pass(LAST_MOMENT_MS);
    expect(open).not.toHaveBeenCalled();
    expect(page.stored).toEqual([]);
  });

  it('writes on another place only for a new account', async () => {
    const visits = createVisits(NEWEST);
    await visits.askOtherPlace(OLD);
    expect(page.stored).toEqual([]);
    page.auth.signedUpHere = true;
    await visits.askOtherPlace(OLD);
    expect(page.stored).toEqual([NEWEST]);
  });

  it('does nothing with no release text', async () => {
    const { open } = await visit(createVisits(null));
    await pass(LAST_MOMENT_MS);
    expect(open).not.toHaveBeenCalled();
    expect(page.stored).toEqual([]);
  });
});
