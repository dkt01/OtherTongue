<!--
  The keyboard in the app shell (keyboard spec sections 4.3, 7.3 and 9). It owns the two hidden
  live regions, which are in the DOM from app start. It loads the panel on first need. Keep it
  small: it is in the initial chunk.
-->
<script lang="ts">
  import { dock } from './dock.svelte';

  const controller = $derived(dock.controller);
</script>

{#each [0, 1] as region (region)}
  <div class="announce" aria-live="polite" aria-atomic="true">
    {controller?.live[region] ?? ''}
  </div>
{/each}

{#if controller?.open}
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
{/if}

<style>
  .announce {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
</style>
