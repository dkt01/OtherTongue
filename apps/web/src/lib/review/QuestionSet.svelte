<!--
  The queue of design option B: the cards of one set as a list, where a card opens in place. The
  page opens at the next card with no answer. All items of the set come in one response, so the
  next card opens with no wait. Each answer goes to the outbox.
-->
<script lang="ts">
  import { onDestroy, onMount, tick } from 'svelte';
  import type { ReviewQueue } from '../api/client';
  import { getAuth } from '../auth/auth.svelte';
  import Icon from '../player/Icon.svelte';
  import {
    cardsOf,
    cardStatus,
    cardTitle,
    hiddenFields,
    isSupported,
    nextCard,
    partStatus,
    pickAssignment,
    targets,
    waits,
    type Card,
    type CardStatus,
  } from './cards';
  import { loadItems, type ItemsState } from './load';
  import type { AnswerDraft } from './outbox.svelte';
  import ReviewCard from './ReviewCard.svelte';
  import SetText from './SetText.svelte';
  import { getOutbox } from './store.svelte';

  let {
    queue,
    onqueue,
    onrefused,
  }: {
    queue: ReviewQueue;
    /** Read the queue again: it does not fit what the server has now. */
    onqueue: () => void;
    onrefused: (kind: 'notReviewer' | 'updateNeeded') => void;
  } = $props();

  const TAGS: Record<CardStatus, string> = {
    open: '',
    done: 'Done',
    notSure: 'Not sure',
    skipped: 'Skipped',
    exported: 'Collected',
  };

  const auth = getAuth();
  const outbox = getOutbox();

  let assignmentId = $state<string | null>(null);
  let loaded = $state.raw<ItemsState | null>(null);
  let openGroup = $state<string | null>(null);
  let intro = $state(true);
  /** For the live region. Each text names its card, so the next one differs. */
  let said = $state('');
  let list = $state<HTMLElement>();
  let end = $state<HTMLElement>();
  let failedHeading = $state<HTMLElement>();
  /** The last read that started: an older one that ends later does not count. */
  let reads = 0;

  const set = $derived(loaded?.kind === 'ready' ? loaded.set : null);
  const cards = $derived(set ? cardsOf(set.items) : []);
  const views = $derived(
    cards.map((card) => {
      const states = card.items.map((item) => outbox.answerState(assignmentId!, item.item_id));
      const parts = card.items.map((item, at) => partStatus(item, states[at]!));
      const supported = isSupported(card);
      return {
        card,
        states,
        parts,
        status: supported ? cardStatus(parts) : null,
        title: cardTitle(card, hiddenFields(card.items, parts)),
        held: states.some((state) => state?.state === 'held'),
        refused: states.some(
          (state) => state?.state === 'notSent' && !state.retry && state.code === 'invalid_text',
        ),
      };
    }),
  );
  const count = (status: CardStatus | null) =>
    views.filter((view) => view.status === status).length;
  const finished = $derived(set !== null && openGroup === null && count('open') === 0);
  const endTitle = $derived.by(() => {
    if (count('skipped') > 0) return 'You went through all the questions';
    return count(null) > 0
      ? 'You answered all the questions that this version can show'
      : 'Everything is answered';
  });

  const groupHeading = (group: string | null) =>
    list?.querySelector<HTMLButtonElement>(`button[data-group="${CSS.escape(group ?? '')}"]`);

  /** Puts a card at the top of the view and the focus on its heading. */
  async function focusCard(group: string | null) {
    await tick();
    const target = group === null ? end : groupHeading(group);
    target?.scrollIntoView({ block: 'start' });
    target?.focus({ preventScroll: true });
  }

  async function read() {
    const asked = assignmentId!;
    const mine = ++reads;
    const mark = outbox.mark();
    const result = await loadItems(asked);
    if (mine !== reads) return;
    if (result.kind === 'signIn') await auth.refresh();
    else if (result.kind === 'notReviewer' || result.kind === 'updateNeeded') {
      onrefused(result.kind);
      return;
    } else if (result.kind === 'gone') onqueue();
    const first = loaded?.kind !== 'ready';
    // A failed read after a good one keeps the cards.
    if (result.kind !== 'ready') {
      if (first) loaded = result.kind === 'signIn' ? { kind: 'error' } : result;
      return;
    }
    loaded = result;
    outbox.forgetSettled(asked, mark);
    if (first) {
      const at = nextCard(
        views.map((view) => view.status),
        -1,
      );
      openGroup = at === null ? null : views[at]!.card.group;
    }
  }

  function show(id: string | null) {
    assignmentId = id;
    loaded = null;
    openGroup = null;
    intro = true;
    said = '';
    if (id) void read();
  }

  function choose(id: string) {
    if (id === assignmentId) return;
    outbox.actedOn(id);
    show(id);
  }

  async function retry() {
    loaded = null;
    await read();
    await tick();
    if (loaded) await (set ? focusCard(openGroup) : failedHeading?.focus());
  }

  function toggle(card: Card, held: boolean) {
    if (openGroup === card.group) {
      openGroup = null;
      return;
    }
    // To another card: the Undo of an earlier one ends. The Undo of this one stays.
    if (!held) outbox.actedOn(assignmentId!);
    openGroup = card.group;
    void focusCard(card.group);
  }

  /** Closes the card `at` and opens the next one. */
  function move(at: number, what: string) {
    const next = nextCard(
      views.map((view) => view.status),
      at,
    );
    openGroup = next === null ? null : views[next]!.card.group;
    said = `Card ${at + 1}: ${what}. ${next === null ? 'No more cards are open.' : `Card ${next + 1} of ${views.length} is open.`}`;
    void focusCard(openGroup);
  }

  const draftFor = (card: Card, part: number) => ({
    assignmentId: assignmentId!,
    itemId: card.items[part]!.item_id,
    shown: card.items[part]!.answer?.client_answer_id ?? null,
  });

  function answer(at: number, part: number, draft: Pick<AnswerDraft, 'kind' | 'choice' | 'text'>) {
    const { card } = views[at]!;
    const hiddenBefore = hiddenFields(card.items, views[at]!.parts).size;
    // The field checked the text already.
    if (!outbox.answer({ ...draftFor(card, part), ...draft }).ok) return;
    const { parts } = views[at]!;
    if (!parts.some(waits)) return move(at, 'answered');
    const revealed = hiddenFields(card.items, parts).size < hiddenBefore;
    said = `Card ${at + 1}: part ${part + 1} answered.${revealed ? ' More context shows now.' : ''}`;
  }

  /** "Not sure" or "Skip": each open part of the card, with one Undo. */
  function hold(at: number, kind: 'not_sure' | 'skipped') {
    const { card, parts } = views[at]!;
    targets(parts).forEach((part, nth) => {
      outbox.answer({ ...draftFor(card, part), kind }, nth > 0);
    });
    move(at, `${kind === 'skipped' ? 'skipped' : 'not sure'}. Undo is available`);
  }

  function undo(at: number) {
    const { card } = views[at]!;
    for (const item of card.items) outbox.undo(assignmentId!, item.item_id);
    openGroup = card.group;
    said = `Card ${at + 1}: undone. It is open again.`;
    void focusCard(card.group);
  }

  function closeIntro() {
    intro = false;
    void focusCard(openGroup);
  }

  // The set that shows can leave the queue.
  $effect(() => {
    const ids = queue.assignments.map((each) => each.assignment_id);
    if (assignmentId !== null && !ids.includes(assignmentId)) {
      show(pickAssignment(queue.assignments));
    }
  });

  onMount(() => {
    show(pickAssignment(queue.assignments));
    return outbox.subscribe((event) => {
      if (event.type === 'items' && event.assignmentId === assignmentId) void read();
    });
  });

  // The Undo goes with the page, so the held answers go.
  onDestroy(() => outbox.releaseHeld());
</script>

<svelte:window ononline={() => loaded?.kind === 'offline' && void retry()} />

<!-- Always in the page, so that a screen reader says the text when it comes. -->
<p class="visually-hidden" role="status">{said}</p>

{#if queue.assignments.length === 0}
  <p>There are no questions for you yet.</p>
{:else}
  {#if queue.assignments.length > 1}
    <nav aria-label="Question sets" class="sets">
      {#each queue.assignments as each (each.assignment_id)}
        <button
          type="button"
          class="button"
          aria-current={each.assignment_id === assignmentId ? 'true' : undefined}
          onclick={() => choose(each.assignment_id)}
        >
          Set {each.batch_number}
        </button>
      {/each}
    </nav>
  {/if}
  {#if loaded === null}
    <div class="skeleton" aria-hidden="true"></div>
    <div class="skeleton" aria-hidden="true"></div>
    <p class="muted" role="status">Loading the questions…</p>
  {:else if loaded.kind !== 'ready'}
    <h2 tabindex="-1" bind:this={failedHeading}>
      {loaded.kind === 'offline' ? 'You are offline' : 'The questions did not load'}
    </h2>
    <p role="alert">
      {loaded.kind === 'offline'
        ? 'Connect to the internet, then try again.'
        : 'Something went wrong. Try again in a moment.'}
    </p>
    <button type="button" class="button primary" onclick={retry}>Try again</button>
  {:else}
    <p class="muted"><SetText blocks={[{ kind: 'p', text: loaded.set.title }]} /></p>
    {#if loaded.set.closed}
      <p class="notice">This question set is closed. You cannot change the answers.</p>
    {/if}
    {#if intro && loaded.set.intro.length > 0}
      <section aria-label="About these questions" class="notice">
        <SetText blocks={loaded.set.intro} />
        <button type="button" class="button" onclick={closeIntro}>Close</button>
      </section>
    {/if}
    {#if loaded.set.items.length === 0}
      <p>There are no questions in this set.</p>
    {/if}
    <ul class="cards" bind:this={list}>
      {#each views as view, at (view.card.group)}
        {@const open = openGroup === view.card.group && view.status !== null}
        <li class:open>
          <div class="head">
            <h2>
              {#snippet name()}
                <span class="name">
                  <span class="kind">Card {at + 1} of {views.length} · {view.title.label}</span>
                  {#if view.title.word}<span class="word" lang="te">{view.title.word}</span>{/if}
                </span>
              {/snippet}
              {#if view.status === null}
                <span class="row-head">
                  {@render name()}
                  <span class="muted small">Not in this version of the app yet</span>
                </span>
              {:else}
                <button
                  type="button"
                  class="row-head"
                  data-group={view.card.group}
                  aria-expanded={open}
                  aria-controls={open ? `card-${at}` : undefined}
                  onclick={() => toggle(view.card, view.held)}
                >
                  {#if view.refused}
                    <span class="tag">Check your text</span>
                  {:else if TAGS[view.status]}
                    <span class="tag">
                      {#if view.status === 'done'}<Icon name="check" />{/if}
                      {TAGS[view.status]}
                    </span>
                  {/if}
                  {@render name()}
                </button>
              {/if}
            </h2>
            {#if view.held}
              <button
                type="button"
                class="button undo"
                aria-label="Undo card {at + 1}: {view.title.label}"
                onclick={() => undo(at)}
              >
                Undo
              </button>
            {/if}
          </div>
          {#if open}
            <div class="body" id="card-{at}">
              <ReviewCard
                card={view.card}
                states={view.states}
                parts={view.parts}
                closed={loaded.set.closed}
                onanswer={(part, draft) => answer(at, part, draft)}
                onhold={(kind) => hold(at, kind)}
              />
            </div>
          {/if}
        </li>
      {/each}
    </ul>
    {#if finished && loaded.set.items.length > 0}
      <h2 tabindex="-1" bind:this={end}>{endTitle}</h2>
      <p>
        {count('skipped') > 0
          ? 'Thank you. The skipped questions stay in the list.'
          : 'Thank you. There are no more questions for now.'}
      </p>
    {/if}
  {/if}
{/if}

<style>
  .sets {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
  }
  .sets [aria-current='true'] {
    background: var(--selected);
    border-width: 3px;
    border-color: var(--accent);
    font-weight: 600;
  }
  .cards {
    list-style: none;
    margin: 0.5rem 0;
    padding: 0;
  }
  li {
    border-bottom: 1px solid var(--line);
  }
  li.open {
    border: 3px solid var(--accent);
    border-radius: var(--radius);
    margin: 0.5rem 0;
  }
  .head {
    display: flex;
    align-items: center;
    gap: 0.5rem;
  }
  li.open .head {
    background: var(--selected);
  }
  .head h2 {
    flex: 1;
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
    flex: 1 1 10rem;
    min-width: 0;
  }
  .kind {
    font-size: 0.875rem;
    color: var(--muted);
  }
  li.open .kind {
    color: var(--fg);
    font-weight: 600;
  }
  .undo {
    min-height: 48px;
    margin-right: 0.25rem;
  }
  .body {
    padding: 0 0.75rem 0.75rem;
  }
  @media (forced-colors: active) {
    li.open {
      border-color: Highlight;
    }
  }
</style>
