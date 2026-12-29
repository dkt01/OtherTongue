/**
 * The app update (ADR-0002, "Service worker caching"). A new service worker installs and waits.
 * The app shows "Update ready" (UpdateNotice.svelte) and loads the new version only when the user
 * taps "Reload".
 *
 * This code registers the worker itself. The register module of vite-plugin-pwa reloads every tab
 * that saw the waiting worker when one tab applies it, so a lesson in another tab would be lost.
 */

/** A tab that stays open asks for a new version this often. It also asks when it comes back. */
export const CHECK_EVERY_MS = 60 * 60 * 1000;

/** After "Reload", the page loads again after this time, even if the worker did not activate. */
export const RELOAD_FALLBACK_MS = 3000;

/** "Check now" waits this long for a new worker to install. */
export const INSTALL_WAIT_MS = 30_000;

/** What "check now" found. `unreachable`: the check failed, for example with no network.
 * `ready` with no service worker: a page load is the way to the new build. */
export type CheckResult = 'ready' | 'none' | 'unreachable';

export interface UpdateEnvironment {
  /** `navigator.serviceWorker`. A browser or a page with no service worker has none. */
  container: ServiceWorkerContainer | undefined;
  reloadPage: () => void;
}

export function createAppUpdate({ container, reloadPage }: UpdateEnvironment) {
  let ready = $state(false);
  let dismissed = $state(false);
  let registration: ServiceWorkerRegistration | undefined;
  /** The pending registration of `start`. It never rejects. */
  let registering: Promise<void> | undefined;
  let onready: () => void = () => {};
  let started = false;
  let reloading = $state(false);
  let pageLoaded = false;
  let fallback: ReturnType<typeof setTimeout> | undefined;

  /** Loads the page again one time, whatever asks for it first. */
  function loadPage() {
    clearTimeout(fallback);
    if (pageLoaded) return;
    pageLoaded = true;
    reloadPage();
  }

  function found() {
    if (ready) return;
    ready = true;
    onready();
  }

  /** A worker that waits behind an active one is a new version. With no active one, it is the first. */
  function lookForWaiting() {
    if (registration?.waiting && registration.active) found();
  }

  function watch(worker: ServiceWorker | null) {
    worker?.addEventListener('statechange', () => {
      if (worker.state === 'installed') lookForWaiting();
    });
  }

  function check() {
    // With no network the check fails. The next one tries again.
    if (document.visibilityState === 'visible') void registration?.update().catch(() => {});
  }

  return {
    /** True while the notice must show. */
    get visible() {
      return ready && !dismissed;
    },

    /**
     * Registers the service worker and watches for a new version. `whenReady` runs one time, when
     * a new version is there. This tab still runs the old version then.
     */
    async start(whenReady: () => void = () => {}) {
      // A second call would register a second set of listeners and timers.
      if (!container || started) return;
      started = true;
      onready = whenReady;
      // Another tab can apply the new version. This tab does not reload: it shows the notice.
      // The first worker of a first visit also takes control, and that is not a new version.
      let controlled = !!container.controller;
      container.addEventListener('controllerchange', () => {
        if (controlled) found();
        controlled = true;
      });
      registering = container.register('/sw.js', { scope: '/' }).then(
        (found) => {
          registration = found;
        },
        (error) => {
          console.warn('update: cannot register the service worker', error);
        },
      );
      await registering;
      // A browser that blocks service workers can answer with nothing.
      const current = registration;
      if (!current) return;
      current.addEventListener('updatefound', () => watch(current.installing));
      watch(current.installing);
      // A version that was waiting before this start.
      lookForWaiting();
      document.addEventListener('visibilitychange', check);
      setInterval(check, CHECK_EVERY_MS);
    },

    /** True when a new version waits, also after "Later". */
    get ready() {
      return ready;
    },

    /**
     * Asks for a new version now, for "Update needed" (update-needed.svelte.ts). It does not need
     * the tab to be visible. It answers after a new version has installed, or after it is clear
     * that none will.
     */
    async checkNow(): Promise<CheckResult> {
      if (ready) return 'ready';
      // No service worker controls the page: a plain page load gets the new build from the
      // network. `reload` does it.
      if (!container || !container.controller) return 'ready';
      // A worker controls the page, but the registration is not there yet. Wait for it.
      await registering;
      if (!registration) return 'unreachable';
      try {
        await registration.update();
      } catch {
        return 'unreachable';
      }
      const worker = registration.installing;
      if (worker && worker.state === 'installing') {
        const timedOut = await new Promise<boolean>((resolve) => {
          const done = () => {
            if (worker.state === 'installing') return;
            worker.removeEventListener('statechange', done);
            clearTimeout(timer);
            resolve(false);
          };
          const timer = setTimeout(() => {
            worker.removeEventListener('statechange', done);
            resolve(true);
          }, INSTALL_WAIT_MS);
          worker.addEventListener('statechange', done);
        });
        // An install that fails ends as "redundant". Then the new version is not there to load.
        if (timedOut || (worker.state as ServiceWorkerState) === 'redundant') return 'unreachable';
      }
      lookForWaiting();
      return ready ? 'ready' : 'none';
    },

    /** True from the tap on "Reload" until the page loads again. */
    get reloading() {
      return reloading;
    },

    /** The "Reload" button: lets the waiting worker take over, then loads the page again. */
    reload() {
      // A second tap while the page waits for the worker does nothing.
      if (reloading) return;
      reloading = true;
      const worker = registration?.waiting;
      // Another tab applied the new version already.
      if (!worker) return loadPage();
      worker.addEventListener('statechange', () => {
        // "redundant": a still newer version replaced this one. The next page offers it.
        if (worker.state === 'activated' || worker.state === 'redundant') loadPage();
      });
      worker.postMessage({ type: 'SKIP_WAITING' });
      // Chromium sometimes does not activate the worker at once (bead OtherTongue-uei.49). One
      // known cause is a request that the old worker still holds (bead OtherTongue-vptw). The
      // SKIP_WAITING message stays with the worker: it activates after the page loads or at the
      // next start. If it still waits then, the notice shows again.
      fallback = setTimeout(loadPage, RELOAD_FALLBACK_MS);
    },

    /** The "Later" button: hides the notice until the next app start. */
    later() {
      dismissed = true;
    },
  };
}

export type AppUpdate = ReturnType<typeof createAppUpdate>;

export const appUpdate = createAppUpdate({
  container: globalThis.navigator?.serviceWorker,
  reloadPage: () => location.reload(),
});
