<!-- Loads the privacy page when someone opens it, so that the first screen stays small. -->
<script lang="ts">
  let { focusOnShow, onnavigate }: { focusOnShow: boolean; onnavigate: (path: string) => void } =
    $props();

  function showError(heading: HTMLElement) {
    document.title = 'We could not load the privacy note - Other Tongue';
    heading.focus();
  }
</script>

{#await import('./PrivacyPage.svelte')}
  <main class="fallback"><p role="status">Loading…</p></main>
{:then { default: PrivacyPage }}
  <PrivacyPage {focusOnShow} {onnavigate} />
{:catch}
  <main class="fallback">
    <h1 tabindex="-1" use:showError>We could not load the privacy note.</h1>
    <p role="alert">Connect to the internet, then try again.</p>
    <p>
      <button type="button" onclick={() => location.reload()}>Try again</button>
      <button type="button" onclick={() => history.back()}>Back</button>
    </p>
  </main>
{/await}

<style>
  .fallback {
    max-width: 40rem;
    margin: 0 auto;
    padding: 1.5rem;
  }
  button {
    font: inherit;
    color: var(--fg);
    background: var(--bg);
    min-height: 44px;
    padding: 0.375rem 0.875rem;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    cursor: pointer;
  }
</style>
