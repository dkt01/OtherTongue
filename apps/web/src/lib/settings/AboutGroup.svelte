<!--
  The group "About" of Settings, the last group of the page (docs/design-standard/components/content.md,
  "Settings group"). It holds the rows about the app itself.
-->
<script lang="ts">
  /* global __NEWEST_RELEASE__ -- a constant of the build (vite.config.ts) */
  import { DATE_ORDERS_SENTENCE } from './about';
  import WhatsNewRow from './WhatsNewRow.svelte';
</script>

<section class="group" aria-labelledby="about-title">
  <h2 id="about-title">About</h2>
  <!-- With no release text in the build, the row is not in the page. -->
  {#if __NEWEST_RELEASE__ !== null}
    <WhatsNewRow newest={__NEWEST_RELEASE__} />
  {/if}
  <div class="setting">
    <span class="grow">
      <strong>Festival dates</strong>
      <span class="hint">{DATE_ORDERS_SENTENCE}</span>
    </span>
  </div>
</section>
