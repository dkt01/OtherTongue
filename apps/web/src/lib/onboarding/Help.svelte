<!--
  The Help page (design/OtherTongue-6l7.36, option C, screen 4, with the look of
  design/OtherTongue-cdta.1, option B, screen 11b). This bead has the way to see the
  welcome page again. The topics come with bead OtherTongue-6l7.77. The page works offline.
-->
<script lang="ts">
  import { onMount } from 'svelte';
  import PageShell from '../path/PageShell.svelte';
  import type { ShellNav } from '../path/places';
  import InstallSteps from '../pwa/InstallSteps.svelte';
  import { installNow } from '../pwa/install-now';
  import ReportEntry from '../report/ReportEntry.svelte';

  let {
    focusOnShow,
    refocus = false,
    onwelcome,
    nav,
  }: {
    focusOnShow: boolean;
    /** True when the learner comes back from the welcome page: the button that opened it has the focus. */
    refocus?: boolean;
    onwelcome: () => void;
    nav: ShellNav;
  } = $props();

  let heading: HTMLElement;
  let again: HTMLElement;

  onMount(() => {
    document.title = 'Help - Other Tongue';
    if (refocus) again.focus();
    else if (focusOnShow) heading.focus();
  });
</script>

<!-- Help is in no place. Its button in the top bar is the current one. -->
<PageShell place={null} help {nav}>
  <div class="page cards">
    <h1 tabindex="-1" bind:this={heading}>Help</h1>
    <button type="button" class="button" bind:this={again} onclick={onwelcome}>
      Show the welcome page again
    </button>
    {#if installNow() !== 'installed'}
      <section class="group" aria-labelledby="install-title">
        <h2 id="install-title">Install the app</h2>
        <InstallSteps where="help" />
      </section>
    {/if}
  </div>
  <ReportEntry place={{ screen: 'other' }} />
</PageShell>
