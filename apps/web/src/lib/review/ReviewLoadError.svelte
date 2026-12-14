<!--
  The code of /review did not load. The service worker does not keep it (review portal spec
  section 8, rule 1), so this is what shows with no connection. A "Reload" of the update notice
  also helps after a release removed the old file.
-->
<script lang="ts">
  import { onMount } from 'svelte';
  import ReviewFrame from './ReviewFrame.svelte';

  let heading: HTMLElement;
  const focus = () => heading.focus();

  onMount(() => {
    document.title = 'Review did not load - Other Tongue';
    focus();
  });
</script>

<ReviewFrame onlater={focus}>
  <h1 tabindex="-1" bind:this={heading}>Review did not load</h1>
  <p role="alert">Connect to the internet, then try again.</p>
  <button type="button" class="button primary" onclick={() => location.reload()}>Try again</button>
</ReviewFrame>
