<!-- Loads the privacy page when someone opens it, so that the first screen stays small. -->
<script lang="ts">
  import { FROM_SIGN_UP, SIGN_IN_PATH } from '../path/routes';

  let { focusOnShow, onnavigate }: { focusOnShow: boolean; onnavigate: (path: string) => void } =
    $props();

  /** After a direct open, no page of the app is behind this one. */
  function back() {
    if (history.state?.[FROM_SIGN_UP]) history.back();
    else onnavigate(SIGN_IN_PATH);
  }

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
      <button type="button" onclick={back}>Back</button>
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
    color: var(--s-color-text);
    background: var(--s-color-card);
    min-height: 44px;
    padding: 0.375rem 0.875rem;
    border: 1px solid var(--s-color-line);
    border-radius: var(--c-shape-radius-control);
    cursor: pointer;
  }
</style>
