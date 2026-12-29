<!--
  The queue of an audio set (design option B; ADR-0019): one card for each clip, or for each group.
  A card shows its clip numbers only, and "Answered": never a score, a verdict or the Telugu text.
  Undo opens the clips again, and the next save replaces the answer.
-->
<script lang="ts">
  import { onMount, tick, untrack } from 'svelte';
  import type { SvelteMap } from 'svelte/reactivity';
  import type { AudioItems, ReviewItems } from '../api/client';
  import { getAuth } from '../auth/auth.svelte';
  import { clipCards, clipName, clipStatus, type ClipAnswer, type ClipCard } from './audio';
  import AudioCard from './AudioCard.svelte';
  import './card-list.css';
  import CardHead from './CardHead.svelte';
  import { endText, nextCard } from './cards';
  import type { ClipResult } from './clip-load';
  import SendNote from './SendNote.svelte';
  import { noteOf, progressOf, worst, type HeadView, type Note } from './status';
  import { getOutbox } from './store.svelte';

  let {
    assignmentId,
    set,
    audio,
    answers,
    refusals,
    onread,
    onqueue,
    onrefused,
  }: {
    assignmentId: string;
    set: ReviewItems;
    audio: AudioItems;
    /** The list is "My answers". */
    answers: boolean;
    /** The refusals that the outbox forgot after a new read of the items, by item. */
    refusals: SvelteMap<string, string>;
    /** Read the items again: the set does not fit what the server has now. */
    onread: () => void;
    onqueue: () => void;
    onrefused: (kind: 'notReviewer' | 'updateNeeded') => void;
  } = $props();

  const auth = getAuth();
  const outbox = getOutbox();

  let openKey = $state<string | null>(null);
  /** For the live region. */
  let said = $state('');
  /** For the alert region: the answers that were not sent now. */
  let failed = $state('');
  let failing: string[] = [];
  /** The last save, "Not sure" or "Skip", for "Undo". */
  let last = $state.raw<{ key: string; text: string; name: string } | null>(null);
  let list = $state<HTMLElement>();
  let end = $state<HTMLElement>();

  const cards = $derived(clipCards(audio.items));

  function noteFor(itemId: string, sent: boolean): Note | null {
    const local = outbox.answerState(assignmentId, itemId);
    if (local) return noteOf(local);
    const code = refusals.get(itemId);
    if (code) return noteOf({ state: 'notSent', retry: false, code });
    return sent ? noteOf({ state: 'sent' }) : null;
  }

  const views = $derived(
    cards.map((card) => {
      const states = card.clips.map((clip) => outbox.answerState(assignmentId, clip.item_id));
      const notes = card.clips.map((clip) => noteFor(clip.item_id, clip.state === 'sent'));
      const head: HeadView = {
        card: { group: card.key },
        title: { label: clipName(card), word: null },
        status: clipStatus(card, states),
        refused: false,
        note: worst(notes),
        retry: notes.some((note) => note?.retry),
        // "Undo" is in the next card (design screen 11).
        held: false,
        answers: [],
      };
      return { card, states, head };
    }),
  );
  const listed = $derived(
    views
      .map((view, at) => ({ view, at }))
      .filter(({ view }) => !answers || view.head.status !== 'open'),
  );
  const finished = $derived(
    !answers && openKey === null && !views.some((view) => view.head.status === 'open'),
  );
  const ending = $derived(endText(views.map((view) => view.head.status)));
  const progress = $derived(
    progressOf(
      views.map(({ card, head }) => ({
        status: head.status,
        parts: card.clips.map(() => (head.status === 'open' ? 'open' : 'answered')),
      })),
    ),
  );

  const TAGS = { done: 'Answered', notSure: 'Answered' };

  function say(text: string) {
    said = said === text ? `${text}\u00a0` : text;
  }

  const headingOf = (key: string | null) =>
    list?.querySelector<HTMLButtonElement>(`button[data-group="${CSS.escape(key ?? '')}"]`);

  async function focusCard(key: string | null) {
    await tick();
    const target = key === null ? end : headingOf(key);
    target?.scrollIntoView({ block: 'start' });
    target?.focus({ preventScroll: true });
  }

  function open(key: string) {
    openKey = key;
    void focusCard(key);
  }

  function toggle(key: string) {
    if (openKey === key) {
      openKey = null;
      return;
    }
    outbox.actedOn(assignmentId);
    open(key);
  }

  /** Closes the card `at` and opens the next one. */
  function move(at: number, what: string) {
    const next = nextCard(
      views.map((view) => view.head.status),
      at,
    );
    const target = next === null ? null : views[next]!.card;
    openKey = target?.key ?? null;
    say(
      `${clipName(views[at]!.card)} ${what}. ${target ? `${clipName(target)} open.` : 'No more clips are open.'}`,
    );
    void focusCard(openKey);
  }

  const ids = (card: ClipCard) => card.clips.map((clip) => clip.item_id);

  const draft = (card: ClipCard, itemId: string) => ({
    assignmentId,
    itemId,
    shown: card.clips.find((clip) => clip.item_id === itemId)!.client_answer_id,
  });

  function save(at: number, list: ClipAnswer[]) {
    const { card } = views[at]!;
    const keys: string[] = [];
    for (const answer of list) {
      const approve = answer.kind === 'audio' && answer.verdict === 'approve';
      const { itemId, kind, ...audio } = answer;
      const made = outbox.answer(
        {
          ...draft(card, itemId),
          kind,
          audio: kind === 'audio' ? audio : undefined,
          hold: false,
          // A new approve goes after the answers that remove one (ADR-0019 section 5, rule 3).
          after: approve ? [...keys] : undefined,
        },
        ids(card),
      );
      if (made.ok) keys.push(made.key);
      refusals.delete(itemId);
    }
    const name = clipName(card);
    last = { key: card.key, text: `${name} saved.`, name };
    if (answers) say(`${name} saved.`);
    else move(at, 'saved');
  }

  /** "Not sure" or "Skip" for each clip of the card, with one Undo. */
  function hold(at: number, kind: 'not_sure' | 'skipped') {
    const { card, head } = views[at]!;
    // "Skip" on an answered card only goes to the next card, so no answer is lost.
    if (kind === 'skipped' && head.status === 'done') return move(at, 'not changed');
    for (const clip of card.clips) {
      if (clip.state === 'exported') continue;
      outbox.answer({ ...draft(card, clip.item_id), kind }, ids(card));
      refusals.delete(clip.item_id);
    }
    const name = clipName(card);
    const what = kind === 'skipped' ? 'skipped' : 'marked not sure';
    last = { key: card.key, text: `${name} ${what}.`, name };
    move(at, `${what}. Undo is available`);
  }

  function undo() {
    const view = views.find((each) => each.card.key === last!.key)!;
    for (const itemId of ids(view.card)) outbox.undo(assignmentId, itemId);
    const { name } = last!;
    last = null;
    say(`${name} open again.`);
    open(view.card.key);
  }

  function problem(kind: Exclude<ClipResult['kind'], 'ready' | 'offline' | 'failed'>) {
    if (kind === 'signIn') void auth.refresh();
    else if (kind === 'closed') onread();
    else if (kind === 'gone') onqueue();
    else onrefused(kind);
  }

  function resend(card: ClipCard) {
    for (const itemId of ids(card)) outbox.retry(assignmentId, itemId);
  }

  // A new failure is said one time.
  $effect(() => {
    const now = views.flatMap(({ card, head }) =>
      head.note?.tone === 'bad' ? [`${clipName(card)}: ${head.note.text}`] : [],
    );
    untrack(() => {
      const fresh = now.filter((each) => !failing.includes(each));
      failing = now;
      if (fresh.length > 0) failed = fresh.join(' ');
      else if (now.length === 0) failed = '';
    });
  });

  onMount(() => {
    if (answers) return;
    const at = nextCard(
      views.map((view) => view.head.status),
      -1,
    );
    if (at === null) return;
    openKey = views[at]!.card.key;
    // Resume: a card further down comes into view.
    if (at > 0) void focusCard(openKey);
  });
</script>

<!-- Always in the page, so that a screen reader says the text when it comes. -->
<p class="visually-hidden" role="status">{said}</p>
<p class="visually-hidden" role="alert">{failed}</p>

{#if answers}
  {#if listed.length === 0}
    <p>You have no answers in this set yet.</p>
  {:else if !set.closed}
    <p class="muted">You can change an answer until the team collects it.</p>
  {/if}
{:else if progress.total > 0}
  <div class="progress">
    <progress max={progress.total} value={progress.done} aria-label="Cards answered"></progress>
    <p>{progress.done} of {progress.total} cards answered.</p>
  </div>
{:else}
  <p>There are no questions in this set.</p>
{/if}

<ul class="cards" bind:this={list}>
  {#each listed as { view, at } (view.card.key)}
    {@const isOpen = openKey === view.card.key}
    <li class:open={isOpen}>
      <CardHead
        view={view.head}
        {at}
        total={views.length}
        heading={{
          kind: view.card.group ? `Listen · a group of ${view.card.clips.length}` : 'Listen',
          name: clipName(view.card),
        }}
        tags={TAGS}
        open={isOpen}
        {answers}
        closed={set.closed}
        ontoggle={() => toggle(view.card.key)}
        onundo={undo}
        onretry={() => resend(view.card)}
      />
      {#if isOpen}
        <div class="body" id="card-{at}">
          {#if last && last.key !== view.card.key}
            {@render undoBox()}
          {/if}
          {#if view.head.note?.tone === 'bad'}
            <SendNote
              note={view.head.note}
              name={clipName(view.card)}
              onretry={() => resend(view.card)}
            />
          {/if}
          <AudioCard
            card={view.card}
            {assignmentId}
            states={view.states}
            bars={audio.bars}
            closed={set.closed}
            queue={!answers}
            onsave={(list) => save(at, list)}
            onhold={(kind) => hold(at, kind)}
            onskip={(itemId) =>
              outbox.answer({ ...draft(view.card, itemId), kind: 'skipped' }, ids(view.card))}
            onunskip={(itemId) => outbox.undo(assignmentId, itemId)}
            {say}
            onproblem={problem}
          />
        </div>
      {/if}
    </li>
  {/each}
</ul>
{#if finished && cards.length > 0}
  <h2 tabindex="-1" bind:this={end}>{ending.title}</h2>
  <p>{ending.body}</p>
  {#if last}
    {@render undoBox()}
  {/if}
{/if}

{#snippet undoBox()}
  <div class="notice done">
    <p>{last!.text}</p>
    <button type="button" class="button" onclick={undo}>Undo {last!.name.toLowerCase()}</button>
  </div>
{/snippet}

<style>
  .done {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--c-space-2);
    margin-top: var(--c-space-3);
  }
  .done p {
    margin: 0;
  }
</style>
