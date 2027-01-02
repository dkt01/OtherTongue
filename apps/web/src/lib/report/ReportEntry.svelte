<!--
  "Report a problem" at the end of a signed-in screen (design/OtherTongue-6l7.38, option B). The
  form is a lazy chunk, which the service worker precaches, so it also opens offline. The draft
  ends with the form: at Close, with its screen, at sign-out and at a change of the account.

  This is for a screen that stays while the form is open. The lesson player draws the button on
  more than one screen, so it uses form.svelte.ts, ReportButton.svelte and ReportSheetHost.svelte.
  This component does not use them: they would add bytes to the initial load, which has a budget
  (scripts/check-bundle-size.mjs). Change the button, its styles and the steps to open in both
  places.
-->
<script lang="ts">
  import { tick } from 'svelte';
  import { getAuth } from '../auth/auth.svelte';
  import type { Place } from './report';

  let { place }: { place: Place } = $props();

  const auth = getAuth();
  let button = $state<HTMLButtonElement>();
  let failed = $state(false);
  /** The open form: who opened it and where. */
  let form = $state.raw<{
    Sheet: typeof import('./ReportSheet.svelte').default;
    userId: string;
    place: Place;
  } | null>(null);
  const signedIn = $derived(auth.status === 'signedIn' && !!auth.user);
  const shown = $derived(!!form && signedIn && auth.user?.userId === form.userId);
  // A sign-out or another account ends the draft, also if the same person comes back.
  $effect(() => {
    if (form && !shown) form = null;
  });

  /** For a screen with its own history: "Back" closes the form (player/history.ts). */
  export const isOpen = () => shown;

  async function open() {
    const userId = auth.user?.userId;
    if (!userId) return;
    failed = false;
    try {
      const { default: Sheet } = await import('./ReportSheet.svelte');
      form = { Sheet, userId, place };
    } catch {
      failed = true;
    }
  }

  export async function close() {
    if (!form) return;
    form = null;
    await tick();
    // Safari gives a pressed button no focus, so the dialog cannot return it.
    button?.focus();
  }
</script>

<!-- Only for a signed-in learner (spec section 5). -->
{#if signedIn}
  <div class="report-entry">
    <button bind:this={button} type="button" onclick={() => void open()}>Report a problem</button>
    <!-- Not there before it has words: the screen has its own alerts. -->
    {#if failed}<p role="alert">We could not open the form. Try again.</p>{/if}
  </div>
{/if}
{#if form && shown}
  <form.Sheet place={form.place} onclose={() => void close()} />
{/if}

<style>
  .report-entry {
    text-align: center;
    padding: 1rem 1rem 0.75rem;
  }
  /* The report button (docs/design-standard/components/actions.md, "Button", variant "Report"). */
  button {
    font: inherit;
    font-size: var(--c-type-size-meta);
    font-weight: var(--c-type-weight-emphasis);
    color: var(--s-color-text);
    background: none;
    min-width: var(--c-size-target);
    min-height: var(--c-size-target);
    padding: var(--c-space-1) 0.875rem;
    border: var(--c-shape-line-thin) solid var(--s-color-line);
    border-radius: var(--c-shape-radius-control);
    cursor: pointer;
  }
  @media (hover: hover) {
    button:hover {
      border-color: var(--s-color-text);
    }
  }
  p {
    margin: 0;
    color: var(--c-color-wrong-text);
  }
</style>
