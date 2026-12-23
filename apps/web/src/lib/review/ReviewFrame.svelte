<!--
  The frame of /review (design/OtherTongue-fx8t.9 option B): the masthead with "Review", the
  update notices, the offline strip and the page. The load error screen uses it too, so this
  file is in the initial chunk. Keep it small.
-->
<script lang="ts">
  import type { Snippet } from 'svelte';
  import '../auth/auth.css';
  import PageLink from '../auth/PageLink.svelte';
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
    <span class="brand">
      <svg class="logo" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M4 5h16v11h-8l-5 4v-4H4z" />
      </svg>
      Other Tongue
      <span class="area">Review</span>
    </span>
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
  .area {
    font-weight: 400;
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
