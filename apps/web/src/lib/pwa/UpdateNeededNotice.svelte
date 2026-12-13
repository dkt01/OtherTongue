<!--
  The "Update needed" notice (ADR-0015 section 5; design/OtherTongue-uei.42, "Sync state"). The
  server refused this build as too old. It replaces the "Update ready" notice while it shows, so
  the learner sees one notice and one button. It has no "Later": the app cannot sync until a new
  build runs. It does not take the focus. The words change with what the app knows about a new
  version, so each case says what to do (update-needed-text.ts). While the app checks, the button stays with
  aria-disabled (never `disabled`), so the focus does not fall to the page.
-->
<script lang="ts">
  import { onMount, tick, untrack } from 'svelte';
  import Icon from '../player/Icon.svelte';
  import { appUpdate, type CheckResult } from './update.svelte';
  import { updateNeeded } from './update-needed.svelte';
  import { updateNeededButton, updateNeededText, type UpdateSituation } from './update-needed-text';

  /** The empty status region is in the page first, then it gets its text, so it is announced. */
  let mounted = $state(false);
  onMount(() => void tick().then(() => (mounted = true)));

  let checking = $state(false);
  let result = $state<CheckResult | null>(null);

  const shown = $derived(mounted && updateNeeded.active);
  function pick(): UpdateSituation {
    if (appUpdate.reloading) return 'reloading';
    if (appUpdate.ready) return 'ready';
    if (checking) return 'checking';
    // Before the first check ends, the app is looking.
    return result ?? 'checking';
  }
  const situation = $derived(pick());
  const text = $derived(updateNeededText(situation));
  const label = $derived(updateNeededButton(situation));

  async function check() {
    if (checking) return;
    checking = true;
    try {
      result = await appUpdate.checkNow();
    } finally {
      checking = false;
    }
  }

  // The app looks for a new version when the notice first shows, and when the network comes back.
  $effect(() => {
    // `check` reads and sets its own state, so it must not be a dependency of this effect.
    if (updateNeeded.active) untrack(() => void check());
  });

  function press() {
    // The button stays in the page while the app checks, so the focus stays. It ignores presses.
    if (situation === 'checking' || situation === 'reloading') return;
    if (situation === 'ready') appUpdate.reload();
    else void check();
  }
</script>

<svelte:window ononline={() => updateNeeded.active && void check()} />

<div class:update={shown}>
  {#if shown}<Icon name="update" />{/if}
  <p role="status">
    {#if shown}
      {#if text.lead}<strong>{text.lead}</strong>{/if}{text.rest}
    {/if}
  </p>
  {#if shown}
    <div class="update-actions">
      <button
        type="button"
        class="button primary"
        class:pending={appUpdate.reloading}
        aria-disabled={situation === 'checking' || situation === 'reloading' ? 'true' : undefined}
        onclick={press}
      >
        {label}
      </button>
    </div>
  {/if}
</div>
