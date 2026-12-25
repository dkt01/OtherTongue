<!--
  The frame of the account pages (docs/design-standard/layout-navigation.md, template "Form";
  design/OtherTongue-cdta.1, option B, screens 12a and 12b).
-->
<script lang="ts">
  import { onMount, type Snippet } from 'svelte';
  import '../path/path.css';
  import Masthead from '../path/Masthead.svelte';
  import UpdateNeededNotice from '../pwa/UpdateNeededNotice.svelte';
  import UpdateNotice from '../pwa/UpdateNotice.svelte';
  import { updateNeeded } from '../pwa/update-needed.svelte';
  import './auth.css';

  let {
    title,
    focusOnShow,
    notices = 'all',
    children,
  }: {
    title: string;
    /** True after the learner moved here from another page of the app. */
    focusOnShow: boolean;
    /**
     * Where a "Reload" would lose what the page holds: `needed` shows only "Update needed", which
     * the learner cannot work without. `none` shows no notice.
     */
    notices?: 'all' | 'needed' | 'none';
    children: Snippet;
  } = $props();

  let heading: HTMLElement;

  onMount(() => {
    document.title = `${title} - Other Tongue`;
    if (!focusOnShow) return;
    heading.focus();
    // After "Back", the browser restores the old scroll position after this. Keep the focus in view.
    requestAnimationFrame(() => heading.scrollIntoView({ block: 'nearest' }));
  });
</script>

<div class="path">
  <Masthead />
  {#if notices !== 'none'}
    {#if updateNeeded.active}
      <UpdateNeededNotice />
    {:else if notices === 'all'}
      <UpdateNotice onlater={() => heading.focus()} />
    {/if}
  {/if}
  <div class="auth-body">
    <aside class="greeting" aria-label="A Telugu greeting">
      <!-- The letter of the Telugu skin: a decoration (docs/design-standard/motifs.md). -->
      <span class="ghost" lang="te" aria-hidden="true">అ</span>
      <p class="word" lang="te">నమస్కారం</p>
      <p>
        <span lang="te-Latn">namaskaaram</span>
        <span class="wide-only">· hello (respectful)</span>
      </p>
      <p class="wide-only">Telugu for talking with family and friends, and for films.</p>
    </aside>
    <main>
      <div class="page">
        <h1 tabindex="-1" bind:this={heading}>{title}</h1>
        {@render children()}
      </div>
    </main>
  </div>
</div>
