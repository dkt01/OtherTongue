<!--
  One step, as a task page (docs/design-standard, chapter 6): the header, the part that scrolls and
  the action bar. After an answer, the action bar shows the result. An earlier step uses the same
  screen, read only.
-->
<script lang="ts">
  import type { Snippet } from 'svelte';
  import { tick } from 'svelte';
  import { PINNED_ATTRIBUTE } from '../layout/pinned';
  import { isOpen } from '../lesson/engine';
  import { getDeviceVoice } from './device-voice.svelte';
  import DraftBanner from './DraftBanner.svelte';
  import HelperSwitches, { type Helpers } from './HelperSwitches.svelte';
  import Icon from './Icon.svelte';
  import type { Items } from './items';
  import ItemList from './ItemList.svelte';
  import LateNames from './LateNames.svelte';
  import { getLetterNaming, isScriptQuiz } from './letter-names';
  import * as messages from './messages';
  import { ignoreKeyRepeat } from './press';
  import QuizPrompt from './QuizPrompt.svelte';
  import { quizItemFor } from './quiz-items';
  import Feedback from './Feedback.svelte';
  import {
    backCountsAsHint,
    isSkipped,
    mainButton,
    needsSound,
    showsHint,
    stepOnScreen,
    usesVoice,
    type AnswerValue,
    type Session,
    type Sound,
  } from './session';
  import { hasKeyboard, revealScroll, scrollKeyDelta, showsResult } from './task';
  import WordCard from './WordCard.svelte';

  let {
    draft,
    session,
    items,
    sound,
    helpers,
    message,
    feedbackKey,
    announcement,
    ontoggle,
    onclose,
    onmain,
    onback,
    onnext,
    onreveal,
    onskip,
    onsoundoff,
    onreading,
    onfail,
    onworked,
    onplayed,
    ondraft,
    letterNames,
    offered,
    namesNote,
    onletternames,
    children,
  }: {
    draft: boolean;
    session: Session;
    items: Items;
    sound: Sound;
    helpers: Helpers;
    /** Shown in place of the feedback, for example "Type an answer." */
    message: string;
    /** Changes on each new result, so that a repeated result is announced again. */
    feedbackKey: number;
    announcement: string;
    ontoggle: (name: keyof Helpers) => void;
    onclose: () => void;
    onmain: (event: MouseEvent) => void;
    onback: (event: MouseEvent) => void;
    onnext: (event: MouseEvent) => void;
    onreveal: () => void;
    onskip: (event: MouseEvent) => void;
    onsoundoff: () => void;
    onreading: () => void;
    onfail: () => void;
    /** Audio played to its end. */
    onworked: () => void;
    onplayed: (ref: string) => void;
    ondraft: (draft: AnswerValue[]) => void;
    /** The "Quiz letters as names" setting. */
    letterNames: boolean;
    /** The items of the offer "turned on late". Empty for no offer. */
    offered: string[];
    /** What the last choice of letter names did, for the step it was made on. */
    namesNote: { view: number; text: string; failed: boolean } | null;
    onletternames: (on: boolean) => void;
    /** The last item of the part that scrolls: "Report a problem". */
    children?: Snippet;
  } = $props();

  const naming = getLetterNaming();

  const view = $derived(session.view);
  const position = $derived(session.engine.position);
  const total = $derived(session.engine.steps.length);
  const step = $derived(stepOnScreen(session)!);
  const earlier = $derived(view < position);
  const reading = $derived(session.reading[view]);
  const open = $derived(!earlier && !reading && isOpen(step));
  const main = $derived(mainButton(session));
  const warnBack = $derived(view > 0 && backCountsAsHint(session));
  const result = $derived(showsResult(session));
  /** The step has the Telugu keyboard: its panel is at the bottom edge, and no part is pinned. */
  const keys = $derived(hasKeyboard(session));

  let scroller = $state<HTMLElement>();
  let bar = $state<HTMLElement>();
  // A new step starts at its top. The part that scrolls is the same element for each step.
  $effect(() => {
    void view;
    scroller?.scrollTo(0, 0);
  });

  /** The status region of the text that asks again. */
  let askRegion = $state<HTMLElement>();
  /** The focus ring of the answer field is outside its box. */
  const RING_PX = 8;
  const px = (length: string) => parseFloat(length) || 0;
  /** The px of the window that the keyboard panel covers: the page has this padding then. */
  const covered = () => px(getComputedStyle(document.documentElement).scrollPaddingBottom);

  /**
   * With the Telugu keyboard, the text that asks again is directly after the answer field, in one
   * box with it (AnswerField.svelte). The keyboard panel is on top of the lower part of the page,
   * and the page has a `scroll-padding-bottom` of the panel height (keyboard/placement.ts). This
   * scrolls the page so that the box shows above the panel. With no text, the page stays.
   */
  function showAsk() {
    const box = askRegion?.parentElement;
    if (!keys || !box || !askRegion?.textContent?.trim()) return;
    const page = document.documentElement;
    const { top, bottom } = box.getBoundingClientRect();
    const down = revealScroll(
      { top: top - RING_PX, bottom },
      {
        top: px(getComputedStyle(page).scrollPaddingTop),
        bottom: page.clientHeight - covered(),
      },
    );
    if (down !== 0) window.scrollBy({ top: down });
  }

  /**
   * A press on the main button, also from Enter in the answer field. On a step with the Telugu
   * keyboard, "Check" gives no result for an empty field and for English letters. The focus then
   * goes to the answer field, and the page shows the field and the text. The focus moves before
   * the text comes, so that a screen reader says the field first and then the text, one time.
   */
  function pressMain(event: MouseEvent) {
    const before = feedbackKey;
    onmain(event);
    // A new key: the press checked the answer. The step keeps the keyboard: there is no result.
    if (feedbackKey === before || !keys) return;
    askRegion?.parentElement?.querySelector('input')?.focus({ preventScroll: true });
    void tick().then(showAsk);
  }

  // A press on "Check" with a mouse or a finger takes the focus from the field, so the keyboard
  // panel closes. The panel opens again some time after the field has the focus, and only then
  // the page has its padding. So the page shows the box again each time that the padding
  // grows: the panel is open then, or it is higher than before.
  $effect(() => {
    if (!keys) return;
    let last = covered();
    const observer = new MutationObserver(() => {
      const now = covered();
      if (now > last) showAsk();
      last = now;
    });
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['style'] });
    return () => observer.disconnect();
  });

  /**
   * While the bars are pinned, the document does not scroll. So a scroll key that is pressed in
   * the action bar scrolls the task. While they are not pinned, the browser scrolls the page.
   */
  function scrollTask(event: KeyboardEvent) {
    if (!scroller?.closest(`[${PINNED_ATTRIBUTE}="true"]`)) return;
    const delta = scrollKeyDelta(event, {
      page: scroller.clientHeight,
      all: scroller.scrollHeight,
      onButton: event.target instanceof HTMLButtonElement,
    });
    if (delta === null) return;
    event.preventDefault();
    scroller.scrollBy({ top: delta });
  }

  /** The word that a "New words" step shows large. Starts at the first word of each step. */
  let picked = $state({ view: 0, index: 0 });
  const word = $derived(picked.view === view ? picked.index : 0);

  /** A play press on an earlier step that failed. The current step keeps this in the session. */
  let earlierFailure = $state(-1);
  const failed = $derived(earlier ? earlierFailure === view : !!session.failed[view]);
  const cannotAnswer = $derived(open && failed && needsSound(step));

  const hintLine = $derived.by(() => {
    if (!showsHint(session)) return '';
    return earlier ? messages.lookedBack(position + 1) : messages.NOW_HINT;
  });
  /**
   * The status region is in the page first. It gets the text after the focus moves to the heading,
   * so that a screen reader says the line once (design, "Focus order", rule 8).
   */
  function afterFocus(line: () => string): () => string {
    let shown = $state('');
    $effect(() => {
      const text = line();
      void view;
      shown = '';
      const timer = setTimeout(() => (shown = text), 150);
      return () => clearTimeout(timer);
    });
    return () => shown;
  }
  const hintShown = afterFocus(() => hintLine);

  const buttons = $derived.by(() => {
    const back = view > 0 ? ['back'] : [];
    if (earlier) return [...back, ...(view + 1 < position ? ['next'] : []), 'main'];
    // Tracing only: "Done" comes before "Back" for the keyboard, and CSS shows "Back" to its left.
    return main === 'done' ? ['main', ...back] : [...back, 'main'];
  });
  const mainLabel = $derived(
    {
      check: 'Check',
      continue: 'Continue',
      done: 'Done',
      skip: 'Skip this step',
      return: `Return to step ${position + 1}`,
    }[main],
  );

  const voice = getDeviceVoice();
  const rejectedShown = afterFocus(() =>
    voice.rejected && sound.on && usesVoice(step, sound) ? messages.VOICE_REJECTED : '',
  );

  /** Counts the presses of "Clear" on a tracing step. Each one makes a new canvas. */
  let clears = $state(0);

  /** Counts the failed presses, so that each one is announced. */
  let failures = $state(0);
  let mainElement = $state<HTMLButtonElement>();
  /** To the heading of the result. Without a result, to the main button. */
  const focusResult = () => (bar?.querySelector<HTMLElement>('h2') ?? mainElement)?.focus();

  function fail() {
    failures += 1;
    if (earlier) earlierFailure = view;
    else onfail();
  }

  /**
   * On an open step, the play button of an audio choice goes away with the choices, so the focus
   * moves on. In a result list the buttons stay.
   */
  async function failChoice() {
    fail();
    await tick();
    if (cannotAnswer) mainElement?.focus();
  }

  function worked() {
    if (earlier) earlierFailure = -1;
    else onworked();
  }

  function playedChoice(ref: string) {
    worked();
    // On an earlier step, the engine is on a later one.
    if (!earlier) onplayed(ref);
  }
</script>

<!--
  The text that asks again: what "Check" needs first ("Choose an answer."), or why the typed answer
  got no score. The region is in the page before it has text, so that a screen reader says the
  text. It is in the action bar. With the Telugu keyboard, the keyboard panel is on top of the
  action bar, so the answer field puts the region directly after the field (`ask` of QuizItemProps).
-->
{#snippet ask()}
  <div class="ask" role="status" aria-atomic="true" bind:this={askRegion}>
    {#key `${view} ${feedbackKey}`}
      {#if message}
        <p class="feedback plain">{message}</p>
      {:else if 'quiz' in step}
        <Feedback {step} {items} draft={session.drafts[view]} />
      {/if}
    {/key}
  </div>
{/snippet}

<header>
  <button type="button" class="btn close" aria-label="Leave lesson" onclick={onclose}>
    <Icon name="cross" />
  </button>
  <progress
    max={total}
    value={position + 1}
    aria-label={`Lesson progress: step ${position + 1} of ${total} reached`}
  ></progress>
  <p class="count">Step <strong>{view + 1}</strong> of {total}</p>
</header>

<!-- The part that scrolls. The question is in `.stim` and the answer in `.resp`, in one column. -->
<div class="panes" bind:this={scroller}>
  {#if draft}<DraftBanner />{/if}
  <div class="stim">
    {#if earlier}
      <p class="notice">
        <Icon name="info" />
        <span>
          <strong>Earlier step. Read only.</strong>
          <!-- A tracing step has no answer and no score. -->
          {#if step.kind !== 'tracing'}Your answer stays as scored.{/if}
        </span>
      </p>
    {/if}
    {#if step.kind === 'tracing'}<p class="muted">Practice · not scored</p>{/if}
    <!-- A new node for each step. A screen reader says nothing if the focus is already on it. -->
    {#key view}
      <h1 class="task" tabindex="-1">
        {#if earlier}<span class="visually-hidden">{messages.earlierPrefix(view)}</span>{/if}
        {messages.heading(step, items, reading)}
      </h1>
    {/key}
    <p class="hint" role="status">
      {#if hintShown()}<Icon name="info" /> {hintShown()}{/if}
    </p>

    {#key view}
      {#if step.kind === 'present'}
        <ul class="words">
          {#each step.items as ref, i (ref)}
            {@const item = items.item(ref)}
            <li>
              <button
                type="button"
                class="btn choice"
                aria-pressed={i === word}
                onclick={() => (picked = { view, index: i })}
              >
                <span lang="te">{item.script}</span>
                {#if naming(item.script)}
                  <span class="names" lang="en">{naming(item.script)}</span>
                {/if}
                {#if helpers.romanization && step.romanization === 'show'}
                  <span lang="te-Latn">{item.romanization}</span>
                {/if}
              </button>
            </li>
          {/each}
        </ul>
      {:else if step.kind === 'note'}
        <p>{items.note(step.note).text}</p>
      {:else if reading}
        {@const refs = step.quiz.type === 'matching' ? step.quiz.pairs : [step.quiz.target]}
        <p>{refs.length === 1 ? 'The word of this step:' : 'The words of this step:'}</p>
        <ItemList
          items={refs.map((ref) => items.item(ref))}
          named={isScriptQuiz(step.quiz)}
          large
        />
      {:else}
        <!-- A question has a box. The instruction of a matching or a tracing step has none. -->
        <div class:prompt={step.kind === 'choice' || step.kind === 'recall'}>
          <QuizPrompt {step} {items} {earlier} number={view + 1} onplayed={worked} onfail={fail} />
        </div>
      {/if}
    {/key}
    <p class="muted" role="status">{rejectedShown()}</p>
    <p class="failure" role="status">
      {#if failed && !reading}
        {#key failures}<span>{messages.AUDIO_FAILED}</span>{/key}
      {/if}
    </p>
  </div>

  <div class="resp">
    {#key view}
      {#if step.kind === 'present'}
        {@const ref = step.items[word]!}
        {#key ref}
          <WordCard
            item={items.item(ref)}
            display={step.romanization}
            romanization={helpers.romanization}
            english={helpers.english}
            sayAloud={step.sayAloud}
            fonts={step.fonts}
            {sound}
          />
        {/key}
      {:else if step.kind === 'note'}
        <!-- Note items always show romanization (ADR-0010 section 3, rule 9). -->
        <ItemList
          items={items.note(step.note).items.map((ref) => items.item(ref))}
          english={helpers.english}
        />
      {:else if reading}
        <p><strong>Read it. This step is not scored.</strong></p>
        <p class="muted" role="status">
          {messages.readingNote(reading, sound.on && !earlier, voice.recheck)}
        </p>
      {:else if !cannotAnswer && !isSkipped(step)}
        {@const QuizItem = quizItemFor(step.quiz.type)}
        <!-- "Clear" changes the key: the new canvas is empty. -->
        {#key clears}
          <QuizItem
            {step}
            {items}
            readOnly={earlier || !isOpen(step)}
            {earlier}
            draft={session.drafts[view] ?? []}
            {ondraft}
            onsubmit={() => mainElement?.click()}
            focusMain={focusResult}
            number={view + 1}
            played={session.played[view] ?? []}
            onplayed={playedChoice}
            onfail={() => void failChoice()}
            ask={keys ? ask : undefined}
          />
        {/key}
      {/if}
    {/key}
    {#if 'quiz' in step && isScriptQuiz(step.quiz) && open}
      <div class="letter-names">
        <button type="button" class="btn link" onclick={() => onletternames(!letterNames)}>
          {letterNames ? 'Use letters instead' : 'Use letter names'}
        </button>
        {#if letterNames && offered.length > 0}
          {#key view}<LateNames items={offered.map((ref) => items.item(ref))} />{/key}
        {/if}
      </div>
    {/if}
    <div role="status">
      {#if cannotAnswer}<p>You can skip this step. Your result does not change.</p>{/if}
      {#if namesNote?.view === view && !namesNote.failed}<p class="muted">{namesNote.text}</p>{/if}
    </div>
    {#if namesNote?.view === view && namesNote.failed}
      <p class="muted" role="alert">{namesNote.text}</p>
    {/if}

    {#if open}
      {#if needsSound(step) && !cannotAnswer}
        <p class="warn muted">This step needs sound. Skip it, or turn sound steps off.</p>
      {/if}
      <div class="links">
        {#if !cannotAnswer}
          <button type="button" class="btn link" onclick={onreveal}>Show answer</button>
        {/if}
        {#if needsSound(step)}
          {#if cannotAnswer}
            <button type="button" class="btn link" onclick={onreading}>Show reading version</button>
          {:else}
            <button type="button" class="btn link" onkeydown={ignoreKeyRepeat} onclick={onskip}>
              Skip this step
            </button>
          {/if}
          <button type="button" class="btn link" onclick={onsoundoff}>Turn sound steps off</button>
        {/if}
      </div>
    {/if}
  </div>
  <div role="group" aria-label="Helpers"><HelperSwitches {helpers} {ontoggle} /></div>
  {@render children?.()}
</div>

<!-- Before the action bar: after it, its 1 px would make the page higher than the window. -->
<p class="visually-hidden" role="status">{announcement}</p>

<!-- svelte-ignore a11y_no_static_element_interactions (the keys only scroll, as in the browser) -->
<div class="abar" bind:this={bar} onkeydown={scrollTask}>
  {#if open && !keys}{@render ask()}{/if}
  <!-- Not a live region: the player moves the focus to the heading of the result. -->
  {#if result && 'quiz' in step}<Feedback {step} {items} draft={session.drafts[view]} />{/if}
  {#if warnBack}
    <p class="warn muted" id="back-warning"><Icon name="info" /> {messages.BACK_COUNTS}</p>
  {/if}
  <div class="actions">
    {#each buttons as button (button)}
      {#if button === 'back'}
        <button
          type="button"
          class="btn"
          class:before={main === 'done'}
          aria-describedby={warnBack ? 'back-warning' : undefined}
          onkeydown={ignoreKeyRepeat}
          onclick={onback}
        >
          Back
        </button>
      {:else if button === 'next'}
        <button type="button" class="btn" onkeydown={ignoreKeyRepeat} onclick={onnext}>
          Next step
        </button>
      {:else}
        <button
          type="button"
          class="btn primary grow"
          data-main
          bind:this={mainElement}
          onkeydown={ignoreKeyRepeat}
          onclick={pressMain}
        >
          {mainLabel}
        </button>
      {/if}
    {/each}
    <!-- After "Done" in the keyboard order (docs/specs/lessons.md section 11, rule 7). -->
    {#if step.kind === 'tracing' && !earlier}
      <button type="button" class="btn link" onclick={() => (clears += 1)}>Clear</button>
    {/if}
  </div>
</div>
