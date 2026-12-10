import { beforeEach, describe, expect, it, vi } from 'vitest';

const packs = {
  initializePacks: vi.fn<() => Promise<void>>(),
  installLatestPack: vi.fn<() => Promise<string>>(),
  readActivePack: vi.fn(),
};
vi.mock('./packs', () => packs);

// A new module for each test: it keeps its promises.
async function startup() {
  vi.resetModules();
  return import('./startup');
}

describe('pack startup', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });

  it('recovers before it installs, and later calls share the first try', async () => {
    packs.installLatestPack.mockResolvedValue('installed');
    const { updatePack } = await startup();
    expect(await Promise.all([updatePack(), updatePack()])).toEqual([true, true]);
    expect(packs.initializePacks).toHaveBeenCalledOnce();
    expect(packs.installLatestPack).toHaveBeenCalledExactlyOnceWith('te-core');
  });

  it('gives false for a failed update, and "again" tries a new one', async () => {
    packs.installLatestPack.mockRejectedValueOnce(new Error('offline'));
    packs.installLatestPack.mockResolvedValue('already-installed');
    const { updatePack } = await startup();
    expect(await updatePack()).toBe(false);
    expect(await updatePack({ again: true })).toBe(false);
    expect(packs.installLatestPack).toHaveBeenCalledTimes(2);
  });

  it('tries the recovery again after it failed', async () => {
    packs.initializePacks.mockRejectedValueOnce(new Error('storage'));
    const { packsReady } = await startup();
    await expect(packsReady()).rejects.toThrow('storage');
    await expect(packsReady()).resolves.toBeDefined();
  });
});
