import { mount } from 'svelte';
import App from './App.svelte';
import './app.css';
import { getEventLog } from './lib/events/log';
import { packsReady, updatePack } from './lib/packs/startup';

const target = document.getElementById('app');
if (!target) throw new Error('Missing #app element');

// Rebuild progress from the event log at app start (ADR-0002). Dexie loads on demand.
const eventLog = getEventLog();
// The app shell works offline. A failed update leaves the installed pack active.
void updatePack();
// The end-to-end tests add events through this hook.
// Only `vite build --mode e2e` keeps this line.
if (import.meta.env.MODE === 'e2e') {
  window.otPacks = () => packsReady();
  window.otEventLog = eventLog;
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
}

export default mount(App, { target });
