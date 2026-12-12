import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CHECK_EVERY_MS,
  createAppUpdate,
  INSTALL_WAIT_MS,
  RELOAD_FALLBACK_MS,
} from './update.svelte';

class FakeWorker extends EventTarget {
  messages: unknown[] = [];
  constructor(public state: ServiceWorkerState = 'installing') {
    super();
  }
  postMessage(message: unknown) {
    this.messages.push(message);
  }
  become(state: ServiceWorkerState) {
    this.state = state;
    this.dispatchEvent(new Event('statechange'));
  }
}

class FakeRegistration extends EventTarget {
  installing: FakeWorker | null = null;
  waiting: FakeWorker | null = null;
  active: FakeWorker | null = null;
  update = vi.fn(async () => {});

  /** The browser finds a new sw.js and starts to install it. */
  find() {
    this.installing = new FakeWorker();
    this.dispatchEvent(new Event('updatefound'));
    return this.installing;
  }

  finishInstall() {
    const worker = this.installing!;
    this.installing = null;
    this.waiting = worker;
    worker.become('installed');
    return worker;
  }
}

class FakeContainer extends EventTarget {
  controller: FakeWorker | null = null;
  registration = new FakeRegistration();
  register = vi.fn(async () => this.registration);
}

/** An app that runs under the worker of an earlier visit. */
function installed() {
  const container = new FakeContainer();
  container.registration.active = new FakeWorker('activated');
  container.controller = container.registration.active;
  return container;
}

const reloadPage = vi.fn();
const whenReady = vi.fn();

async function start(container: FakeContainer) {
  const update = createAppUpdate({
    container: container as unknown as ServiceWorkerContainer,
    reloadPage,
  });
  await update.start(whenReady);
  return update;
}

const controllerChange = (container: FakeContainer) =>
  container.dispatchEvent(new Event('controllerchange'));

beforeEach(() => vi.useFakeTimers());

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

describe('a new version', () => {
  it('is not there at a normal start', async () => {
    const container = installed();
    const update = await start(container);
    expect(container.register).toHaveBeenCalledWith('/sw.js', { scope: '/' });
    expect(update.visible).toBe(false);
    expect(whenReady).not.toHaveBeenCalled();
  });

  it('shows after it installs, and does not reload', async () => {
    const container = installed();
    const update = await start(container);
    container.registration.find();
    expect(update.visible).toBe(false);
    const worker = container.registration.finishInstall();
    expect(update.visible).toBe(true);
    expect(whenReady).toHaveBeenCalledOnce();
    expect(worker.messages).toEqual([]);
    expect(reloadPage).not.toHaveBeenCalled();
  });

  it('shows if it was waiting before the app started', async () => {
    const container = installed();
    container.registration.waiting = new FakeWorker('installed');
    expect((await start(container)).visible).toBe(true);
  });

  it('shows if it was installing when the app started', async () => {
    const container = installed();
    container.registration.installing = new FakeWorker();
    const update = await start(container);
    container.registration.finishInstall();
    expect(update.visible).toBe(true);
  });

  it('is not the first worker of a first visit', async () => {
    const container = new FakeContainer();
    const update = await start(container);
    container.registration.find();
    const worker = container.registration.finishInstall();
    container.registration.waiting = null;
    container.registration.active = worker;
    worker.become('activated');
    // The first worker takes the page (clientsClaim).
    container.controller = worker;
    controllerChange(container);
    expect(update.visible).toBe(false);
  });

  it('after a first visit, is the next worker that takes the page', async () => {
    const container = new FakeContainer();
    const update = await start(container);
    controllerChange(container);
    controllerChange(container);
    expect(update.visible).toBe(true);
  });
});

describe('"Reload"', () => {
  async function ready() {
    const container = installed();
    const update = await start(container);
    container.registration.find();
    return { container, update, worker: container.registration.finishInstall() };
  }

  it('lets the new worker take over, then loads the page', async () => {
    const { update, worker } = await ready();
    update.reload();
    expect(worker.messages).toEqual([{ type: 'SKIP_WAITING' }]);
    expect(reloadPage).not.toHaveBeenCalled();
    worker.become('activating');
    expect(reloadPage).not.toHaveBeenCalled();
    worker.become('activated');
    expect(reloadPage).toHaveBeenCalledOnce();
  });

  it('ignores a second tap while the new worker takes over', async () => {
    const { update, worker } = await ready();
    update.reload();
    update.reload();
    expect(worker.messages).toEqual([{ type: 'SKIP_WAITING' }]);
    worker.become('activated');
    expect(reloadPage).toHaveBeenCalledOnce();
  });

  it('loads the page if a newer version replaced the waiting one', async () => {
    const { update, worker } = await ready();
    update.reload();
    worker.become('redundant');
    expect(reloadPage).toHaveBeenCalledOnce();
    vi.advanceTimersByTime(10 * RELOAD_FALLBACK_MS);
    expect(reloadPage).toHaveBeenCalledOnce();
  });

  it('loads the page at once if another tab applied the new version', async () => {
    const { container, update, worker } = await ready();
    container.registration.waiting = null;
    update.reload();
    expect(reloadPage).toHaveBeenCalledOnce();
    expect(worker.messages).toEqual([]);
  });

  it('ignores a second tap when another tab applied the new version', async () => {
    const { container, update } = await ready();
    container.registration.waiting = null;
    update.reload();
    update.reload();
    expect(reloadPage).toHaveBeenCalledOnce();
  });

  it('loads the page after the fallback time if the worker does not change state', async () => {
    const { update, worker } = await ready();
    update.reload();
    expect(update.reloading).toBe(true);
    vi.advanceTimersByTime(RELOAD_FALLBACK_MS - 1);
    expect(reloadPage).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(reloadPage).toHaveBeenCalledOnce();
    // The request stays with the worker, and a late state change does not reload again.
    expect(worker.messages).toEqual([{ type: 'SKIP_WAITING' }]);
    worker.become('activated');
    vi.advanceTimersByTime(10 * RELOAD_FALLBACK_MS);
    expect(reloadPage).toHaveBeenCalledOnce();
  });

  it('does not use the fallback if the worker activated', async () => {
    const { update, worker } = await ready();
    update.reload();
    worker.become('activated');
    vi.advanceTimersByTime(10 * RELOAD_FALLBACK_MS);
    expect(reloadPage).toHaveBeenCalledOnce();
  });

  it('in another tab does not reload this tab', async () => {
    const { container, update, worker } = await ready();
    worker.become('activated');
    controllerChange(container);
    expect(reloadPage).not.toHaveBeenCalled();
    expect(update.visible).toBe(true);
  });
});

describe('"Later"', () => {
  it('hides the notice, also when a still newer version arrives', async () => {
    const container = installed();
    container.registration.waiting = new FakeWorker('installed');
    const update = await start(container);
    update.later();
    expect(update.visible).toBe(false);
    container.registration.find();
    container.registration.finishInstall();
    controllerChange(container);
    expect(update.visible).toBe(false);
    expect(reloadPage).not.toHaveBeenCalled();
  });

  it('is over at the next app start', async () => {
    const container = installed();
    container.registration.waiting = new FakeWorker('installed');
    (await start(container)).later();
    expect((await start(container)).visible).toBe(true);
  });
});

describe('the check for a new version', () => {
  const visibility = (state: DocumentVisibilityState) => {
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(state);
    document.dispatchEvent(new Event('visibilitychange'));
  };

  it('runs when the app comes back to the front, and not when it leaves', async () => {
    const container = installed();
    await start(container);
    visibility('hidden');
    expect(container.registration.update).not.toHaveBeenCalled();
    visibility('visible');
    expect(container.registration.update).toHaveBeenCalled();
  });

  it('runs each hour while the app is open', async () => {
    const container = installed();
    await start(container);
    vi.advanceTimersByTime(CHECK_EVERY_MS - 1);
    expect(container.registration.update).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(container.registration.update).toHaveBeenCalledOnce();
  });

  it('ignores a failure, as with no network', async () => {
    const container = installed();
    container.registration.update.mockRejectedValue(new TypeError('offline'));
    const update = await start(container);
    await vi.advanceTimersByTimeAsync(CHECK_EVERY_MS);
    expect(update.visible).toBe(false);
  });
});

describe('a second start', () => {
  it('does not register again or add a second check', async () => {
    const container = installed();
    const update = await start(container);
    await update.start(whenReady);
    expect(container.register).toHaveBeenCalledOnce();
    vi.advanceTimersByTime(CHECK_EVERY_MS);
    expect(container.registration.update).toHaveBeenCalledOnce();
  });
});

describe('with no service worker', () => {
  it('does nothing when the browser has none', async () => {
    const update = createAppUpdate({ container: undefined, reloadPage });
    await update.start(whenReady);
    expect(update.visible).toBe(false);
  });

  it('does nothing when the browser blocks the registration', async () => {
    const container = installed();
    container.register.mockResolvedValue(undefined as unknown as FakeRegistration);
    expect((await start(container)).visible).toBe(false);
  });

  it('warns when the registration fails', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const container = installed();
    container.register.mockRejectedValue(new Error('blocked'));
    expect((await start(container)).visible).toBe(false);
    expect(warn).toHaveBeenCalledOnce();
  });
});

describe('checking now (for "Update needed")', () => {
  it('answers "ready" at once when a new version waits', async () => {
    const container = installed();
    container.registration.waiting = new FakeWorker('installed');
    const update = await start(container);
    container.registration.update.mockClear();
    expect(await update.checkNow()).toBe('ready');
    expect(container.registration.update).not.toHaveBeenCalled();
  });

  it('answers "none" when the check finds nothing newer', async () => {
    const update = await start(installed());
    expect(await update.checkNow()).toBe('none');
    expect(update.ready).toBe(false);
  });

  it('answers "unreachable" when the check fails, for example offline', async () => {
    const container = installed();
    const update = await start(container);
    container.registration.update.mockRejectedValue(new TypeError('Failed to fetch'));
    expect(await update.checkNow()).toBe('unreachable');
  });

  it('waits for a new version to install, then answers "ready"', async () => {
    const container = installed();
    const update = await start(container);
    container.registration.update.mockImplementation(async () => {
      container.registration.find();
    });
    const answer = update.checkNow();
    await vi.advanceTimersByTimeAsync(0);
    container.registration.finishInstall();
    expect(await answer).toBe('ready');
    expect(update.ready).toBe(true);
  });

  it('answers "unreachable" when the new version fails to install', async () => {
    const container = installed();
    const update = await start(container);
    container.registration.update.mockImplementation(async () => {
      container.registration.find();
    });
    const answer = update.checkNow();
    await vi.advanceTimersByTimeAsync(0);
    container.registration.installing!.become('redundant');
    expect(await answer).toBe('unreachable');
  });

  it('answers "unreachable" when the install takes too long', async () => {
    const container = installed();
    const update = await start(container);
    container.registration.update.mockImplementation(async () => {
      container.registration.find();
    });
    const answer = update.checkNow();
    await vi.advanceTimersByTimeAsync(INSTALL_WAIT_MS + 1);
    expect(await answer).toBe('unreachable');
  });

  it('answers "ready" with no service worker, and "reload" then loads the page', async () => {
    const update = createAppUpdate({ container: undefined, reloadPage });
    await update.start(whenReady);
    expect(await update.checkNow()).toBe('ready');
    update.reload();
    expect(reloadPage).toHaveBeenCalledOnce();
  });

  it('waits for a registration that resolves late when a worker controls the page', async () => {
    const container = installed();
    let resolve: (r: FakeRegistration) => void = () => {};
    container.register.mockImplementation(
      () => new Promise<FakeRegistration>((r) => (resolve = r)),
    );
    const update = createAppUpdate({
      container: container as unknown as ServiceWorkerContainer,
      reloadPage,
    });
    void update.start(whenReady);
    const answer = update.checkNow();
    resolve(container.registration);
    expect(await answer).toBe('none');
    expect(container.registration.update).toHaveBeenCalled();
  });

  it('answers "unreachable" when the registration fails and a worker controls the page', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const container = installed();
    container.register.mockRejectedValue(new Error('blocked'));
    const update = await start(container);
    expect(await update.checkNow()).toBe('unreachable');
  });
});
