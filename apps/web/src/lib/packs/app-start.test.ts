import { beforeEach, describe, expect, it, vi } from 'vitest';
import { updatePackAtStart } from './app-start';

const exists = vi.hoisted(() => vi.fn<(name: string) => Promise<boolean>>());
const update = vi.hoisted(() => vi.fn<() => Promise<boolean>>(async () => false));
vi.mock('../db/exists', () => ({ databaseExists: exists }));
vi.mock('./startup', () => ({ updatePack: update }));

beforeEach(() => {
  vi.clearAllMocks();
});

describe('the content pack at app start', () => {
  it('updates at once on a device that has the content database', async () => {
    exists.mockResolvedValue(true);
    await updatePackAtStart(new EventTarget());
    expect(exists).toHaveBeenCalledWith('ot-content');
    expect(update).toHaveBeenCalledOnce();
  });

  it.each(['pointerdown', 'keydown', 'input'])(
    'on a first visit, waits for the first %s',
    async (type) => {
      exists.mockResolvedValue(false);
      const target = new EventTarget();
      await updatePackAtStart(target);
      expect(update).not.toHaveBeenCalled();
      target.dispatchEvent(new Event(type));
      target.dispatchEvent(new Event(type));
      target.dispatchEvent(new Event('keydown'));
      expect(update).toHaveBeenCalledOnce();
    },
  );
});
