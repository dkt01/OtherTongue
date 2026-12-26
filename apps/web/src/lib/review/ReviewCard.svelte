<!--
  The open card of one group (design option B): "Not sure" and "Skip" stay at the top, then the
  context, then one part for each row.
-->
<script lang="ts">
  import {
    choiceOrders,
    contextOf,
    controlOf,
    given,
    hiddenFields,
    isListRow,
    partHead,
    refusedChoice,
    refusedText,
    type Card,
    type PartStatus,
  } from './cards';
  import ChoicePart from './ChoicePart.svelte';
  import Comments from './Comments.svelte';
  import Context from './Context.svelte';
  import type { AnswerDraft, AnswerState, CommentState } from './outbox.svelte';
  import SendNote from './SendNote.svelte';
  import SetText from './SetText.svelte';
  import type { Note } from './status';
  import TextPart from './TextPart.svelte';

  let {
    card,
    states,
    parts,
    notes,
    comments,
    closed,
    actions,
    onanswer,
    onhold,
    oncomment,
    onretry,
  }: {
    card: Card;
    /** What this page sent for each part. */
    states: (AnswerState | null)[];
    parts: PartStatus[];
    /** The line under each part: sent, or not sent. */
    notes: (Note | null)[];
    /** What this page sent as comments for each part. */
    comments: CommentState[][];
    /** The set takes no more answers. */
    closed: boolean;
    /** "Not sure" and "Skip" show. "My answers" has none. */
    actions: boolean;
    onanswer: (at: number, draft: Pick<AnswerDraft, 'kind' | 'choice' | 'text'>) => void;
    onhold: (kind: 'not_sure' | 'skipped') => void;
    oncomment: (at: number, text: string) => void;
    onretry: (at: number) => void;
  } = $props();

  /** The height of the sticky row. It wraps to more lines with large text. */
  let actionsHeight = $state(0);

  const hidden = $derived(hiddenFields(card.items, parts));
  const records = $derived(contextOf(card));
  const exported = $derived(parts.every((part) => part === 'exported'));

  const list = $derived(card.items.every(isListRow));
  // A card that closes and opens again is a new component, so its choices get a new order.
  const orderOf = choiceOrders(Math.random);
</script>

<div style:--actions-height={actionsHeight ? `${actionsHeight}px` : null}>
  {#if actions && !closed && !exported}
    <div class="card-actions" bind:offsetHeight={actionsHeight}>
      <button type="button" class="button" onclick={() => onhold('not_sure')}>Not sure</button>
      <button type="button" class="button" onclick={() => onhold('skipped')}>Skip</button>
    </div>
  {/if}
  {#if records.length > 0}
    <Context {records} {hidden} {list} />
  {/if}
  {#each card.items as item, at (item.item_id)}
    {@const answer = given(item, states[at]!)}
    {@const refused = refusedText(states[at]!)}
    {@const disabled = closed || parts[at] === 'exported'}
    {@const head = partHead(card.items, at)}
    <div class="part">
      <p class="kicker">{head.kicker}</p>
      {#if head.instructions.length > 0}
        <SetText blocks={head.instructions} />
      {/if}
      {#if parts[at] === 'exported'}
        <p class="notice">This answer is final. You cannot change it.</p>
      {/if}
      {#if controlOf(item) === 'text'}
        <TextPart
          {item}
          {answer}
          {refused}
          {disabled}
          ontext={(text) => onanswer(at, { kind: 'text', text })}
        />
      {:else}
        <ChoicePart
          {item}
          {orderOf}
          {answer}
          {refused}
          {disabled}
          refusedWith={refusedChoice(states[at]!)}
          onchoice={(choice, text) => onanswer(at, { kind: 'choice', choice, text })}
          onother={(text) => onanswer(at, { kind: 'other', text })}
        />
      {/if}
      {#if notes[at]}
        <SendNote note={notes[at]} name="this answer" onretry={() => onretry(at)} />
      {/if}
      {#if parts[at] === 'exported'}
        <Comments
          {item}
          sent={comments[at]!}
          {closed}
          oncomment={(text) => oncomment(at, text)}
          onretry={() => onretry(at)}
        />
      {/if}
    </div>
  {/each}
</div>

<style>
  /* It stays in view while the card scrolls. */
  .card-actions {
    position: sticky;
    top: 0;
    z-index: 2;
    display: flex;
    flex-wrap: wrap;
    gap: var(--c-space-2);
    justify-content: flex-end;
    margin-inline: calc(-1 * var(--c-space-3));
    padding: var(--c-space-2) var(--c-space-3);
    background: var(--s-color-accent-soft);
    border-bottom: var(--c-shape-line-thin) solid var(--s-color-line-soft);
  }
  .card-actions .button {
    min-height: var(--c-size-target-portal);
    min-width: 6rem;
  }
  /* On a short screen, the row must not take most of the view. */
  @media (max-height: 30rem) {
    .card-actions {
      position: static;
    }
  }
  .part + .part {
    border-top: var(--c-shape-line) solid var(--s-color-line-soft);
    margin-top: var(--c-space-4);
  }
</style>
