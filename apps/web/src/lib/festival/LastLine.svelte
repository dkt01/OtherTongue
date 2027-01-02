<!--
  The last line of a decorated page (docs/design-standard/festivals.md, "The notice", rule 3;
  docs/specs/festivals.md section 7, rule 5). It names the festival, and it has 2 links: the
  culture note, and the group "Festivals" of Settings. That group takes the focus when the second
  link opens Settings. It is on the page on each day of the
  festival, also after "Close", so the reason for the drawings is always on the page. It comes
  with the path, at the end of the page. It reads the store, so it takes no property.
-->
<script lang="ts">
  import { onMount } from 'svelte';
  import { notePath } from './note-link';
  import { plainClick } from '../path/plain-click';
  import {
    festival,
    FESTIVAL_SETTINGS,
    focusOpener,
    forgetOpener,
    openNote,
    openSettings,
  } from './store.svelte';

  const shown = $derived(festival.shown);
  let line = $state<HTMLElement>();

  // After "Back" from the culture note or from Settings, the link that opened that page takes the
  // focus. The link of the notice is in the first paint, and this line comes after it.
  onMount(() => {
    void focusOpener(line?.closest('main') ?? document).then(forgetOpener);
  });
</script>

{#if shown}
  <p class="festline" bind:this={line}>
    <!-- Not in Icon.svelte: only the festival texts have it. -->
    <svg class="icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 3l1.9 5.6L19.5 10.5l-5.6 1.9L12 18l-1.9-5.6L4.5 10.5l5.6-1.9z" />
    </svg>
    <span>
      {shown.expected ? 'Festival look about now' : 'Festival look today'}:
      <strong>{shown.nameEn}</strong>.
    </span>
    <a
      class="button quiet"
      href={notePath(shown.id)}
      data-focus="festival-about"
      onclick={plainClick(() => openNote('festival-about'))}
    >
      About {shown.nameEn}
    </a>
    <a
      class="button quiet"
      href={FESTIVAL_SETTINGS}
      data-focus="festival-settings"
      onclick={plainClick(() => openSettings('festival-settings'))}
    >
      Festival settings
    </a>
  </p>
{/if}

<style>
  /* Plain small text above "Report a problem". */
  .festline {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    gap: 0 var(--c-space-2);
    margin: 0;
    padding: var(--c-space-3) min(var(--c-space-4), 16px) 0;
    color: var(--s-color-text-muted);
    font-size: var(--c-type-size-small);
    overflow-wrap: anywhere;
  }

  .festline .button {
    min-height: var(--c-size-target);
    font-size: inherit;
  }
</style>
