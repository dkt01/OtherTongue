<!--
  "Report a problem" at the end of a signed-in screen (design/OtherTongue-6l7.38, option B). The
  form is a lazy chunk, which the service worker precaches, so it also opens offline. The draft
  ends with the form: at Close, with its screen, at sign-out and at a change of the account.
-->
<script lang="ts">
  import { tick } from 'svelte';
  import { getAuth } from '../auth/auth.svelte';
  import type { Place } from './report';

  let { place }: { place: Place } = $props();

  const auth = getAuth();
  let button: HTMLButtonElement;
  let failed = $state(false);
  /** The open form: who opened it and where. */
  let form = $state.raw<{
    Sheet: typeof import('./ReportSheet.svelte').default;
    userId: string;
    place: Place;
  } | null>(null);

  async function open() {
    const userId = auth.user?.userId;
    if (!userId) return;
    const at = place;
    failed = false;
    try {
      const { default: Sheet } = await import('./ReportSheet.svelte');
      form = { Sheet, userId, place: at };
    } catch {
      failed = true;
    }
  }

  async function close() {
    form = null;
    await tick();
    // Safari gives a pressed button no focus, so the dialog cannot return it.
    button?.focus();
  }
</script>

<div class="report-entry">
  <button bind:this={button} type="button" onclick={() => void open()}>Report a problem</button>
  <!-- Not there before it has words: the screen has its own alerts. -->
  {#if failed}<p role="alert">We could not open the form. Try again.</p>{/if}
</div>
{#if form && auth.status === 'signedIn' && auth.user?.userId === form.userId}
  <form.Sheet place={form.place} onclose={() => void close()} />
{/if}

<style>
  .report-entry {
    text-align: center;
    padding: 1rem 1rem 0.75rem;
  }
  button {
    font: inherit;
    font-size: 0.875rem;
    color: var(--fg);
    background: var(--bg);
    min-width: 44px;
    min-height: 44px;
    padding: 0.375rem 0.875rem;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    cursor: pointer;
  }
  p {
    margin: 0;
    color: var(--bad-text);
  }
</style>
