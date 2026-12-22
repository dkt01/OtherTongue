<!--
  Shows when the code of /review does not load. The service worker does not keep that code (review
  portal spec section 8, rule 1), so this happens with no connection. It also happens after a
  release removed the old file: then the button loads the new version.
-->
<script lang="ts">
  import { onMount } from 'svelte';
  import ReloadButton from './ReloadButton.svelte';
  import ReviewFrame from './ReviewFrame.svelte';

  let { onnavigate }: { onnavigate: (path: string) => void } = $props();

  let heading: HTMLElement;
  const focus = () => heading.focus();
  let online = $state(navigator.onLine);

  onMount(() => {
    document.title = 'Review did not load - Other Tongue';
    focus();
  });
</script>

<svelte:window ononline={() => (online = true)} onoffline={() => (online = false)} />

<ReviewFrame onlater={focus} {onnavigate}>
  <h1 tabindex="-1" bind:this={heading}>Review did not load</h1>
  <p role="alert">
    {online ? 'This page did not load. Try again.' : 'Connect to the internet, then try again.'}
  </p>
  <ReloadButton label="Try again" />
</ReviewFrame>
