<!--
  "Installed" or "Not installed" under "This device" in Settings (design/OtherTongue-6l7.36,
  option C, screens 12 and 13). Installed shows the result of the storage request.
-->
<script lang="ts">
  import { onMount } from 'svelte';
  import { getEventLog } from '../events/log';
  import { PERSIST_KEY, type PersistRecord } from '../events/persist';
  import { askBrowserToInstall, installNow } from './install-now';
  import { storageWords } from './install';

  let { onsteps }: { onsteps: () => void } = $props();

  const kind = $derived(installNow());
  let result = $state<PersistRecord['result']>();
  let busy = $state(false);

  onMount(() => {
    void getEventLog()
      .database()
      .then((db) => db.kv.get(PERSIST_KEY))
      .then((row) => (result = (row?.value as PersistRecord | undefined)?.result))
      .catch((error: unknown) => console.warn('install: cannot read the storage result', error));
  });

  async function install() {
    if (busy) return;
    busy = true;
    await askBrowserToInstall();
    busy = false;
  }
</script>

<div class="setting">
  <span class="grow">
    <strong>{kind === 'installed' ? 'Installed' : 'Not installed'}</strong>
    <span class="hint">
      {kind === 'installed'
        ? storageWords(result)
        : 'Installing helps this device keep your progress. It is not a guarantee.'}
    </span>
  </span>
  {#if kind === 'button'}
    <button type="button" class="button" disabled={busy} onclick={install}>Install</button>
  {:else if kind !== 'installed'}
    <button type="button" class="button" onclick={onsteps}>Show install steps</button>
  {/if}
</div>
