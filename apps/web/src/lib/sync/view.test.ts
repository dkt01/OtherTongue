import { describe, expect, it, vi } from 'vitest';
import { syncView } from './view';

vi.mock('../auth/auth.svelte', () => ({
  getAuth: () => ({ status: 'signedIn', expired: false }),
}));
vi.mock('../pwa/update-needed.svelte', () => ({ updateNeeded: { active: false } }));
vi.mock('./store.svelte', () => ({
  syncStore: {
    counts: { pending: 0, rejected: 0, rejectedSeen: 0, lastSuccessAt: '2026-12-13T10:00:00.000Z' },
    online: true,
    syncing: false,
  },
}));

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
});
