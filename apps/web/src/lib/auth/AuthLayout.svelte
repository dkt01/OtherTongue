<!-- The frame of the account pages (design/OtherTongue-uei.42, screens 7 to 9). -->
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
    notices = true,
    children,
  }: {
    title: string;
    /** True after the learner moved here from another page of the app. */
    focusOnShow: boolean;
    /** False where a "Reload" would lose what the page holds. */
    notices?: boolean;
    children: Snippet;
  } = $props();

  let heading: HTMLElement;

  onMount(() => {
    document.title = `${title} - Other Tongue`;
    if (focusOnShow) heading.focus();
  });
</script>

<div class="path">
  <Masthead />
  {#if notices}
    {#if updateNeeded.active}
      <UpdateNeededNotice />
    {:else}
      <UpdateNotice onlater={() => heading.focus()} />
    {/if}
  {/if}
  <div class="auth-body">
    <aside class="greeting" aria-label="A Telugu greeting">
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
