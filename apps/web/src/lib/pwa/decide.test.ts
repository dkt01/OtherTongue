import { beforeEach, describe, expect, it, vi } from 'vitest';

const kv = new Map<string, unknown>();
vi.mock('../events/log', () => ({
  getEventLog: () => ({
    database: async () => ({
      kv: {
        get: async (key: string) => (kv.has(key) ? { key, value: kv.get(key) } : undefined),
        put: async (row: { key: string; value: unknown }) => void kv.set(row.key, row.value),
      },
    }),
  }),
}));

import { decideInstallBox, type InstallFacts } from './decide';
import { INSTALL_SHOWN_KEY } from './install';

const ready: InstallFacts = { kind: 'ios', online: true, blocked: false };

beforeEach(() => kv.clear());

describe('decideInstallBox', () => {
  it('says yes once and saves the mark', async () => {
    expect(
      await decideInstallBox(
        () => false,
        () => ready,
      ),
    ).toBe(true);
    expect(kv.has(INSTALL_SHOWN_KEY)).toBe(true);
    expect(
      await decideInstallBox(
        () => false,
        () => ready,
      ),
    ).toBe(false);
  });
  it('waits, with no mark, while sign-in or an update is needed', async () => {
    expect(
      await decideInstallBox(
        () => false,
        () => ({ ...ready, blocked: true }),
      ),
    ).toBe(false);
    expect(kv.has(INSTALL_SHOWN_KEY)).toBe(false);
  });
  it('saves no mark when the player is gone', async () => {
    expect(
      await decideInstallBox(
        () => true,
        () => ready,
      ),
    ).toBe(false);
    expect(kv.has(INSTALL_SHOWN_KEY)).toBe(false);
  });
});
