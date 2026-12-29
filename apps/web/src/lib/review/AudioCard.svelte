<!--
  The open card of one clip, or of the clips of one group (design option B; ADR-0019). It loads
  the clips of the card into memory when it opens and frees them when it closes. No answer is
  possible until a clip played to its end. Nothing shows a duration or a time.
-->
<script lang="ts">
  import { onDestroy, onMount, tick, untrack } from 'svelte';
  import { SvelteMap, SvelteSet } from 'svelte/reactivity';
  import type { AudioBars } from '../api/client';
  import { setDeviceVoice, type DeviceVoice } from '../player/device-voice.svelte';
  import { fitWord } from '../player/fit-word';
  import Icon from '../player/Icon.svelte';
  import AudioChoices from './AudioChoices.svelte';
  import AudioPlay, { type ClipState } from './AudioPlay.svelte';
  import AudioScores from './AudioScores.svelte';
  import {
    clipList,
    clipName,
    countsAsReject,
    groupAnswers,
    missing,
    NO_SCORES,
    sides,
    verdictAnswer,
    type ClipAnswer,
    type ClipCard,
    type GroupChoice,
    type Scores,
    type Verdict,
  } from './audio';
  import { loadClip, type ClipResult } from './clip-load';
  import type { AnswerState } from './outbox.svelte';

  let {
    card,
    assignmentId,
    states,
    bars,
    closed,
    queue,
    onsave,
    onhold,
    onskip,
    onunskip,
    say,
    onproblem,
  }: {
    card: ClipCard;
    assignmentId: string;
    /** What this page sent for each clip. */
    states: (AnswerState | null)[];
    bars: AudioBars;
    /** The set takes no more answers. */
    closed: boolean;
    /** The card is in the queue: it has "Not sure" and "Skip", and a save opens the next. */
    queue: boolean;
    onsave: (answers: ClipAnswer[]) => void;
    onhold: (kind: 'not_sure' | 'skipped') => void;
    /** One clip of a group. */
    onskip: (itemId: string) => void;
    onunskip: (itemId: string) => void;
    /** A text for the live region. */
    say: (text: string) => void;
    onproblem: (kind: Exclude<ClipResult['kind'], 'ready' | 'offline' | 'failed'>) => void;
  } = $props();

  // PlayControl is the play button of the app. A clip needs no device voice and no setting of the
  // learner: not the "Slow" speed, which would change how natural the clip sounds.
  setDeviceVoice({ canPlay: () => true, slow: false, ask: () => false } as unknown as DeviceVoice);

  const id = $props.id();
  const order = sides(Math.random);
  const clips = new SvelteMap<string, ClipState>();
  const played = new SvelteSet<string>();
  const abort = new AbortController();

  const exported = $derived(card.clips.every((clip) => clip.state === 'exported'));
  const off = $derived(closed || exported);

  // The verdict of one clip.
  let verdict = $state<Verdict | null>(null);
  // The one choice of a group.
  let choice = $state<GroupChoice>(null);
  const given = new SvelteMap<string, Scores>();
  const scoresOf = (itemId: string) => given.get(itemId) ?? NO_SCORES;
  /** The reviewer pressed a save that was not ready. */
  let asked = $state(false);
  /** The approval went from one clip of the group to another. */
  let moved = $state.raw<{ from: string; to: string } | null>(null);
  /** Clips of the group that the reviewer skipped on this card. A held one can still be undone. */
  const skipped = new SvelteSet(
    untrack(() =>
      card.clips
        .filter((_, at) => states[at]?.state === 'held' && states[at]!.body.kind === 'skipped')
        .map((clip) => clip.item_id),
    ),
  );

  const positionOf = (itemId: string) =>
    card.clips.find((clip) => clip.item_id === itemId)!.position;
  const isPlayed = (itemId: string) => played.has(itemId);
  /** A group choice is possible when each clip is played or skipped. */
  const heard = $derived(card.clips.every((c) => isPlayed(c.item_id) || skipped.has(c.item_id)));
  const single = $derived(card.clips[0]!);
  const approved = $derived(choice && choice !== 'none' ? choice.approve : null);

  /** The answer that the verdict or the choice would save, or why it cannot yet. */
  const need = $derived.by(() => {
    if (!card.group) {
      if (verdict !== 'approve') return '';
      const names = missing(scoresOf(single.item_id));
      return names.length ? `To approve, answer: ${names.join(', ')}.` : '';
    }
    if (choice === 'none') {
      const unplayed = card.clips.filter((c) => !isPlayed(c.item_id)).map((c) => c.position);
      return unplayed.length ? `Play ${clipList(unplayed)} to the end to save Approve none.` : '';
    }
    if (!approved) return '';
    return missing(scoresOf(approved)).length
      ? `Add the scores for clip ${positionOf(approved)}.`
      : '';
  });
  const chosen = $derived(card.group ? choice !== null : verdict !== null);
  const ready = $derived(chosen && need === '' && !off);

  /** What "Save" does to the other clips of a group. */
  const others = $derived.by(() => {
    if (!card.group || choice === null) return '';
    if (choice === 'none') {
      return `All ${card.clips.length} clips are saved as Not approve.`;
    }
    const rest = card.clips.filter((c) => c.item_id !== approved).map((c) => c.position);
    return `${clipList(rest).replace('c', 'C')} ${rest.length > 1 ? 'are' : 'is'} not rejected. No verdict is saved for ${rest.length > 1 ? 'them' : 'it'}.`;
  });

  const rejects = $derived(
    card.group
      ? approved !== null && countsAsReject(scoresOf(approved), bars)
      : verdict === 'approve' && countsAsReject(scoresOf(single.item_id), bars),
  );

  async function load(itemId: string) {
    clips.set(itemId, { kind: 'loading' });
    const result = await loadClip(assignmentId, itemId, abort.signal);
    if (abort.signal.aborted) return;
    if (result.kind === 'ready') {
      clips.set(itemId, { kind: 'ready', url: URL.createObjectURL(result.blob) });
      if (card.clips.every((c) => clips.get(c.item_id)?.kind === 'ready')) {
        say(`${clipName(card)} ${card.group ? 'are' : 'is'} ready.`);
      }
    } else if (result.kind === 'offline' || result.kind === 'failed') {
      clips.set(itemId, { kind: result.kind });
    } else {
      clips.set(itemId, { kind: 'failed' });
      onproblem(result.kind);
    }
  }

  function free(itemId: string) {
    const clip = clips.get(itemId);
    if (clip?.kind === 'ready') URL.revokeObjectURL(clip.url);
  }

  /** The clip did not play: it loads again on "Retry". */
  function failed(itemId: string) {
    free(itemId);
    clips.set(itemId, { kind: 'failed' });
  }

  function ended(itemId: string) {
    const first = !played.has(itemId);
    played.add(itemId);
    if (first && (card.group ? heard : true)) say('You can answer now.');
  }

  function reconnect() {
    for (const [itemId, clip] of clips) if (clip.kind === 'offline') void load(itemId);
  }

  function toggleSkip(itemId: string) {
    if (skipped.has(itemId)) {
      skipped.delete(itemId);
      onunskip(itemId);
      return;
    }
    skipped.add(itemId);
    if (approved === itemId) choice = null;
    moved = null;
    onskip(itemId);
  }

  function pickVerdict(value: Verdict) {
    if (value === 'approve' && verdict !== 'approve') say('3 questions added.');
    verdict = value;
  }

  // Said one time, after the arrow keys stop.
  let announce: ReturnType<typeof setTimeout> | undefined;
  function pickChoice(value: string) {
    const next: GroupChoice = value === 'none' ? 'none' : { approve: value };
    if (approved && next !== 'none' && approved !== value) moved = { from: approved, to: value };
    else if (next === 'none') moved = null;
    choice = next;
    clearTimeout(announce);
    announce = setTimeout(() => {
      const move = moved
        ? `The approval moved from clip ${positionOf(moved.from)} to clip ${positionOf(moved.to)}. `
        : '';
      say(`${move}${others}`);
    }, 600);
  }

  let form = $state<HTMLElement>();

  async function moveBack() {
    const { from, to } = moved!;
    choice = { approve: from };
    moved = null;
    say(`The approval is back on clip ${positionOf(from)}, not on clip ${positionOf(to)}.`);
    await tick();
    form?.querySelector<HTMLInputElement>(`input[name="choice-${id}"]:checked`)?.focus();
  }

  function save() {
    if (!ready) {
      asked = true;
      return;
    }
    onsave(
      card.group
        ? groupAnswers(card, choice!, scoresOf)
        : [verdictAnswer(single.item_id, verdict!, scoresOf(single.item_id))],
    );
    // "My answers" keeps the card open.
    asked = false;
  }

  /** The height of the sticky row, and of the view: with large text the row must not stick. */
  let actionsHeight = $state(0);
  let viewHeight = $state(0);
  const sticky = $derived(actionsHeight * 4 < viewHeight);

  onMount(() => {
    if (!off) for (const clip of card.clips) void load(clip.item_id);
  });
  onDestroy(() => {
    abort.abort();
    clearTimeout(announce);
    for (const clip of card.clips) free(clip.item_id);
  });
</script>

<svelte:window ononline={reconnect} bind:innerHeight={viewHeight} />

{#snippet play(number: number, itemId: string)}
  <AudioPlay
    {number}
    text={single.text}
    clip={clips.get(itemId) ?? { kind: 'loading' }}
    played={isPlayed(itemId)}
    describedBy="{id}-first"
    onplayed={() => ended(itemId)}
    onfail={() => failed(itemId)}
    onretry={() => load(itemId)}
  />
{/snippet}

{#snippet scores(itemId: string)}
  <AudioScores
    number={positionOf(itemId)}
    scores={scoresOf(itemId)}
    wrongSound={order.wrongSound}
    {asked}
    onchange={(next) => given.set(itemId, next)}
  />
{/snippet}

<div
  bind:this={form}
  style:--actions-height={sticky && actionsHeight ? `${actionsHeight}px` : null}
>
  {#if queue && !off}
    <div class="card-actions" class:sticky bind:offsetHeight={actionsHeight}>
      <button type="button" class="button" onclick={() => onhold('not_sure')}>Not sure</button>
      <button type="button" class="button" onclick={() => onhold('skipped')}>
        {card.group ? `Skip all ${card.clips.length}` : 'Skip'}
      </button>
    </div>
  {/if}

  {#if exported}
    <p class="notice">This answer is final. You cannot change it.</p>
  {/if}
  <div class="word-box">
    {#key single.text}
      <p class="word" lang="te" use:fitWord>{single.text}</p>
    {/key}
  </div>
  <p class="muted small">The voice must say this text.</p>

  {#if off}
    <p class="muted">The clips of a closed question set do not play.</p>
  {:else}
    {#if card.group}
      <p class="rule" id="{id}-rule">
        <Icon name="alert" />
        {card.clips.length} clips of the same text. Approve at most one.
      </p>
      <h3>1. Listen to all {card.clips.length}</h3>
      <ul>
        {#each card.clips as clip (clip.item_id)}
          {@const skip = skipped.has(clip.item_id)}
          <li>
            {@render play(clip.position, clip.item_id)}
            {#if skip}<span class="muted small">Skipped</span>{/if}
            <button type="button" class="button" onclick={() => toggleSkip(clip.item_id)}>
              {skip ? 'Undo skip of' : 'Skip'} clip {clip.position}
            </button>
          </li>
        {/each}
      </ul>
    {:else}
      {@render play(single.position, single.item_id)}
    {/if}
    <p class="muted small" id="{id}-first">
      {card.group
        ? 'Play each clip to the end, or skip it. Then you can answer.'
        : 'Play the clip to the end. Then you can answer.'}
    </p>
    <p class="muted small">
      No sound, or the start is cut off? Check the volume and play again. If you are not sure, tap
      Not sure.
    </p>

    {#if card.group}
      <AudioChoices
        legend="2. Which clip do you approve?"
        name="choice-{id}"
        options={[
          ...card.clips.map((clip) => ({
            value: clip.item_id,
            label: `Approve clip ${clip.position}`,
            more: skipped.has(clip.item_id) ? ' (skipped)' : '',
            off: skipped.has(clip.item_id),
          })),
          { value: 'none', label: 'Approve none' },
        ]}
        value={choice === 'none' ? 'none' : approved}
        ready={heard}
        describedBy="{id}-rule {id}-others {id}-first"
        onpick={pickChoice}
      />
      <p class="others" id="{id}-others">{others}</p>
      {#if moved}
        <div class="notice">
          <p>
            The approval moved from clip {positionOf(moved.from)} to clip {positionOf(moved.to)}.
          </p>
          <button type="button" class="button" onclick={moveBack}>Move back</button>
        </div>
      {/if}
      {#if approved}
        <h3>3. Scores for clip {positionOf(approved)}</h3>
        {@render scores(approved)}
      {:else if choice === 'none'}
        {#each card.clips as clip (clip.item_id)}
          <details>
            <summary>Scores for clip {clip.position} (you can leave this out)</summary>
            {@render scores(clip.item_id)}
          </details>
        {/each}
      {/if}
    {:else}
      <AudioChoices
        legend="Your verdict"
        legendMore=", clip {single.position}"
        name="verdict-{id}"
        options={order.verdicts.map((value) => ({
          value,
          label: value === 'approve' ? 'Approve' : 'Not approve',
        }))}
        value={verdict}
        ready={isPlayed(single.item_id)}
        describedBy="{id}-first {id}-next"
        onpick={pickVerdict}
      />
      <p class="muted small" id="{id}-next">If you approve, three short questions come next.</p>
      {#if verdict === 'approve'}
        {@render scores(single.item_id)}
      {:else if verdict === 'not_approve'}
        <details>
          <summary>Add scores (you can leave this out)</summary>
          {@render scores(single.item_id)}
        </details>
      {/if}
    {/if}

    <!-- Always in the page, so that a screen reader says the text when it comes. -->
    <div role="status">
      {#if rejects}
        <p class="rule">
          <Icon name="alert" />
          This counts as Not approve, because a score is low or a sound is wrong.
        </p>
      {/if}
    </div>
    <div role="status">
      {#if need && (asked || card.group)}
        <p class="need" id="{id}-need">{asked ? 'Not saved. ' : ''}{need}</p>
      {/if}
    </div>
    <button
      type="button"
      class="button primary"
      class:unready={!ready}
      aria-disabled={ready ? undefined : 'true'}
      aria-describedby="{card.group ? `${id}-others ` : ''}{need && (asked || card.group)
        ? `${id}-need`
        : ''}"
      onclick={save}
    >
      {#if card.group}
        Save all {card.clips.length}{queue ? ' and open next' : ''}
      {:else}
        {queue ? 'Save and open next' : 'Save'}
      {/if}
    </button>
  {/if}
</div>

<style>
  .card-actions {
    display: flex;
    flex-wrap: wrap;
    gap: var(--c-space-2);
    justify-content: flex-end;
    margin-inline: calc(-1 * var(--c-space-3));
    padding: var(--c-space-2) var(--c-space-3);
    background: var(--s-color-accent-soft);
    border-bottom: var(--c-shape-line-thin) solid var(--s-color-line-soft);
  }
  .card-actions.sticky {
    position: sticky;
    top: 0;
    z-index: 2;
  }
  .card-actions .button {
    min-height: var(--c-size-target-portal);
    min-width: 6rem;
  }
  .word-box {
    min-width: 0;
  }
  .word {
    margin: var(--c-space-3) 0 var(--c-space-1);
    font-size: var(--c-script-size-grid);
    font-weight: var(--c-type-weight-emphasis);
    white-space: nowrap;
  }
  h3 {
    margin: var(--c-space-3) 0 var(--c-space-2);
    font-size: var(--c-type-size-body);
  }
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: var(--c-space-2);
  }
  li {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--c-space-2);
  }
  /* Play and its state take the room beside "Skip". The state goes below Play when it is narrow. */
  li > :global(.play-row) {
    flex: 1 1 9rem;
  }
  li > .button {
    min-height: var(--c-size-control-large);
  }
  .rule {
    display: flex;
    align-items: flex-start;
    gap: var(--c-space-2);
    padding: var(--c-space-2) var(--c-space-3);
    border: var(--c-shape-line-thin) solid var(--s-color-line);
    border-radius: var(--c-shape-radius-small);
    font-weight: var(--c-type-weight-emphasis);
  }
  .others:empty {
    display: none;
  }
  summary {
    min-height: var(--c-size-target-portal);
    padding-block: var(--c-space-3);
    color: var(--s-color-accent-text);
    cursor: pointer;
  }
  .need {
    color: var(--c-color-wrong-text);
    font-weight: var(--c-type-weight-strong);
  }
  .button.primary {
    min-height: var(--c-size-control-large);
    margin-top: var(--c-space-3);
  }
  :global(.path) .button.primary.unready {
    background: var(--s-color-card);
    border-color: var(--s-color-line);
    border-style: dashed;
    color: var(--s-color-text-muted);
  }
  /* The fit of the word must not make a horizontal scroll of the page. */
  .word:lang(te) {
    max-width: 100%;
  }
</style>
