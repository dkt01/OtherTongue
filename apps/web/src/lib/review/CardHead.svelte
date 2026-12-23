<!--
  The line of one card in the list: its name and state, then "Undo" or "Try again". In
  "My answers" it also says the answers in words.
-->
<script lang="ts">
  import Icon from '../player/Icon.svelte';
  import type { CardStatus } from './cards';
  import RichText from './RichText.svelte';
  import type { CardView } from './status';

  let {
    view,
    at,
    total,
    open,
    answers,
    closed,
    ontoggle,
    onundo,
    onretry,
  }: {
    view: CardView;
    at: number;
    total: number;
    open: boolean;
    /** The list is "My answers". */
    answers: boolean;
    /** The set takes no more answers. */
    closed: boolean;
    ontoggle: () => void;
    onundo: () => void;
    onretry: () => void;
  } = $props();

  const TAGS: Record<CardStatus, string> = {
    open: '',
    done: 'Done',
    notSure: 'Not sure',
    skipped: 'Skipped',
    exported: 'Final',
  };

  const tag = $derived.by(() => {
    if (view.refused) return { text: 'Check your text', icon: 'alert' as const, bad: true };
    if (view.note?.tone === 'bad') return { text: 'Not sent', icon: 'alert' as const, bad: true };
    if (answers && view.status !== 'exported') {
      return view.note?.tone === 'wait'
        ? { text: 'Sending', icon: null, bad: false }
        : { text: 'Sent', icon: 'check' as const, bad: false };
    }
    const text = view.status ? TAGS[view.status] : '';
    const icon = view.status === 'done' ? ('check' as const) : null;
    return text ? { text, icon, bad: false } : null;
  });
  const action = $derived.by(() => {
    if (!answers || open || closed) return '';
    return view.status === 'exported' ? 'Add a comment' : 'Change';
  });

  let toggle = $state<HTMLButtonElement>();

  /** The button goes with the send, so the line of the card takes the focus first. */
  function retry() {
    toggle?.focus();
    onretry();
  }
</script>

{#snippet name()}
  <span class="name" class:wide={answers}>
    <span class="kind">Card {at + 1} of {total} · {view.title.label}</span>
    {#if view.title.word}<span class="word" lang="te">{view.title.word}</span>{/if}
    {#if answers}
      {#each view.answers as each (each.id)}
        <span class="answer">
          <RichText text={each.question} />
          <span class="given">Your answer: <RichText text={each.answer} plain /></span>
        </span>
      {/each}
    {/if}
  </span>
{/snippet}

<div class="head">
  <h2>
    {#if view.status === null}
      <span class="row-head">
        {@render name()}
        <span class="muted small">Not in this version of the app yet</span>
      </span>
    {:else}
      <button
        bind:this={toggle}
        type="button"
        class="row-head"
        data-group={view.card.group}
        aria-expanded={open}
        aria-controls={open ? `card-${at}` : undefined}
        onclick={ontoggle}
      >
        {#if tag}
          <span class="tag" class:bad={tag.bad} class:plain={answers && !tag.bad}>
            {#if tag.icon}<Icon name={tag.icon} />{/if}
            {tag.text}
          </span>
        {/if}
        {@render name()}
        {#if action}<span class="action">{action}</span>{/if}
        <Icon name={open ? 'up' : 'down'} />
      </button>
    {/if}
  </h2>
  {#if view.held}
    <button
      type="button"
      class="button side"
      aria-label="Undo card {at + 1}: {view.title.label}"
      onclick={onundo}
    >
      Undo
    </button>
  {:else if view.retry && !open}
    <button type="button" class="button side" aria-label="Try again: card {at + 1}" onclick={retry}>
      Try again
    </button>
  {/if}
</div>

<style>
  .head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: flex-end;
    gap: 0.5rem;
  }
  h2 {
    flex: 1 1 12rem;
    min-width: 0;
    margin: 0;
    font-size: 1rem;
    font-weight: 400;
  }
  .row-head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem;
    width: 100%;
    min-height: 56px;
    padding: 0.375rem 0.5rem;
    font: inherit;
    color: inherit;
    text-align: left;
    background: none;
    border: 0;
  }
  button.row-head {
    cursor: pointer;
  }
  .name {
    display: flex;
    flex-direction: column;
    flex: 1 1 6rem;
    min-width: 0;
    overflow-wrap: anywhere;
  }
  /* The answers in words need the width of the row. */
  .name.wide {
    flex-basis: 100%;
  }
  .kind {
    font-size: 0.875rem;
    color: var(--s-color-text-muted);
  }
  .answer {
    display: block;
    margin-top: 0.25rem;
    font-size: 0.95rem;
  }
  .given {
    display: block;
    font-weight: 600;
  }
  .action {
    color: var(--s-color-accent-text);
    font-weight: 600;
    text-decoration: underline;
  }
  .side {
    min-height: 48px;
    margin-right: 0.25rem;
  }
  :global(.path) .tag.plain {
    border-color: var(--s-color-line);
    background: var(--s-color-card);
    color: var(--s-color-text);
  }
  :global(.path) .tag.bad {
    border-color: var(--c-color-wrong);
    background: var(--c-color-wrong-fill);
    color: var(--c-color-wrong);
  }
</style>
