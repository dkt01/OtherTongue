<!--
  The Help page (design/OtherTongue-6l7.36, option C, screen 4). This bead has the way to see the
  welcome page again. The topics come with bead OtherTongue-6l7.77. The page works offline.
-->
<script lang="ts">
  import { onMount, tick } from 'svelte';
  import '../path/path.css';
  import Masthead from '../path/Masthead.svelte';
  import { plainClick } from '../path/plain-click';
  import type { Tab } from '../path/routes';
  import Tabs from '../path/Tabs.svelte';
  import InstallSteps from '../pwa/InstallSteps.svelte';
  import { installNow } from '../pwa/install-now';
  import UpdateNeededNotice from '../pwa/UpdateNeededNotice.svelte';
  import UpdateNotice from '../pwa/UpdateNotice.svelte';
  import ReportEntry from '../report/ReportEntry.svelte';
  import { updateNeeded } from '../pwa/update-needed.svelte';

  let {
    focusOnShow,
    refocus = false,
    onwelcome,
    onsettings,
    onsearch,
    ontab,
  }: {
    focusOnShow: boolean;
    /** True when the learner comes back from the welcome page: the button that opened it has the focus. */
    refocus?: boolean;
    onwelcome: () => void;
    onsettings: () => void;
    onsearch: () => void;
    ontab: (tab: Tab) => void;
  } = $props();

  const media = window.matchMedia('(min-width: 48rem)');
  let wide = $state(media.matches);
  let heading: HTMLElement;
  let again: HTMLElement;

  onMount(() => {
    document.title = 'Help - Other Tongue';
    if (refocus) again.focus();
    else if (focusOnShow) heading.focus();
    // The tabs move on the page, so the focused one is a new element: focus it again.
    const relayout = async () => {
      const key = (document.activeElement as HTMLElement | null)?.dataset.focus;
      wide = media.matches;
      if (!key) return;
      await tick();
      document.querySelector<HTMLElement>(`[data-focus="${CSS.escape(key)}"]`)?.focus();
    };
    media.addEventListener('change', relayout);
    return () => media.removeEventListener('change', relayout);
  });
</script>

<div class="path" class:wide>
  <a
    class="button skip"
    href="#content"
    onclick={plainClick(() => document.getElementById('content')?.focus())}
  >
    Skip to content
  </a>
  <Masthead helpCurrent onhelp={() => heading.focus()} {onsettings} {onsearch} />
  {#if wide}<Tabs tab={null} onpick={ontab} />{/if}
  {#if updateNeeded.active}
    <UpdateNeededNotice />
  {:else}
    <UpdateNotice onlater={() => heading.focus()} />
  {/if}
  <main id="content" tabindex="-1">
    <div class="page">
      <h1 tabindex="-1" bind:this={heading}>Help</h1>
      <button type="button" class="button" bind:this={again} onclick={onwelcome}>
        Show the welcome page again
      </button>
      {#if installNow() !== 'installed'}
        <section aria-labelledby="install-title">
          <h2 id="install-title">Install the app</h2>
          <InstallSteps where="help" />
        </section>
      {/if}
    </div>
    <ReportEntry place={{ screen: 'other' }} />
  </main>
  {#if !wide}<Tabs tab={null} onpick={ontab} />{/if}
</div>
