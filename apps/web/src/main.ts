import { mount } from 'svelte';
import App from './App.svelte';
// The token values first: app.css and each component read them.
import './tokens/core.css';
import './tokens/skin-te.css';
// The colors of each festival skin. They have a value only on a festival day.
import './tokens/festival-te.css';
import './app.css';
import { getAuth } from './lib/auth/auth.svelte';
import { getEventLog } from './lib/events/log';
import { updatePackAtStart } from './lib/packs/app-start';
import { packsReady } from './lib/packs/startup';
import { captureInstallEvent } from './lib/pwa/install-event.svelte';
import { appUpdate } from './lib/pwa/update.svelte';
import { getThemeChoice } from './lib/settings/theme.svelte';
import { syncStore } from './lib/sync/store.svelte';

const target = document.getElementById('app');
if (!target) throw new Error('Missing #app element');

// Who is signed in (ADR-0002). It makes the event log of that user, which rebuilds progress from
// the events. Dexie loads on demand.
const auth = getAuth();
void auth.start(
  import.meta.env.MODE === 'e2e'
    ? async () => (await import('./lib/auth/e2e-user')).seedE2eUser()
    : undefined,
);
// The install event can fire before the install box is due, so the app keeps it from the start.
captureInstallEvent();
// The sync of the signed-in user (ADR-0002). It loads after the first screen.
void import('./lib/sync/start.svelte')
  .then(({ startSync }) => startSync(auth))
  .catch((error: unknown) => {
    syncStore.failed = true;
    console.warn('sync: cannot load', error);
  });
// A sign-out that the server did not get, and a session that the app did not check yet.
window.addEventListener('online', () => void (auth.user ? auth.refresh() : auth.flushLogout()));
// public/theme.js showed the colors of its copy. The stored setting wins.
void getThemeChoice().load();
// The app shell works offline. A failed update leaves the installed pack active. On a first
// visit, the install waits until the person uses the page.
void updatePackAtStart();
// The service worker. The dev server has none.
if (import.meta.env.PROD) {
  // After the page load, so that the precache download does not slow the first screen.
  window.addEventListener('load', () => {
    void appUpdate.start(() => {
      // A new version removes the files of this one from the cache, and the server has them no
      // more. If another tab applies it, this tab must still open a lesson: load that code now.
      void Promise.all([
        import('./lib/player/LessonPlayer.svelte'),
        // The lesson loads the letter names with this.
        import('@othertongue/lang-te/keyboard'),
        import('./lib/path/load'),
        import('./lib/whats-new/WhatsNewSheet.svelte'),
        import('./lib/privacy/PrivacyPage.svelte'),
        import('./lib/auth/EmailScreen.svelte'),
        import('./lib/auth/NewCodesScreen.svelte'),
        import('./lib/auth/guest-move'),
        import('./lib/dictionary/screen'),
      ]).catch((error: unknown) => console.warn('update: cannot load the app code', error));
    });
  });
}
// The end-to-end tests add events through this hook.
// Only `vite build --mode e2e` keeps this line.
if (import.meta.env.MODE === 'e2e') {
  window.otPacks = () => packsReady();
  // Fields with the on-screen keyboard. No screen of the app has one yet.
  window.otKeyboardHarness = () =>
    import('./lib/keyboard/e2e-harness').then((m) => m.mountKeyboardHarness());
  // The unit headers and the path of word tiles. No screen of the app has them yet.
  window.otPathHarness = () => import('./lib/path/e2e-harness').then((m) => m.mountPathHarness());
  // The log of the signed-in user, so a test sees what the app uses. It throws with no user.
  Object.defineProperty(window, 'otEventLog', { get: getEventLog, configurable: true });
  // The sign-in state, for the test of the guest move against the real API. No screen calls it yet.
  window.otAuth = auth;
  // The full rebuild of docs/specs/progress.md section 7, for the CI time guard.
  // Async so that the fold and the scheduler load on demand: the call site awaits the import and
  // then times only the fold, not the module load.
  window.otFullRebuild = async () => {
    const [{ rebuildProgress }, { schedule }] = await Promise.all([
      import('./lib/events/progress'),
      import('./lib/srs/scheduler'),
    ]);
    return (events) => {
      rebuildProgress(events);
      schedule(events);
    };
  };
  // The counts of docs/specs/practice-days.md section 8, rule 2, for the same guard. A dynamic
  // import: the practice code must stay out of the initial load.
  window.otPracticeCounts = async () => (await import('./lib/practice/counts')).practiceCounts;
}

// The keyboard playground, for manual use (docs/building.md). VITE_PLAYGROUND is a constant, so a
// build without it drops this branch and the playground files. scripts/check-playground-absent.mjs
// checks that.
const playground =
  import.meta.env.VITE_PLAYGROUND === 'true' && location.hash.startsWith('#/dev/keyboard');

if (playground) void import('./lib/keyboard/playground').then((m) => m.mountPlayground(target));
else mount(App, { target });
