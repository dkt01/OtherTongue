<!--
  The line of one card in the list: its name and state, then "Undo" or "Try again". In
  "My answers" it also says the answers in words.
-->
<script lang="ts">
  import Icon from '../player/Icon.svelte';
  import type { CardStatus } from './cards';
  import RichText from './RichText.svelte';
  import type { HeadView } from './status';

  let {
    view,
    at,
    total,
    heading,
    tags,
    open,
    answers,
    closed,
    ontoggle,
    onundo,
    onretry,
  }: {
    view: HeadView;
    at: number;
    total: number;
    /** An audio card: its two lines, in place of "Card N of M" and the word. */
    heading?: { kind: string; name: string };
    /** An audio card has other words for some states. */
    tags?: Partial<Record<CardStatus, string>>;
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

  /**
   * The tag of the card. `tone` is the class for its colors: `bad` for a failure, `plain` in "My
   * answers", `ok` for "Done" in the queue. With no tone, a tag has the colors of a state that is
   * not final.
   */
  const tag = $derived.by(() => {
    if (view.refused) return { text: 'Check your text', icon: 'alert' as const, tone: 'bad' };
    if (view.note?.tone === 'bad') return { text: 'Not sent', icon: 'alert' as const, tone: 'bad' };
    const done = view.status === 'done';
    const tone = answers ? 'plain' : done ? 'ok' : '';
    if (answers && view.status !== 'exported') {
      return view.note?.tone === 'wait'
        ? { text: 'Sending', icon: null, tone }
        : { text: 'Sent', icon: 'check' as const, tone };
    }
    const text = view.status ? (tags?.[view.status] ?? TAGS[view.status]) : '';
    return text ? { text, icon: done ? ('check' as const) : null, tone } : null;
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
    {#if heading}
      <span class="kind">{heading.kind}</span>
      <span>{heading.name}</span>
      {#if answers}<span class="given">Answered</span>{/if}
    {:else}
      <span class="kind">Card {at + 1} of {total} · {view.title.label}</span>
      {#if view.title.word}<span class="word" lang="te">{view.title.word}</span>{/if}
    {/if}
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
          <span class="tag {tag.tone}">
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
    <button
      type="button"
      class="button side"
      aria-label="Try again: {heading ? heading.name : `card ${at + 1}`}"
      onclick={retry}
    >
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
    gap: var(--c-space-2);
  }
  h2 {
    flex: 1 1 12rem;
    min-width: 0;
    margin: 0;
    font-size: var(--c-type-size-body);
    font-weight: var(--c-type-weight-body);
  }
  /* The round corners are for the focus ring: it follows the shape of the card. */
  .row-head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--c-space-2);
    width: 100%;
    min-height: var(--c-size-control-large);
    padding: 0.375rem var(--c-space-3);
    font: inherit;
    color: inherit;
    text-align: left;
    background: none;
    border: 0;
    border-radius: var(--c-shape-radius-card);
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
    font-size: var(--c-type-size-meta);
    color: var(--s-color-text-muted);
  }
  .answer {
    display: block;
    margin-top: var(--c-space-1);
    font-size: var(--c-type-size-small);
  }
  .given {
    display: block;
    font-weight: var(--c-type-weight-strong);
  }
  .action {
    color: var(--s-color-accent-text);
    font-weight: var(--c-type-weight-strong);
    text-decoration: underline;
    text-underline-offset: 0.2em;
  }
  /* Inside the round corner of the card, also when it is alone on its line. */
  .head .side {
    min-height: var(--c-size-target-portal);
    margin: 0 var(--c-space-2) 0.375rem 0;
  }
  /* A tag (docs/design-standard/components/actions.md, "Tag"): a pill with an edge in the color
     of its text. With no other class it has the colors of a state that is not final. */
  :global(.path) .tag {
    display: inline-flex;
    align-items: center;
    gap: var(--c-space-1);
    padding: 0 var(--c-space-2);
    border: var(--c-shape-line-thin) solid;
    border-radius: var(--c-shape-radius-chip);
    font-size: var(--c-type-size-label);
    white-space: nowrap;
  }
  :global(.path) .tag.ok {
    background: var(--c-color-ok-fill);
    color: var(--c-color-ok);
  }
  :global(.path) .tag.plain {
    background: var(--s-color-card);
    color: var(--s-color-text);
  }
  :global(.path) .tag.bad {
    background: var(--c-color-wrong-fill);
    color: var(--c-color-wrong);
  }
</style>
