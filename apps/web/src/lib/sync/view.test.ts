import { afterEach, describe, expect, it, vi } from 'vitest';
import { syncView } from './view';

const app = vi.hoisted(() => ({ expired: false, updateNeeded: false, online: true }));
vi.mock('../auth/auth.svelte', () => ({
  getAuth: () => ({ status: 'signedIn', expired: app.expired }),
}));
vi.mock('../pwa/update-needed.svelte', () => ({
  updateNeeded: {
    get active() {
      return app.updateNeeded;
    },
  },
}));
vi.mock('./store.svelte', () => ({
  syncStore: {
    counts: { pending: 0, rejected: 0, rejectedSeen: 0, lastSuccessAt: '2026-12-13T10:00:00.000Z' },
    get online() {
      return app.online;
    },
    syncing: false,
  },
}));

afterEach(() => Object.assign(app, { expired: false, updateNeeded: false, online: true }));

describe('syncView', () => {
  it('formats the sync time only when a screen reads the line', () => {
    const format = vi.spyOn(Intl, 'DateTimeFormat');
    const view = syncView()!;
    expect(view.state).toBe('synced');
    expect(format).not.toHaveBeenCalled();
    expect(view.line).toContain('All synced at');
    expect(format).toHaveBeenCalled();
    format.mockRestore();
  });

  // The place "You" shows the icon of the state only then (../path/PageShell.svelte).
  it('says that the sync needs the learner only after an ended session or for an old app', () => {
    const now = () => {
      const { state, short, icon, needsLearner } = syncView()!;
      return { state, short, icon, needsLearner };
    };
    expect(now()).toEqual({ state: 'synced', short: 'Synced', icon: 'check', needsLearner: false });
    app.online = false;
    expect(now()).toMatchObject({ state: 'offline', needsLearner: false });
    app.expired = true;
    expect(now()).toEqual({ state: 'signIn', short: 'Sign in', icon: 'alert', needsLearner: true });
    app.updateNeeded = true;
    expect(now()).toEqual({
      state: 'update',
      short: 'Update needed',
      icon: 'update',
      needsLearner: true,
    });
  });
});
