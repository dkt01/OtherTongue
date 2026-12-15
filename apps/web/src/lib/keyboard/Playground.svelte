<!--
  The keyboard playground, at /#/dev/keyboard (keyboard spec section 15, KB-5b). For manual use
  in the dev server or a preview build with VITE_PLAYGROUND=true. A production build does not
  contain it: scripts/check-playground-absent.mjs checks the build output for the marker below.
  The end-to-end tests use E2eHarness instead.
-->
<script lang="ts">
  import KeyboardDock from './KeyboardDock.svelte';
  import { keyboardTarget } from './keyboardTarget';

  /** scripts/check-playground-absent.mjs searches the build output for this text. */
  const marker = 'ot-keyboard-playground-marker';
  let first = $state('');
  let long = $state('');
  let last = $state('');
</script>

<main data-marker={marker}>
  <h1>Keyboard playground</h1>
  <p>Tap a field to open the Telugu keyboard. The page scrolls so that the field stays visible.</p>

  <label for="pg-first">Input at the top</label>
  <input id="pg-first" lang="te" bind:value={first} {@attach keyboardTarget({ lang: 'te' })} />

  {#each [1, 2, 3, 4] as block (block)}
    <p class="filler">Filler paragraph {block}. It makes the page taller than the screen.</p>
  {/each}

  <label for="pg-long">Text area (3 lines)</label>
  <textarea
    id="pg-long"
    lang="te"
    rows="3"
    bind:value={long}
    {@attach keyboardTarget({ lang: 'te' })}></textarea>

  {#each [5, 6, 7, 8] as block (block)}
    <p class="filler">Filler paragraph {block}.</p>
  {/each}

  <label for="pg-last">Input at the bottom</label>
  <input id="pg-last" lang="te" bind:value={last} {@attach keyboardTarget({ lang: 'te' })} />

  <p>Text of the first field: <output lang="te">{first}</output></p>
</main>

<KeyboardDock />

<style>
  main {
    display: grid;
    gap: 0.5rem;
    max-width: 40rem;
    padding: 1rem;
    margin-inline: auto;
  }
  .filler {
    min-height: 8rem;
  }
</style>
