<!--
  The Help page (design/OtherTongue-6l7.36, option C, screen 4). This bead has the way to see the
  welcome page again. The topics come with bead OtherTongue-6l7.77. The page works offline.
-->
<script lang="ts">
  import { onMount } from 'svelte';
  import '../path/path.css';
  import Masthead from '../path/Masthead.svelte';

  let {
    focusOnShow,
    refocus = false,
    onwelcome,
    onsettings,
    onsearch,
  }: {
    focusOnShow: boolean;
    /** True when the learner comes back from the welcome page: the button that opened it has the focus. */
    refocus?: boolean;
    onwelcome: () => void;
    onsettings: () => void;
    onsearch: () => void;
  } = $props();

  let heading: HTMLElement;
  let again: HTMLElement;

  onMount(() => {
    document.title = 'Help - Other Tongue';
    if (refocus) again.focus();
    else if (focusOnShow) heading.focus();
  });
</script>

<div class="path">
  <Masthead helpCurrent {onsettings} {onsearch} />
  <main id="content">
    <div class="page">
      <h1 tabindex="-1" bind:this={heading}>Help</h1>
      <p>Help works offline.</p>
      <button
        type="button"
        class="button"
        bind:this={again}
        data-focus="welcome"
        onclick={onwelcome}
      >
        Show the welcome page again
      </button>
    </div>
  </main>
</div>
