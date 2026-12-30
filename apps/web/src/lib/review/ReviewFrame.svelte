<!--
  The frame of /review (design/OtherTongue-fx8t.9 option B; docs/design-standard/layout-navigation.md,
  "Page templates", Portal): the top bar with the logo tile, "Review" and "Back to lessons", the
  update notices, the offline strip and the page. The load error screen uses it too, so this
  file is in the initial chunk. Keep it small.
-->
<script lang="ts">
  import type { Snippet } from 'svelte';
  import '../auth/auth.css';
  import PageLink from '../auth/PageLink.svelte';
  import Brand from '../path/Brand.svelte';
  import '../path/path.css';
  import Icon from '../player/Icon.svelte';
  import UpdateNeededNotice from '../pwa/UpdateNeededNotice.svelte';
  import UpdateNotice from '../pwa/UpdateNotice.svelte';
  import { updateNeeded } from '../pwa/update-needed.svelte';

  let {
    onlater,
    onnavigate,
    children,
  }: {
    onnavigate: (path: string) => void;
    /** "Later" on the update notice removes the button, so the page takes the focus. */
    onlater: () => void;
    children: Snippet;
  } = $props();

  let online = $state(navigator.onLine);
</script>

<svelte:window ononline={() => (online = true)} onoffline={() => (online = false)} />

<div class="path review">
  <header class="masthead">
    <Brand />
    <span class="area">Review</span>
    <!-- An installed app has no address bar: this is the way back. -->
    <PageLink href="/" {onnavigate}>Back to lessons</PageLink>
  </header>
  {#if updateNeeded.active}
    <UpdateNeededNotice />
  {:else}
    <UpdateNotice {onlater} />
  {/if}
  <div class="strip" class:shown={!online} role="status">
    {#if !online}
      <Icon name="offline" />
      <span>You are offline. Review needs a connection.</span>
    {/if}
  </div>
  <main id="content" tabindex="-1">
    <div class="page">
      {@render children()}
    </div>
  </main>
</div>

<style>
  /* The link is at the end of the row. With no room, it goes to the next line. */
  .area {
    margin-inline-end: auto;
    font-size: var(--c-type-size-section);
    color: var(--s-color-text-muted);
  }
  .strip.shown {
    display: flex;
    gap: 0.5rem;
    align-items: center;
    padding: 0.5rem 1rem;
    border-bottom: 2px solid var(--c-color-wrong);
    background: var(--c-color-wrong-fill);
    color: var(--c-color-wrong);
    font-weight: 600;
  }
</style>
