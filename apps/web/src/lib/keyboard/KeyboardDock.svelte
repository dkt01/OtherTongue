<!--
  The keyboard in the app shell (keyboard spec sections 4.3, 7.3 and 9). It owns the two hidden
  live regions, which are in the DOM from app start. It loads the panel on first need. Keep it
  small: it is in the initial chunk.
-->
<script lang="ts">
  import { onMount } from 'svelte';
  import { databaseExists } from '../db/exists';
  import { SETTINGS_DB } from '../db/names';
  import { getSettings } from '../settings/settings.svelte';
  import { dock } from './dock.svelte';
  import { createPlacement, placeDock } from './placement';

  // Start the settings at idle time, so that the first field focus does not wait for them. A first
  // visit has no stored settings and no Telugu field, so it does not load Dexie for them.
  // Safari has no `requestIdleCallback`.
  onMount(() => {
    const start = async () => {
      if (await databaseExists(SETTINGS_DB)) getSettings();
    };
    if ('requestIdleCallback' in window) requestIdleCallback(start, { timeout: 2000 });
    else setTimeout(start);
  });

  const controller = $derived(dock.controller);
  const placement = createPlacement(undefined, (field) => dock.controller?.showCaretLine(field));
  const place = placeDock(() => dock.controller?.target ?? null, placement);
  // A new target field scrolls into view. This effect only reveals: it never releases or re-pads
  // the page, because the dock attachment (which does) does not depend on the target.
  $effect(() => {
    const field = dock.controller?.open ? dock.controller.target : null;
    if (field) placement.reveal(field);
  });
</script>

{#each [0, 1] as region (region)}
  <div class="announce" aria-live="polite" aria-atomic="true">
    {controller?.live[region] ?? ''}
  </div>
{/each}

{#if controller?.open}
  <!-- Fixed to the bottom. The attachment pads the page and scrolls the field into view. -->
  <div class="dock" {@attach place}>
    {#if controller.loadError}
      <p role="alert">{controller.loadError}</p>
    {:else if controller.loaded}
      {#await import('./KeyboardPanel.svelte') then { default: Panel }}
        <Panel {controller} />
      {:catch}
        <!-- The panel file did not load: there is nothing to type with. -->
        <p role="alert">{controller.loadFailedText}</p>
      {/await}
    {/if}
  </div>
{/if}

<style>
  /* Rule 1 and rule 4 of spec section 5.3. The panel applies the height cap of rule 3. */
  .dock {
    position: fixed;
    inset-inline: 0;
    bottom: 0;
    z-index: 10;
    box-sizing: border-box;
    max-width: 720px;
    margin-inline: auto;
    padding-bottom: env(safe-area-inset-bottom);
    background: var(--s-color-surface);
  }
  /*
   * The regions are after the page. The margin puts their 1 px inside the page, so that a page of
   * the window height does not scroll.
   */
  .announce {
    position: absolute;
    width: 1px;
    height: 1px;
    margin: -1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
</style>
