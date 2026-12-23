<!--
  The sync state inside the iPhone and iPad install steps (design/OtherTongue-6l7.36, option C,
  screens 9 and 11). A status region from the render: a change of state changes only the text and
  the style, so a screen reader announces it without interruption. It has a minimum height, never
  a fixed one.
-->
<script lang="ts">
  import { onMount } from 'svelte';
  import { getAuth } from '../auth/auth.svelte';
  import { updateNeeded } from '../pwa/update-needed.svelte';
  import { BOX_START, boxWords, stepBox, type BoxMemory } from './install-box';
  import { syncHooks } from './hooks';
  import { syncStore } from './store.svelte';

  const auth = getAuth();
  let memory: BoxMemory = BOX_START;
  let state = $state(stepBox(BOX_START, input()).state);

  function input() {
    return {
      pending: syncStore.counts?.pending ?? null,
      rejected: syncStore.counts?.rejected ?? 0,
      rejectedSeen: syncStore.counts?.rejectedSeen ?? 0,
      syncing: syncStore.syncing,
      online: syncStore.online,
      blocked: auth.expired || updateNeeded.active,
      shortRetry: syncHooks.shortRetry,
    };
  }

  $effect(() => {
    const next = stepBox(memory, input());
    memory = next.memory;
    state = next.state;
  });
  // A sync starts when the box renders. It does not wait for the next timed one.
  onMount(() => void syncHooks.syncNow());

  const words = $derived(boxWords(state, syncStore.counts?.pending ?? null));
</script>

<p class="sync-box" class:warn={words.warn} role="status" data-state={state}>{words.text}</p>

<style>
  .sync-box {
    min-height: 3.5rem;
    margin: 0.75rem 0;
    padding: 0.5rem 0.75rem;
    border: 2px solid var(--s-color-line-soft);
    border-radius: var(--c-shape-radius-card);
    color: var(--s-color-text);
  }
  .sync-box.warn {
    border-color: var(--s-color-text);
    border-style: dashed;
  }
</style>
