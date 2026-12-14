<!--
  Loads the page again, in the new version if there is one (reload.ts). The check for a new version
  can take some seconds. The button stays in the page then, so the focus stays.
-->
<script lang="ts">
  import { appUpdate } from '../pwa/update.svelte';
  import { reloadToNewVersion } from './reload';

  let { label }: { label: string } = $props();

  let busy = $state(false);

  function press() {
    if (busy) return;
    busy = true;
    void reloadToNewVersion(appUpdate);
  }
</script>

<button
  type="button"
  class="button primary"
  aria-disabled={busy ? 'true' : undefined}
  onclick={press}
>
  {label}
</button>
<p class="muted" role="status">{busy ? 'Loading…' : ''}</p>
