/** Connects the sync to the sign-in state and to the browser events. `main.ts` loads it. */
import { untrack } from 'svelte';
import type { Auth } from '../auth/auth.svelte';
import { getEventLog } from '../events/log';
import { updateNeeded } from '../pwa/update-needed.svelte';
import { persistAtInstalledStart } from '../pwa/installed-start';
import { syncApi } from './api';
import { createSyncController } from './controller';
import { syncStore } from './store.svelte';

export function startSync(auth: Auth) {
  const controller = createSyncController({
    auth,
    api: syncApi,
    store: syncStore,
    log: getEventLog,
    updateNeeded: () => updateNeeded.active,
  });
  const network = () => {
    syncStore.online = navigator.onLine;
    if (navigator.onLine) void controller.resume();
  };
  window.addEventListener('online', network);
  window.addEventListener('offline', network);
  syncStore.online = navigator.onLine;
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void controller.recount();
  });
  $effect.root(() => {
    const userId = $derived(auth.status === 'signedIn' ? (auth.user?.userId ?? null) : null);
    $effect(() => {
      const id = userId;
      untrack(() => {
        controller.user(id);
      });
    });
    // The first start as an installed app asks the browser to keep the data, also of a guest.
    const owner = $derived(auth.ownerId);
    $effect(() => {
      if (owner) untrack(() => void persistAtInstalledStart());
    });
    // After a new sign-in of the same user.
    let expired = false;
    $effect(() => {
      const now = auth.expired;
      if (expired && !now) untrack(() => void controller.resume());
      expired = now;
    });
  });
}
