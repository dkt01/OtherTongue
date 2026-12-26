<!--
  The queue of design option B: the cards of one set as a list, where a card opens in place. The
  page opens at the next card with no answer. All items of the set come in one response, so the
  next card opens with no wait. Each answer goes to the outbox. "My answers" is a second view of
  the same list (section 8, rule 14): the cards with an answer.
-->
<script lang="ts">
  import { onDestroy, onMount, tick, untrack } from 'svelte';
  import { SvelteMap } from 'svelte/reactivity';
  import type { ReviewQueue } from '../api/client';
  import { getAuth } from '../auth/auth.svelte';
  import CardHead from './CardHead.svelte';
  import {
    cardsOf,
    endText,
    hiddenFields,
    nextCard,
    pickAssignment,
    targets,
    waits,
    type Card,
  } from './cards';
  import { loadItems, type ItemsState } from './load';
  import type { AnswerDraft } from './outbox.svelte';
  import ReviewCard from './ReviewCard.svelte';
  import SetText from './SetText.svelte';
  import { failuresOf, isAnswered, progressOf, viewOf } from './status';
  import { getOutbox } from './store.svelte';

  let {
    queue,
    onqueue,
    onrefused,
    answers = $bindable(false),
  }: {
    queue: ReviewQueue;
    /** "My answers" shows, and not the queue. */
    answers?: boolean;
    /** Read the queue again: it does not fit what the server has now. */
    onqueue: () => void;
    onrefused: (kind: 'notReviewer' | 'updateNeeded') => void;
  } = $props();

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
  let title = $state<HTMLElement>();
  /** "Try again" runs. The button stays in the page, so it keeps the focus. */
  let retrying = $state(false);
  /** The last read that started: an older one that ends later does not count. */
  let reads = 0;
  /** The refusals that the outbox forgot after a new read of the items, by item. */
  const refusals = new SvelteMap<string, string>();
  /** For the alert region: the answers and comments that were not sent now. */
  let failed = $state('');
  let failing: string[] = [];

  const set = $derived(loaded?.kind === 'ready' ? loaded.set : null);
  const cards = $derived(set ? cardsOf(set.items) : []);
  const views = $derived(
    cards.map((card) =>
      viewOf(
        card,
        card.items.map((item) => outbox.answerState(assignmentId!, item.item_id)),
        card.items.map((item) => outbox.comments(assignmentId!, item.item_id)),
        refusals,
      ),
    ),
  );
  const listed = $derived(
    views
      .map((view, at) => ({ view, at }))
      .filter(({ view }) => !answers || (view.status !== null && isAnswered(view.parts))),
  );
  const finished = $derived(
    !answers && set !== null && openGroup === null && !views.some((view) => view.status === 'open'),
  );
  const ending = $derived(endText(views.map((view) => view.status)));
  const progress = $derived(progressOf(views));
  /** The one card with an Undo, and the open card. */
  const heldAt = $derived(views.findIndex((view) => view.held));
  const openAt = $derived(views.findIndex((view) => view.card.group === openGroup));
  /**
   * The Undo at the end of the line of a card stays in view only when that card is just above
   * the next one. If not, a second Undo goes where the focus goes.
   */
  const farUndo = $derived(
    heldAt >= 0 &&
      (openAt >= 0
        ? heldAt !== openAt && heldAt !== openAt - 1
        : finished && heldAt !== views.length - 1),
  );

  const groupHeading = (group: string | null) =>
    list?.querySelector<HTMLButtonElement>(`button[data-group="${CSS.escape(group ?? '')}"]`);

  /**
   * Puts the focus on the heading of a card, and the card at the top of the view. `keep`: the
   * card with the Undo. When it is near above, it goes to the top, so that the Undo stays in view.
   */
  async function focusCard(group: string | null, keep: string | null = null) {
    await tick();
    const target = group === null ? (end ?? title) : groupHeading(group);
    const kept = keep === null ? null : groupHeading(keep)?.closest('li');
    const gap =
      kept && target ? target.getBoundingClientRect().top - kept.getBoundingClientRect().top : -1;
    const top = gap >= 0 && gap < window.innerHeight / 2 ? kept : target;
    top?.scrollIntoView({ block: 'start' });
    target?.focus({ preventScroll: true });
  }

  /** A text that repeats gets a space at its end, so that a screen reader says it again. */
  function say(text: string) {
    said = said === text ? `${text}\u00a0` : text;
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
    const wasOpen = set?.closed === false;
    // A failed read after a good one keeps the cards.
    if (result.kind !== 'ready') {
      if (first) loaded = result.kind === 'signIn' ? { kind: 'error' } : result;
      return;
    }
    loaded = result;
    for (const item of result.set.items) {
      const state = outbox.answerState(asked, item.item_id);
      if (state?.state === 'notSent' && !state.retry) refusals.set(item.item_id, state.code);
    }
    outbox.forgetSettled(asked, mark);
    if (first && !answers) {
      const at = openNext();
      // Resume: a card further down comes into view.
      if (at !== null && at > 0) await focusCard(openGroup);
    }
    // The set closed now: the controls go off, and the one with the focus can be among them.
    if (wasOpen && result.set.closed) {
      await tick();
      const active = document.activeElement;
      if (!active || active === document.body || active.closest(':disabled')) {
        await focusCard(openGroup);
      }
    }
  }

  /** Opens the next card with no answer, as at the start of a visit. */
  function openNext() {
    const at = nextCard(
      views.map((view) => view.status),
      -1,
    );
    openGroup = at === null ? null : views[at]!.card.group;
    return at;
  }

  function showView(mine: boolean) {
    if (mine === answers) return;
    // The Undo goes with the view.
    if (assignmentId !== null) outbox.actedOn(assignmentId);
    answers = mine;
    said = '';
    if (mine) openGroup = null;
    else openNext();
  }

  function show(id: string | null) {
    assignmentId = id;
    loaded = null;
    openGroup = null;
    intro = true;
    retrying = false;
    said = '';
    refusals.clear();
    if (id) void read();
  }

  function choose(id: string) {
    if (id === assignmentId) return;
    outbox.actedOn(id);
    show(id);
  }

  async function retry() {
    if (retrying) return;
    retrying = true;
    await read();
    retrying = false;
    if (set) await focusCard(openGroup);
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

  /** Closes the card `at` and opens the next one. `held`: the card `at` has an Undo. */
  function move(at: number, what: string, held = false) {
    const next = nextCard(
      views.map((view) => view.status),
      at,
    );
    openGroup = next === null ? null : views[next]!.card.group;
    say(
      `Card ${at + 1}: ${what}. ${next === null ? 'No more cards are open.' : `Card ${next + 1} of ${views.length} is open.`}`,
    );
    void focusCard(openGroup, held ? views[at]!.card.group : null);
  }

  const draftFor = (card: Card, part: number) => ({
    assignmentId: assignmentId!,
    itemId: card.items[part]!.item_id,
    shown: card.items[part]!.answer?.client_answer_id ?? null,
  });

  const itemIds = (card: Card) => card.items.map((item) => item.item_id);

  function answer(at: number, part: number, draft: Pick<AnswerDraft, 'kind' | 'choice' | 'text'>) {
    const { card, parts: before } = views[at]!;
    const hiddenBefore = hiddenFields(card.items, before).size;
    const verb = waits(before[part]!) ? 'answered' : 'changed';
    // The field checked the text already.
    if (!outbox.answer({ ...draftFor(card, part), ...draft }, itemIds(card)).ok) return;
    refusals.delete(card.items[part]!.item_id);
    const { parts } = views[at]!;
    // "My answers" keeps the card open: the next one is not what the reviewer came for.
    if (!answers && !parts.some(waits)) return move(at, 'answered');
    const revealed = hiddenFields(card.items, parts).size < hiddenBefore;
    say(`Card ${at + 1}: part ${part + 1} ${verb}.${revealed ? ' More context shows now.' : ''}`);
  }

  /** "Not sure" or "Skip": each open part of the card, with one Undo. */
  function hold(at: number, kind: 'not_sure' | 'skipped') {
    const { card, parts } = views[at]!;
    const asked = targets(parts, kind);
    for (const part of asked) {
      outbox.answer({ ...draftFor(card, part), kind }, itemIds(card));
      refusals.delete(card.items[part]!.item_id);
    }
    // "Skip" on a card with no waiting part sends nothing: it only goes to the next card.
    if (asked.length === 0) return move(at, 'not changed');
    move(at, `${kind === 'skipped' ? 'skipped' : 'not sure'}. Undo is available`, true);
  }

  function undo(at: number) {
    const { card } = views[at]!;
    for (const item of card.items) outbox.undo(assignmentId!, item.item_id);
    openGroup = card.group;
    say(`Card ${at + 1}: undone. It is open again.`);
    void focusCard(card.group);
  }

  function comment(at: number, part: number, text: string) {
    const { item_id: itemId } = views[at]!.card.items[part]!;
    if (!outbox.comment({ assignmentId: assignmentId!, itemId, text }).ok) return;
    say(`Card ${at + 1}: comment added.`);
  }

  /** The same keys and bodies go again. */
  function resend(card: Card) {
    for (const item of card.items) outbox.retry(assignmentId!, item.item_id);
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

  // A new failure is said one time. A retry that fails again is new again.
  $effect(() => {
    const now = failuresOf(views);
    untrack(() => {
      const fresh = now.filter((each) => !failing.includes(each.id));
      failing = now.map((each) => each.id);
      if (fresh.length > 0) failed = fresh.map((each) => each.text).join(' ');
      else if (now.length === 0) failed = '';
    });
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
<p class="visually-hidden" role="alert">{failed}</p>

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
    <h2>{loaded.kind === 'offline' ? 'You are offline' : 'The questions did not load'}</h2>
    <p role="alert">
      {#if !retrying}
        {loaded.kind === 'offline'
          ? 'Connect to the internet, then try again.'
          : 'Something went wrong. Wait a short time, then try again.'}
      {/if}
    </p>
    <button
      type="button"
      class="button primary"
      aria-disabled={retrying ? 'true' : undefined}
      onclick={retry}
    >
      Try again
    </button>
    <p class="muted" role="status">{retrying ? 'Loading…' : ''}</p>
  {:else}
    <nav aria-label="Views" class="views">
      <button
        type="button"
        class="button"
        aria-current={answers ? undefined : 'page'}
        onclick={() => showView(false)}
      >
        Queue
      </button>
      <button
        type="button"
        class="button"
        aria-current={answers ? 'page' : undefined}
        onclick={() => showView(true)}
      >
        My answers
      </button>
    </nav>
    <div class="muted" tabindex="-1" bind:this={title}>
      <SetText blocks={[{ kind: 'p', text: loaded.set.title }]} />
    </div>
    <!-- Always in the page, so that a screen reader says it when the set closes. -->
    <div role="status">
      {#if loaded.set.closed}
        <p class="notice">This question set is closed. You cannot change the answers.</p>
      {/if}
    </div>
    {#if answers}
      {#if listed.length === 0}
        <p>You have no answers in this set yet.</p>
      {:else if !loaded.set.closed}
        <p class="muted">You can change an answer until the team collects it.</p>
      {/if}
    {:else}
      {#if progress.total > 0}
        <div class="progress">
          <progress max={progress.total} value={progress.done} aria-label="Cards answered"
          ></progress>
          <p>
            {progress.done} of {progress.total} cards answered.
            {#if progress.minutes > 0 && !loaded.set.closed}About {progress.minutes} min left.{/if}
          </p>
        </div>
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
    {/if}
    <ul class="cards" bind:this={list}>
      {#each listed as { view, at } (view.card.group)}
        {@const open = openGroup === view.card.group && view.status !== null}
        <li class:open>
          <CardHead
            {view}
            {at}
            total={views.length}
            {open}
            {answers}
            closed={loaded.set.closed}
            ontoggle={() => toggle(view.card, view.held)}
            onundo={() => undo(at)}
            onretry={() => resend(view.card)}
          />
          {#if open}
            {#if farUndo}
              <p class="far-undo">{@render undoButton(heldAt)}</p>
            {/if}
            <div class="body" id="card-{at}">
              <ReviewCard
                card={view.card}
                states={view.states}
                parts={view.parts}
                notes={view.notes}
                comments={view.comments}
                closed={loaded.set.closed}
                actions={!answers}
                onanswer={(part, draft) => answer(at, part, draft)}
                onhold={(kind) => hold(at, kind)}
                oncomment={(part, text) => comment(at, part, text)}
                onretry={(part) => outbox.retry(assignmentId!, view.card.items[part]!.item_id)}
              />
            </div>
          {/if}
        </li>
      {/each}
    </ul>
    {#if finished && loaded.set.items.length > 0}
      <h2 tabindex="-1" bind:this={end}>{ending.title}</h2>
      <p>{ending.body}</p>
      {#if farUndo}
        <p>{@render undoButton(heldAt)}</p>
      {/if}
    {/if}
  {/if}
{/if}

{#snippet undoButton(at: number)}
  <button type="button" class="button" onclick={() => undo(at)}>Undo card {at + 1}</button>
{/snippet}

<style>
  /* The look: docs/design-standard/components/content.md, "Review portal card". */
  .sets,
  .views {
    display: flex;
    flex-wrap: wrap;
    gap: var(--c-space-2);
    margin-bottom: var(--c-space-2);
  }
  .views .button {
    flex: 1 1 8rem;
    min-height: var(--c-size-target-portal);
  }
  .sets [aria-current='true'],
  .views [aria-current='page'] {
    background: var(--s-color-accent-soft);
    border-width: var(--c-shape-line-strong);
    border-color: var(--s-color-accent);
  }
  /* A pill. With forced colors its fills are `Highlight` and `Canvas`, so it gets an edge. */
  .progress progress {
    appearance: none;
    display: block;
    width: 100%;
    height: 0.75rem;
    border: 0;
    border-radius: var(--c-shape-radius-chip);
    background: var(--s-color-track);
    overflow: hidden;
  }
  .progress progress::-webkit-progress-bar {
    background: var(--s-color-track);
  }
  .progress progress::-webkit-progress-value {
    border-radius: var(--c-shape-radius-chip);
    background: var(--s-color-accent);
  }
  .progress progress::-moz-progress-bar {
    border-radius: var(--c-shape-radius-chip);
    background: var(--s-color-accent);
  }
  .progress p {
    margin: var(--c-space-1) 0;
  }
  .far-undo {
    margin: var(--c-space-2) var(--c-space-3);
  }
  .cards {
    display: grid;
    gap: var(--c-space-2);
    list-style: none;
    margin: var(--c-space-2) 0;
    padding: 0;
  }
  /* A card does not clip its content, so the focus ring of its row is fully in view. */
  li {
    min-width: 0;
    border: var(--c-shape-line-thin) solid var(--s-color-line-soft);
    border-radius: var(--c-shape-radius-card);
    background: var(--s-color-card);
  }
  /* The word of the open card reads the width of the card as 100cqi (Context.svelte). */
  li.open {
    container-type: inline-size;
    border: var(--c-shape-line-strong) solid var(--s-color-accent);
  }
  /* The fill follows the round top corners of the card, inside its edge. */
  li.open > :global(.head) {
    --_inner: calc(var(--c-shape-radius-card) - var(--c-shape-line-strong));
    background: var(--s-color-accent-soft);
    border-radius: var(--_inner) var(--_inner) 0 0;
  }
  li.open :global(.kind) {
    color: var(--s-color-text);
    font-weight: var(--c-type-weight-strong);
  }
  .body {
    padding: 0 var(--c-space-3) var(--c-space-3);
  }
  /* The sticky "Not sure" and "Skip" row must not hide the control that has the focus. */
  .body :global(:is(button, input, textarea, a):not(.card-actions *)) {
    scroll-margin-top: calc(var(--actions-height, 6rem) + 0.5rem);
  }
  @media (forced-colors: active) {
    .progress progress {
      border: 1px solid CanvasText;
    }
    li.open {
      border-color: Highlight;
    }
  }
</style>
