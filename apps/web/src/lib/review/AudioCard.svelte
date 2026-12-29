<!--
  The open card of one clip, or of the clips of one group (design option B; ADR-0019). It loads
  the clips of the card into memory when it opens and frees them when it closes. No answer is
  possible until a clip played to its end. Nothing shows a duration or a time.
-->
<script lang="ts">
  import { onDestroy, onMount, tick, type Snippet } from 'svelte';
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

  let {
    card,
    assignmentId,
    bars,
    closed,
    queue,
    onsave,
    onedit,
    onhold,
    notes,
    say,
    onproblem,
  }: {
    card: ClipCard;
    assignmentId: string;
    bars: AudioBars;
    /** The set takes no more answers. */
    closed: boolean;
    /** The card is in the queue: it has "Not sure" and "Skip", and a save opens the next. */
    queue: boolean;
    onsave: (answers: ClipAnswer[]) => void;
    /** A button changed the card. The radios and fields send their own change event. */
    onedit: () => void;
    onhold: (kind: 'not_sure' | 'skipped') => void;
    /** Goes below "Not sure" and "Skip". */
    notes?: Snippet;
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
  /** The reviewer pressed a save that was not ready, and did not change the choice since. */
  let asked = $state(false);
  /** Counts the presses, so that a screen reader says the same text again. */
  let presses = $state(0);
  /** The approval went from one clip of the group to another. */
  let moved = $state.raw<{ from: string; to: string } | null>(null);
  /** Clips of the group that the reviewer skipped. Nothing goes to the server before a save. */
  const skipped = new SvelteSet<string>();

  const positionOf = (itemId: string) =>
    card.clips.find((clip) => clip.item_id === itemId)!.position;
  const isPlayed = (itemId: string) => played.has(itemId);
  /** A group choice is possible when each clip is played or skipped. */
  const heard = $derived(card.clips.every((c) => isPlayed(c.item_id) || skipped.has(c.item_id)));
  const first = $derived(card.clips[0]!);
  const approved = $derived(choice && choice !== 'none' ? choice.approve : null);

  /** The answer that the verdict or the choice would save, or why it cannot yet. */
  const need = $derived.by(() => {
    if (!card.group) {
      if (verdict === null) {
        return isPlayed(first.item_id)
          ? 'Choose Approve or Not approve.'
          : 'Play the clip to the end, then choose Approve or Not approve.';
      }
      if (verdict !== 'approve') return '';
      const names = missing(scoresOf(first.item_id));
      return names.length ? `To approve, answer: ${names.join(', ')}.` : '';
    }
    // An "Undo skip" of a clip that did not play takes this back.
    if (choice === null || (choice !== 'none' && !heard)) {
      if (heard) return 'Choose a clip to approve, or Approve none.';
      return `Play each clip to the end, or skip it.${choice === null ? ' Then choose.' : ''}`;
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
  const ready = $derived(need === '' && !off);
  /** A group says what is missing as soon as it has a choice. */
  const showNeed = $derived(need !== '' && (asked || (card.group && choice !== null)));

  /** What "Save" does to the other clips of a group. */
  const others = $derived.by(() => {
    if (!card.group || choice === null) return '';
    if (choice === 'none') {
      return `All ${card.clips.length} clips will be saved as Not approve.`;
    }
    const rest = card.clips.filter((c) => c.item_id !== approved).map((c) => c.position);
    const words = clipList(rest);
    const many = rest.length > 1;
    return `${words.charAt(0).toUpperCase()}${words.slice(1)} ${many ? 'are' : 'is'} not rejected. No verdict will be saved for ${many ? 'them' : 'it'}.`;
  });

  const rejects = $derived(
    card.group
      ? approved !== null && countsAsReject(scoresOf(approved), bars)
      : verdict === 'approve' && countsAsReject(scoresOf(first.item_id), bars),
  );

  async function load(itemId: string) {
    clips.set(itemId, { kind: 'loading' });
    const result = await loadClip(assignmentId, itemId, abort.signal);
    if (abort.signal.aborted) return;
    if (result.kind === 'ready') {
      clips.set(itemId, { kind: 'ready', url: URL.createObjectURL(result.blob) });
    } else if (result.kind === 'offline' || result.kind === 'failed') {
      clips.set(itemId, { kind: result.kind });
    } else {
      clips.set(itemId, { kind: 'failed' });
      onproblem(result.kind);
    }
    sayLoaded();
  }

  /** Says one time, when no clip of the card still loads, which ones are not there. */
  function sayLoaded() {
    const kinds = card.clips.map((c) => clips.get(c.item_id)?.kind);
    if (kinds.includes('loading')) return;
    const lost = card.clips.filter((_, at) => kinds[at] === 'offline').map((c) => c.position);
    if (lost.length) {
      const words = clipList(lost);
      const are = lost.length > 1 ? 'are' : 'is';
      say(`${words.charAt(0).toUpperCase()}${words.slice(1)} ${are} not loaded. You are offline.`);
    } else if (kinds.every((kind) => kind === 'ready')) {
      say(`${clipName(card)} ${card.group ? 'are' : 'is'} ready.`);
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
    const wasPlayed = played.has(itemId);
    played.add(itemId);
    if (!wasPlayed && (card.group ? heard : true)) say('You can answer now.');
  }

  function reconnect() {
    for (const [itemId, clip] of clips) if (clip.kind === 'offline') void load(itemId);
  }

  function toggleSkip(itemId: string) {
    onedit();
    if (skipped.has(itemId)) {
      skipped.delete(itemId);
      return;
    }
    const before = heard;
    skipped.add(itemId);
    settle();
    moved = null;
    if (approved === itemId) {
      choice = null;
      asked = false;
      say(`Clip ${positionOf(itemId)} skipped. Your choice is removed.`);
    } else if (!before && heard) say('You can answer now.');
  }

  function pickVerdict(value: Verdict) {
    if (value === verdict) return;
    if (value === 'approve') say('3 questions added.');
    verdict = value;
    asked = false;
  }

  // Said one time, after the choices stop. A move with the arrow keys starts at the clip that was
  // approved before the first key, until the focus leaves the group: the clips that the keys pass
  // are not choices.
  let announce: ReturnType<typeof setTimeout> | undefined;
  let burst: { from: string | null } | null = null;
  let arrows = false;
  function settle() {
    clearTimeout(announce);
    burst = null;
  }
  function pickChoice(value: string) {
    const next: GroupChoice = value === 'none' ? 'none' : { approve: value };
    if (value === (choice === 'none' ? 'none' : approved)) return;
    // With no approved clip, there is no clip to go back to yet.
    if (!arrows) burst = null;
    else if (approved) burst ??= { from: approved };
    clearTimeout(announce);
    const from = burst ? burst.from : approved;
    moved = from && next !== 'none' && from !== value ? { from, to: value } : null;
    choice = next;
    asked = false;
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
    settle();
    onedit();
    asked = false;
    choice = { approve: from };
    moved = null;
    say(`The approval is back on clip ${positionOf(from)}, not on clip ${positionOf(to)}.`);
    await tick();
    form?.querySelector<HTMLInputElement>(`input[name="choice-${id}"]:checked`)?.focus();
  }

  function save() {
    if (!ready) {
      presses += 1;
      asked = true;
      return;
    }
    onsave(
      card.group
        ? groupAnswers(card, choice!, scoresOf)
        : [verdictAnswer(first.item_id, verdict!, scoresOf(first.item_id))],
    );
    // "My answers" keeps the card open.
    settle();
    moved = null;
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
    text={first.text}
    clip={clips.get(itemId) ?? { kind: 'loading' }}
    played={isPlayed(itemId)}
    describedBy="{id}-first"
    skipName={card.group ? `Skip clip ${number}` : queue ? 'Skip' : null}
    onplayed={() => ended(itemId)}
    onfail={() => failed(itemId)}
    onretry={() => load(itemId)}
  />
{/snippet}

{#snippet scores(itemId: string, required: boolean)}
  <AudioScores
    number={positionOf(itemId)}
    scores={scoresOf(itemId)}
    wrongSound={order.wrongSound}
    asked={asked && required}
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

  {@render notes?.()}

  {#if exported}
    <p class="notice">This answer is final. You cannot change it.</p>
  {/if}
  <div class="word-box">
    {#key first.text}
      <p class="word" lang="te" use:fitWord>{first.text}</p>
    {/key}
  </div>
  <p class="muted small">The voice must say this text.</p>

  {#if off}
    <p class="muted">
      The clips of a {closed ? 'closed question set' : 'final answer'} do not play.
    </p>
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
      {@render play(first.position, first.item_id)}
    {/if}
    <p class="muted small" id="{id}-first">
      {card.group
        ? 'Play each clip to the end, or skip it. Then you can answer.'
        : 'Play the clip to the end. Then you can answer.'}
    </p>
    <p class="muted small">
      No sound, or the start is cut off? Check the volume and play again.
      {#if queue}If you are not sure, tap Not sure.{/if}
    </p>

    {#if card.group}
      <div
        role="presentation"
        onkeydown={(event) => (arrows = event.key.startsWith('Arrow'))}
        onpointerdown={() => (arrows = false)}
        onfocusout={(event) => {
          if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
          burst = null;
          arrows = false;
        }}
      >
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
      </div>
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
        {@render scores(approved, true)}
      {:else if choice === 'none'}
        {#each card.clips as clip (clip.item_id)}
          <details>
            <summary>Scores for clip {clip.position} (you can leave this out)</summary>
            {@render scores(clip.item_id, false)}
          </details>
        {/each}
      {/if}
    {:else}
      <AudioChoices
        legend="Your verdict"
        legendMore=", clip {first.position}"
        name="verdict-{id}"
        options={order.verdicts.map((value) => ({
          value,
          label: value === 'approve' ? 'Approve' : 'Not approve',
        }))}
        value={verdict}
        ready={isPlayed(first.item_id)}
        describedBy="{id}-first {id}-next"
        onpick={pickVerdict}
      />
      <p class="muted small" id="{id}-next">If you approve, three short questions come next.</p>
      {#if verdict === 'approve'}
        {@render scores(first.item_id, true)}
      {:else if verdict === 'not_approve'}
        <details>
          <summary>Add scores (you can leave this out)</summary>
          {@render scores(first.item_id, false)}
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
      {#if showNeed}
        <p class="need" id="{id}-need">
          {asked ? 'Not saved. ' : ''}{need}{presses % 2 ? '\u00a0' : ''}
        </p>
      {/if}
    </div>
    <button
      type="button"
      class="button primary"
      class:unready={!ready}
      aria-disabled={ready ? undefined : 'true'}
      aria-describedby="{card.group ? `${id}-others ` : ''}{showNeed ? `${id}-need` : ''}"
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
  .card-actions.sticky {
    position: sticky;
    top: 0;
    z-index: 2;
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
