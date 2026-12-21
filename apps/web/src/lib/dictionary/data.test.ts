import { beforeEach, describe, expect, it, vi } from 'vitest';

const startup = {
  packsReady: vi.fn(),
  readCourseRows: vi.fn<() => Promise<object[] | undefined>>(),
  updatePack: vi.fn<() => Promise<boolean>>(),
};
vi.mock('../packs/startup', () => startup);

let version: number | undefined;
const AMMA = {
  type: 'lexeme',
  id: 'te-amma',
  script: 'అమ్మ',
  romanization_casual: ['amma'],
  romanization_iso15919: 'amma',
  part_of_speech: 'noun',
};

// A new module for each test: it keeps the words.
async function data() {
  vi.resetModules();
  return import('./data');
}

describe('loadDictionary', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    version = 1;
    startup.packsReady.mockResolvedValue({ readActiveVersion: async () => version });
    startup.readCourseRows.mockResolvedValue([AMMA]);
    startup.updatePack.mockResolvedValue(false);
  });

  it('keeps the words of one version, and reads a new version', async () => {
    const { loadDictionary } = await data();
    const first = await loadDictionary();
    expect(first?.words.get('te-amma')?.script).toBe('అమ్మ');
    expect(await loadDictionary()).toBe(first);
    expect(startup.readCourseRows).toHaveBeenCalledOnce();

    version = 2;
    expect(await loadDictionary()).not.toBe(first);
    expect(startup.readCourseRows).toHaveBeenCalledTimes(2);
  });

  it('reads the words again after "clear"', async () => {
    const { clear, loadDictionary } = await data();
    const first = await loadDictionary();
    clear();
    expect(await loadDictionary()).not.toBe(first);
    expect(startup.readCourseRows).toHaveBeenCalledTimes(2);
  });

  it('reads the pack once for callers at the same time', async () => {
    const { loadDictionary } = await data();
    const [one, two] = await Promise.all([loadDictionary(), loadDictionary()]);
    expect(two).toBe(one);
    expect(startup.readCourseRows).toHaveBeenCalledOnce();
  });

  it('gives null with no pack, and "again" tries a new download', async () => {
    version = undefined;
    const { loadDictionary } = await data();
    expect(await loadDictionary()).toBeNull();
    expect(startup.updatePack).toHaveBeenLastCalledWith({ again: false });

    startup.updatePack.mockImplementation(async () => {
      version = 1;
      return true;
    });
    // A call for a new try does not share a read that makes none.
    const [old, fresh] = [loadDictionary(), loadDictionary(true)];
    expect(old).not.toBe(fresh);
    expect((await fresh)?.words.size).toBe(1);
    expect(startup.updatePack).toHaveBeenCalledWith({ again: true });
  });

  it('rejects when the storage fails, and reads again at the next call', async () => {
    startup.readCourseRows.mockRejectedValueOnce(new Error('storage'));
    const { loadDictionary } = await data();
    await expect(loadDictionary()).rejects.toThrow('storage');
    await expect(loadDictionary()).resolves.not.toBeNull();
  });

  it('does not keep the result of a read that was running', async () => {
    let release: (rows: object[]) => void = () => {};
    startup.readCourseRows.mockReturnValueOnce(new Promise((resolve) => (release = resolve)));
    startup.readCourseRows.mockResolvedValue([AMMA]);
    const { clear, loadDictionary } = await data();
    const old = loadDictionary();
    await vi.waitFor(() => expect(startup.readCourseRows).toHaveBeenCalledOnce());
    clear();
    // A call after "clear" starts its own read.
    const fresh = await loadDictionary();
    expect(startup.readCourseRows).toHaveBeenCalledTimes(2);
    release([{ ...AMMA, id: 'te-old' }]);
    await old;
    expect(await loadDictionary()).toBe(fresh);
  });
});
