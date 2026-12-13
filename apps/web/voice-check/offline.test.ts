import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { saveOffline } from './offline';

/** A service worker container with one worker that installs. */
function container(active: object | null = null) {
  const worker = Object.assign(new EventTarget(), { state: 'installing' });
  let activate: () => void = () => {};
  return {
    ready: new Promise<ServiceWorkerRegistration>((resolve) => {
      activate = () => resolve({} as ServiceWorkerRegistration);
    }),
    register: () =>
      Promise.resolve({ installing: worker, active } as unknown as ServiceWorkerRegistration),
    activate: () => activate(),
    fail() {
      worker.state = 'redundant';
      worker.dispatchEvent(new Event('statechange'));
    },
  };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('saveOffline', () => {
  const report = vi.fn();
  beforeEach(() => report.mockClear());

  it('reports a save, once', async () => {
    const sw = container();
    saveOffline(sw, report, 100);
    sw.activate();
    await vi.advanceTimersByTimeAsync(200);
    expect(report.mock.calls).toEqual([[true]]);
  });

  it('reports a failed install at once', async () => {
    const sw = container();
    saveOffline(sw, report, 100);
    await vi.advanceTimersByTimeAsync(0);
    sw.fail();
    await vi.advanceTimersByTimeAsync(200);
    expect(report.mock.calls).toEqual([[false]]);
  });

  it('reports a failed registration', async () => {
    const sw = { ...container(), register: () => Promise.reject(new Error('blocked')) };
    saveOffline(sw, report, 100);
    await vi.advanceTimersByTimeAsync(200);
    expect(report.mock.calls).toEqual([[false]]);
  });

  it('gives up after the time limit, but reports a late save', async () => {
    const sw = container();
    saveOffline(sw, report, 100);
    await vi.advanceTimersByTimeAsync(100);
    expect(report.mock.calls).toEqual([[false]]);
    sw.activate();
    await vi.advanceTimersByTimeAsync(0);
    expect(report.mock.calls).toEqual([[false], [true]]);
  });

  it('does not report a failed update when an older copy is active', async () => {
    const sw = container({});
    saveOffline(sw, report, 100);
    await vi.advanceTimersByTimeAsync(0);
    sw.fail();
    sw.activate();
    await vi.advanceTimersByTimeAsync(200);
    expect(report.mock.calls).toEqual([[true]]);
  });
});
