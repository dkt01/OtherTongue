import { describe, expect, it, vi } from 'vitest';
import type { HomeData } from './load';
import { readProgress } from './you-data';

const data = { course: { lessons: [], units: [] } } as unknown as HomeData;

describe('the progress of the page "You"', () => {
  it('comes from the device, with no download, when a pack is installed', async () => {
    const read = vi.fn().mockResolvedValue(data);
    const update = vi.fn();
    await expect(readProgress(false, read, update)).resolves.toBe(data);
    expect(read).toHaveBeenCalledTimes(1);
    expect(update).not.toHaveBeenCalled();
  });

  it('waits for the first download when the device has no pack', async () => {
    const read = vi.fn().mockResolvedValueOnce(null).mockResolvedValueOnce(data);
    const update = vi.fn().mockResolvedValue(true);
    await expect(readProgress(false, read, update)).resolves.toBe(data);
    expect(update).toHaveBeenCalledExactlyOnceWith({ again: false });
    expect(read).toHaveBeenCalledTimes(2);
  });

  it('starts a new download for "Try again", also with a pack on the device', async () => {
    const read = vi.fn().mockResolvedValue(data);
    const update = vi.fn().mockResolvedValue(false);
    await expect(readProgress(true, read, update)).resolves.toBe(data);
    expect(update).toHaveBeenCalledExactlyOnceWith({ again: true });
  });

  it('fails when no pack is installed after the download', async () => {
    const read = vi.fn().mockResolvedValue(null);
    const update = vi.fn().mockResolvedValue(false);
    await expect(readProgress(false, read, update)).rejects.toThrow('No content pack');
  });

  it('fails when the device storage fails', async () => {
    const read = vi.fn().mockRejectedValue(new Error('storage'));
    await expect(readProgress(false, read, vi.fn())).rejects.toThrow('storage');
  });
});
