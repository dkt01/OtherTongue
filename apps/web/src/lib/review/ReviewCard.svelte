<!--
  The open card of one group (design option B): "Not sure" and "Skip" stay at the top, then the
  context, then one part for each row.
-->
<script lang="ts">
  import type { ReviewItem } from '../api/client';
  import {
    contextOf,
    controlOf,
    given,
    hiddenFields,
    isListRow,
    refusedChoice,
    refusedText,
    type Card,
    type PartStatus,
  } from './cards';
  import ChoicePart from './ChoicePart.svelte';
  import Context from './Context.svelte';
  import type { AnswerDraft, AnswerState } from './outbox.svelte';
  import SetText from './SetText.svelte';
  import TextPart from './TextPart.svelte';

  let {
    card,
    states,
    parts,
    closed,
    onanswer,
    onhold,
  }: {
    card: Card;
    /** What this page sent for each part. */
    states: (AnswerState | null)[];
    parts: PartStatus[];
    /** The set takes no more answers. */
    closed: boolean;
    onanswer: (at: number, draft: Pick<AnswerDraft, 'kind' | 'choice' | 'text'>) => void;
    onhold: (kind: 'not_sure' | 'skipped') => void;
  } = $props();

  const hidden = $derived(hiddenFields(card.items, parts));
  const records = $derived(contextOf(card));
  const exported = $derived(parts.every((part) => part === 'exported'));

  /** The instructions with no heading: the card has its own heading line. */
  const prose = (item: ReviewItem) => item.instructions.filter((block) => block.kind !== 'h');
  const text = (item: ReviewItem) => JSON.stringify(prose(item));
</script>

{#if !closed && !exported}
  <div class="card-actions">
    <button type="button" class="button" onclick={() => onhold('not_sure')}>Not sure</button>
    <button type="button" class="button" onclick={() => onhold('skipped')}>Skip</button>
  </div>
{/if}
{#if records.length > 0}
  <Context {records} {hidden} />
{/if}
{#each card.items as item, at (item.item_id)}
  {@const answer = given(item, states[at]!)}
  {@const refused = refusedText(states[at]!)}
  {@const disabled = closed || parts[at] === 'exported'}
  {@const listed = isListRow(item) || item.category === 'main-spelling'}
  {@const above = listed ? card.items[at - 1] : undefined}
  {@const count = card.items.length > 1 ? `part ${at + 1} of ${card.items.length}` : ''}
  <div class="part">
    <p class="kicker">
      {above?.heading === item.heading
        ? `Part ${at + 1} of ${card.items.length}`
        : [item.heading, count].filter(Boolean).join(' — ')}
    </p>
    {#if !above || text(above) !== text(item)}
      <SetText blocks={prose(item)} />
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
        {answer}
        {refused}
        {disabled}
        refusedWith={refusedChoice(states[at]!)}
        onchoice={(choice, text) => onanswer(at, { kind: 'choice', choice, text })}
        onother={(text) => onanswer(at, { kind: 'other', text })}
      />
    {/if}
  </div>
{/each}

<style>
  /* It stays in view while the card scrolls. */
  .card-actions {
    position: sticky;
    top: 0;
    z-index: 2;
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    justify-content: flex-end;
    margin-inline: -0.75rem;
    padding: 0.5rem 0.75rem;
    background: var(--selected);
    border-bottom: 1px solid var(--line);
  }
  .card-actions .button {
    min-height: 48px;
    min-width: 6rem;
    font-weight: 600;
  }
  /* On a short screen, the row must not take most of the view. */
  @media (max-height: 30rem) {
    .card-actions {
      position: static;
    }
  }
  .part + .part {
    border-top: 2px solid var(--line);
    margin-top: 1rem;
  }
</style>
