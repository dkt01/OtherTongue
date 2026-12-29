<!--
  One step, as a task page (docs/design-standard, chapter 6): the header, the part that scrolls and
  the action bar. After an answer, the action bar shows the result. An earlier step uses the same
  screen, read only.
-->
<script lang="ts">
  import type { Snippet } from 'svelte';
  import { tick, untrack } from 'svelte';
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
  import {
    eachFrame,
    inFree,
    keepChoiceAsk,
    RING_PX,
    scrollFromBar,
    showInTask,
    watchCovered,
  } from './reveal';
  import { leaveStep, moveFrom, replayStage, type Move } from './step-motion';
  import { hasKeyboard, revealScroll, showsResult } from './task';
  import WordCard from './WordCard.svelte';
  import {
    dotStates,
    entryWord,
    focusAfterMove,
    showsMeaning,
    showsRomanization,
    UNPIN_WATCH_FRAMES,
    wordMoves,
    wordPlace,
    wordStatus,
    type WordButton,
    type WordStatus,
  } from './word-pager';

  let {
    draft,
    session,
    items,
    sound,
    helpers,
    message,
    feedbackKey,
    announcement,
    accept,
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
    onretype,
    onwithout,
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
    /**
     * The press guard of the player (press.ts): true if this press of the control counts. "Next
     * word" is on the main button, so it shares the guard of "Continue". Without that, a double
     * press on "Continue" would also press "Next word", and a double press on the last "Next word"
     * would also press "Continue".
     */
    accept: (control: WordButton, clicks?: number) => boolean;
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
    /** The text of the retype after a miss. */
    onretype: (text: string) => void;
    /** "Continue without typing". */
    onwithout: (event: MouseEvent) => void;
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
  /**
   * The step has the Telugu keyboard. While its panel is open, the bars stay pinned only if the
   * content keeps 30% of the viewport height (keys-room.ts). The action bar is then directly above
   * the panel. In the other case nothing is pinned, and the panel is on top of the page.
   */
  const keys = $derived(hasKeyboard(session));

  let scroller = $state<HTMLElement>();
  let bar = $state<HTMLElement>();
  /** True after the first step of this screen is in the page. */
  let entered = false;
  // A new step starts at its top. The part that scrolls is the same element for each step, and so
  // are the 2 parts of the step in it. Thus the motion of a new step starts again here
  // (docs/design-standard/motion.md, motion 3). The first step of this screen has new parts, so
  // the browser starts its motion.
  $effect(() => {
    void view;
    if (!scroller) return;
    scroller.scrollTo(0, 0);
    if (entered) replayStage(scroller);
    entered = true;
  });

  /** Where the step on screen came from: the style sheet reads it (lesson.css). */
  let move = $state<Move>('next');
  /** Where the word card on screen came from. Nothing after a change of step. */
  let turned = $state<Move>();
  /** Removes the copy of the old step that is on its way out. */
  let endLeave: (() => void) | undefined;
  $effect(() => () => endLeave?.());

  /** The status region of the text that asks again. */
  let askRegion = $state<HTMLElement>();
  /**
   * With the Telugu keyboard, the text that asks again is directly after the answer field, in one
   * box with it (AnswerField.svelte), in each layout. This scrolls so that the box shows. With no
   * text, nothing scrolls.
   *
   * - The bars are pinned: the task scrolls. The action bar is in view, above the keyboard panel.
   * - The bars are not pinned: the page scrolls. The keyboard panel is on top of the lower part of
   *   the page, and the page has a `scroll-padding-bottom` of the panel height
   *   (keyboard/placement.ts), so the box shows above the panel.
   */
  function showAsk() {
    const box = askRegion?.parentElement;
    if (!keys || !scroller || !box || !askRegion?.textContent?.trim()) return;
    const { top, bottom } = box.getBoundingClientRect();
    const pinned = !!scroller.closest(`[${PINNED_ATTRIBUTE}="true"]`);
    showInTask({ top: top - RING_PX, bottom }, scroller, pinned);
  }

  /**
   * A press on the main button, also from Enter in the answer field. On a step with the Telugu
   * keyboard, "Check" gives no result for an empty field and for English letters. The focus then
   * goes to the answer field, and the page shows the field and the text. The focus moves before
   * the text comes, so that a screen reader says the field first and then the text, one time.
   */
  function pressMain(event: MouseEvent) {
    if (moves?.main === 'word') {
      void turn(1, 'main', event.detail);
      return;
    }
    const before = feedbackKey;
    onmain(event);
    // A new key: the press checked the answer. The step is still open, so it has no result. A
    // retype also keeps the keyboard, but the player moves its focus.
    if (feedbackKey === before || !keys || !open) return;
    askRegion?.parentElement?.querySelector('input')?.focus({ preventScroll: true });
    void tick().then(showAsk);
  }

  /**
   * "Check" from a quiz item: Enter in an answer field, or Enter on a choice (docs/design-standard,
   * chapter 7, "Quiz choice", rule 8). On a choice, the press can give the text that asks again
   * and no result. That text is in the action bar. While the bars are not pinned, the action bar
   * is after the content, so the text can be out of view. The focus then goes to the main button,
   * and the page shows the button with the text directly above it.
   *
   * If the place of the text is out of view before the press, the focus moves before the text
   * comes. Thus a screen reader says the button first and then the text, one time. The text can
   * also go out of view after it comes: it has more lines than its place, or it makes the bars too
   * high for the pinned layout. layout/pinned.ts ends that layout some frames later, as after a
   * word move (`UNPIN_WATCH_FRAMES`). In these 2 cases the focus moves after the text came.
   * `keepChoiceAsk` has each case.
   */
  function submit() {
    const button = mainElement;
    if (step.kind !== 'choice' || !button) {
      button?.click();
      return;
    }
    const before = feedbackKey;
    const hidden = !!askRegion && !inFree(askRegion);
    button.click();
    // The same key: the press guard did not take the press. A step that is not open has a result.
    if (feedbackKey === before || !open) return;
    if (hidden) button.focus();
    void tick().then(() => {
      const text = askRegion?.firstElementChild;
      const panes = scroller;
      if (text && panes) eachFrame(() => keepChoiceAsk(text, panes, button), UNPIN_WATCH_FRAMES);
    });
  }

  // A press on "Check" with a mouse or a finger takes the focus from the field, so the keyboard
  // panel closes. The panel opens again some time after the field has the focus. Only then the
  // page has its padding, and the bars can change between pinned and not pinned. So the box shows
  // again each time that a keyboard covers more of the window: the panel is open then, or it is
  // higher than before.
  $effect(() => {
    if (keys) return watchCovered(showAsk);
  });

  /**
   * A "New words" step shows one word on each screen (word-pager.ts). The engine has one step for
   * all the words, so the place is a state of this screen: the browser history and the saved
   * events do not know it.
   */
  let place = $state.raw<{ view: number; index: number }>();
  /** What the status line says after "Next word" or "Back". Nothing when a step comes in. */
  let said = $state.raw<WordStatus>();
  /** True after the press guard accepted a word move on the step that the screen shows. */
  let moved = false;
  // Before the page changes, so that the first render of a step has its word. A move back from a
  // later step comes in at the last word.
  $effect.pre(() => {
    const to = view;
    const count = step.kind === 'present' ? step.items.length : 0;
    untrack(() => {
      if (place?.view === to) return;
      // The old step is still in the page here: a copy of it stays for its way out.
      if (place) {
        move = moveFrom(place.view, to);
        endLeave?.();
        endLeave = scroller && leaveStep(scroller, move);
      }
      turned = undefined;
      place = { view: to, index: entryWord(place?.view ?? null, to, count) };
      said = undefined;
      moved = false;
    });
  });
  /** The settings that add a part to a word card, or remove one. */
  const cardParts = $derived(`${helpers.romanization} ${helpers.english} ${letterNames}`);
  // After a change of one of them, the card shows other parts than the status line says. So the
  // line becomes empty. A screen reader does not say text that goes away.
  $effect.pre(() => {
    void cardParts;
    said = undefined;
  });
  const word = $derived(place?.view === view ? place.index : 0);
  /** What the buttons of the action bar do on a "New words" step. */
  const moves = $derived(
    step.kind === 'present' ? wordMoves({ word, count: step.items.length, view, position }) : null,
  );

  /**
   * No bar is pinned: the action bar is after the content, so the word can be out of view. The
   * browser brings the element that gets the focus into view.
   */
  const focusWord = () => scroller?.querySelector<HTMLElement>('[data-word]')?.focus();

  /** Ends the watch of `watchPinned`. */
  let unwatch: (() => void) | undefined;
  // A new step, and the end of this screen, end the watch.
  $effect(() => {
    void view;
    return () => unwatch?.();
  });

  /**
   * A new word can change the buttons, and the bars can then be too high for the pinned layout.
   * layout/pinned.ts measures the bars in a later frame. So the bars can be pinned at the press
   * and not pinned some frames later. If that occurs while the focus is still in the action bar,
   * the focus moves to the new word, as after a press with no pinned bar.
   *
   * The watch ends after `UNPIN_WATCH_FRAMES` frames. A change that comes later is not from the
   * press, for example a turn of the phone. The focus then stays where it is.
   */
  function watchPinned(page: Element) {
    const observer = new MutationObserver(() => {
      if (page.getAttribute(PINNED_ATTRIBUTE) === 'true') return;
      const inBar = !!bar?.contains(document.activeElement);
      unwatch?.();
      if (inBar) focusWord();
    });
    observer.observe(page, { attributes: true, attributeFilter: [PINNED_ATTRIBUTE] });
    const stop = () => unwatch?.();
    bar?.addEventListener('focusout', stop);
    let left = UNPIN_WATCH_FRAMES;
    let frame = requestAnimationFrame(function count() {
      left -= 1;
      if (left <= 0) stop();
      else frame = requestAnimationFrame(count);
    });
    unwatch = () => {
      observer.disconnect();
      bar?.removeEventListener('focusout', stop);
      cancelAnimationFrame(frame);
      unwatch = undefined;
    };
  }

  /**
   * "Next word" (`by` 1) and "Back" to the word before (`by` -1). `clicks` is `MouseEvent.detail`
   * of the press.
   *
   * The first word move of a step gives the click count to the press guard. A slow double click
   * on the button that brought the step in must not also change the word. After that move, the
   * guard gets only the time. A learner presses the same button for each word, and a browser
   * counts 2 presses at one place as a double click for much longer than `DOUBLE_PRESS_MS`.
   */
  async function turn(by: 1 | -1, pressed: WordButton, clicks: number) {
    if (step.kind !== 'present') return;
    if (!(moved ? accept(pressed) : accept(pressed, clicks))) return;
    moved = true;
    const index = word + by;
    const item = items.item(step.items[index]!);
    place = { view, index };
    turned = by < 0 ? 'back' : 'next';
    // The text of this moment. A helper switch that changes later makes the line empty: it does
    // not say the word again.
    said = wordStatus(index, step.items.length, item, {
      names: naming(item.script),
      romanization: showsRomanization(step.romanization, helpers.romanization),
      meaning: showsMeaning(item, helpers.english),
    });
    await tick();
    unwatch?.();
    if (!scroller || !moves) return;
    const page = scroller.closest(`[${PINNED_ATTRIBUTE}]`);
    const pinned = page?.getAttribute(PINNED_ATTRIBUTE) === 'true';
    const focus = focusAfterMove(pinned, pressed, moves);
    if (focus === 'word') {
      focusWord();
      return;
    }
    if (focus === 'first') bar?.querySelector<HTMLElement>('.actions button')?.focus();
    if (focus === 'main') mainElement?.focus();
    if (page) watchPinned(page);
    // The bars are pinned: only the content scrolls, so the button with the focus stays in view.
    // The content scrolls only if a part of the step dots or of the new word is out of view. The
    // scroll leaves `RING_PX` of room above the dots, because a browser can round a scroll
    // position to a whole number of px.
    const dots = scroller.querySelector('.wpager')?.getBoundingClientRect();
    const shown = scroller.querySelector('[data-word]')?.getBoundingClientRect();
    if (!dots || !shown) return;
    const down = revealScroll(
      { top: dots.top - RING_PX, bottom: shown.bottom },
      scroller.getBoundingClientRect(),
    );
    if (down !== 0) scroller.scrollBy({ top: down });
  }

  function pressBack(event: MouseEvent) {
    if (moves?.back === 'word') void turn(-1, 'back', event.detail);
    else onback(event);
  }

  function pressNext(event: MouseEvent) {
    if (moves?.next === 'word') void turn(1, 'next', event.detail);
    else onnext(event);
  }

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
    // A "New words" step: "Back" and "Next word" also go from word to word.
    if (moves) return [...(moves.back ? ['back'] : []), ...(moves.next ? ['next'] : []), 'main'];
    const back = view > 0 ? ['back'] : [];
    if (earlier) return [...back, ...(view + 1 < position ? ['next'] : []), 'main'];
    // Tracing only: "Done" comes before "Back" for the keyboard, and CSS shows "Back" to its left.
    return main === 'done' ? ['main', ...back] : [...back, 'main'];
  });
  const mainLabel = $derived(
    moves?.main === 'word'
      ? 'Next word'
      : {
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
  text. It is in the action bar. With the Telugu keyboard, the answer field puts the region
  directly after the field (`ask` of QuizItemProps). The focus goes to the field then, so that the
  keyboard panel stays open, and the learner reads the text where the answer goes. The region does
  not move when the bars change between pinned and not pinned: a screen reader says only a text
  that comes into a region that is already in the page.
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
<div class="panes" data-move={move} bind:this={scroller}>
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
        <!-- The step dots. The words say the place, so the dots are a decoration. -->
        {#if step.items.length > 1}
          <p class="wpager">
            <span class="dots" aria-hidden="true">
              {#each dotStates(word, step.items.length) as state, i (i)}<i class={state}></i>{/each}
            </span>
            {wordPlace(word, step.items.length)}
          </p>
        {/if}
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

  <div class="resp" data-turn={turned}>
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
            onsubmit={submit}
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
<!--
  The new word after "Next word" or "Back", for example "Word 2 of 3: అవును, avunu, yes". The region
  is in the page before it has text, so that a screen reader says the text.
-->
<p class="visually-hidden" role="status" data-word-status>
  {#if said}
    {`${said.place}: `}{#each said.parts as part, i (i)}{i > 0 ? ', ' : ''}<span lang={part.lang}>
        {part.text}
      </span>{/each}
  {/if}
</p>

<!-- svelte-ignore a11y_no_static_element_interactions (the keys only scroll, as in the browser) -->
<div class="abar" bind:this={bar} onkeydown={(event) => scrollFromBar(event, scroller)}>
  {#if open && !keys}{@render ask()}{/if}
  <!-- Not a live region: the player moves the focus to the heading of the result. -->
  {#if result && 'quiz' in step}
    <Feedback
      {step}
      {items}
      draft={session.drafts[view]}
      retypeControls={earlier
        ? undefined
        : {
            value: session.retypes[view] ?? '',
            ontext: onretype,
            onsubmit: () => mainElement?.click(),
            onwithout,
          }}
    />
  {/if}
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
          onclick={pressBack}
        >
          Back
        </button>
      {:else if button === 'next'}
        <button type="button" class="btn" onkeydown={ignoreKeyRepeat} onclick={pressNext}>
          {moves?.next === 'word' ? 'Next word' : 'Next step'}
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
