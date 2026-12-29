<!--
  Play of one clip (design option B). The button is the PlayControl of the lesson player, with the
  clip in a blob URL, so it never uses device speech. Its name stays "Play clip 3" also while the
  clip plays, so a screen reader does not speak over the clip. The state is plain text: it is not
  a live region.
-->
<script module lang="ts">
  export type ClipState =
    { kind: 'loading' | 'offline' | 'failed' } | { kind: 'ready'; url: string };
</script>

<script lang="ts">
  import { tick } from 'svelte';
  import Icon from '../player/Icon.svelte';
  import type { ItemView } from '../player/items';
  import PlayControl from '../player/PlayControl.svelte';

  let {
    number,
    text,
    clip,
    played,
    describedBy,
    skipName,
    onplayed,
    onfail,
    onretry,
  }: {
    number: number;
    text: string;
    clip: ClipState;
    /** The clip played to its end. */
    played: boolean;
    describedBy: string;
    /** The "Skip" button that the reviewer can use when the clip does not load. */
    skipName: string | null;
    onplayed: () => void;
    onfail: () => void;
    onretry: () => void;
  } = $props();

  const stateId = $props.id();
  let row: HTMLElement;

  // PlayControl reads only the script and the clip of its item.
  const item = $derived(
    clip.kind === 'ready'
      ? ({ script: text, clip: { url: clip.url, synthetic: true } } as ItemView)
      : null,
  );

  // The button is a new element after a load or a failure. The focus stays on the row's button.
  let had = false;
  $effect.pre(() => {
    void clip.kind;
    had = row?.contains(document.activeElement) ?? false;
  });
  $effect(() => {
    void clip.kind;
    if (had) void tick().then(() => row.querySelector('button')?.focus());
  });
</script>

<div class="play-row" bind:this={row}>
  {#if item}
    <PlayControl
      describedBy="{describedBy} {stateId}"
      named={{ item, names: `clip ${number}` }}
      {onplayed}
      {onfail}
    />
    <span class="state playing">Playing</span>
    <span class="state idle" id={stateId}>
      {#if played}<Icon name="check" /> Played{:else}Not played yet{/if}
    </span>
  {:else if clip.kind === 'failed'}
    <button type="button" class="button primary" onclick={onretry}>Retry clip {number}</button>
    <span class="state"><Icon name="alert" /> The clip did not load</span>
  {:else}
    <button
      type="button"
      class="button wait"
      aria-disabled="true"
      aria-describedby="{describedBy} {stateId}"
    >
      Play clip {number}
    </button>
    <span class="state" id={stateId}>
      {#if clip.kind === 'offline'}
        <Icon name="offline" /> Not loaded. You are offline
      {:else}
        <Icon name="sync" /> Loading clip {number}
      {/if}
    </span>
  {/if}
</div>
{#if clip.kind === 'failed'}
  <p class="problem" role="alert">
    We could not get clip {number}. Tap Retry.
    {#if skipName}If it fails again, tap {skipName}.{/if}
  </p>
{/if}

<style>
  .play-row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--c-space-2);
  }
  .play-row :global(button) {
    min-height: var(--c-size-control-large);
    min-width: 8rem;
  }
  /* The look of the main button. PlayControl keeps its own classes. */
  .play-row :global(button.play) {
    font: inherit;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: var(--c-space-2);
    padding: var(--c-space-2) var(--c-space-4);
    border: var(--c-shape-line) solid var(--s-color-accent);
    border-radius: var(--c-shape-radius-control);
    background: var(--s-color-accent);
    color: var(--s-color-on-accent);
    font-weight: var(--c-type-weight-control);
    cursor: pointer;
  }
  .play-row :global(button.primary) {
    width: auto;
    margin: 0;
  }
  .wait {
    border-style: dashed;
  }
  .state {
    display: inline-flex;
    align-items: center;
    gap: var(--c-space-1);
    font-size: var(--c-type-size-small);
    color: var(--s-color-text-muted);
  }
  .playing,
  .play-row:has(:global([data-playing])) .idle {
    display: none;
  }
  .play-row:has(:global([data-playing])) .playing {
    display: inline-flex;
  }
  .problem {
    margin: var(--c-space-2) 0;
    padding: var(--c-space-2) var(--c-space-3);
    border: var(--c-shape-line-strong) solid var(--c-color-wrong);
    border-radius: var(--c-shape-radius-small);
    background: var(--c-color-wrong-fill);
    color: var(--c-color-wrong);
  }
</style>
