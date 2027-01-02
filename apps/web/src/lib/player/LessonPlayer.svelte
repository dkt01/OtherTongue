<!--
  The lesson player: loads one lesson, runs it with the engine and saves the events. The logic is
  in session.ts, history.ts and record.ts. It loads as its own chunk.
-->
<script lang="ts">
  import { compareAnswer } from '@othertongue/lang-te/text';
  import { onDestroy, tick } from 'svelte';
  import { getEventLog } from '../events/log';
  import { PINNED_ATTRIBUTE, pinnedParts } from '../layout/pinned';
  import {
    createLessonEngine,
    hasAudioFacet,
    isRetyping,
    LessonInputError,
    resolvableDueReviews,
  } from '../lesson/engine';
  import type { LessonInput } from '../lesson/types';
  import { NO_CHANGE, NO_PRACTICE, showEndStreak, type EndPractice } from '../practice/end';
  import { getPractice } from '../practice/store.svelte';
  import type { StreakChange } from '../practice/streak';
  import { decideInstallBox } from '../pwa/decide';
  import type { VoiceCheck } from '../settings/definitions';
  import { getSettings } from '../settings/settings.svelte';
  import { createDeviceVoice, setDeviceVoice } from './device-voice.svelte';
  import EndScreen from './EndScreen.svelte';
  import { showFocused } from './focus-in-view';
  import type { Helpers } from './HelperSwitches.svelte';
  import { readEnd, reviewKinds, type ReviewKind } from './gains';
  import { createLessonHistory } from './history';
  import { createItems, type Items } from './items';
  import { followKeys } from './keys-room';
  import LeaveDialog from './LeaveDialog.svelte';
  import {
    requireNames,
    tryLoadSpeller,
    presentedItems,
    setLetterNaming,
    showsScript,
    type Speller,
  } from './letter-names';
  import LetterNamesNotice from './LetterNamesNotice.svelte';
  import './lesson.css';
  import { heading, LETTER_NAMES_FAILED, listenFirst, needAnswer, summary } from './messages';
  import { createPressGuard } from './press';
  import { createRecorder } from './record';
  import { markReturn } from './return-motion';
  import * as run from './session';
  import { prepareLesson, unanswered } from './start';
  import StartScreen from './StartScreen.svelte';
  import StepScreen from './StepScreen.svelte';
  import { hasKeyboard } from './task';
  import type { LoadedLesson } from './types';
  import { findTeluguVoice } from './voice';
  import VoiceCheckDialog from './VoiceCheckDialog.svelte';
  import { createReportForm } from '../report/form.svelte';
  import ReportButton from '../report/ReportButton.svelte';
  import ReportSheetHost from '../report/ReportSheetHost.svelte';
  import type { Place } from '../report/report';

  let { lessonId, onexit }: { lessonId: string; onexit: () => void } = $props();

  const engine = createLessonEngine(compareAnswer);
  const settings = getSettings();
  const accept = createPressGuard();
  const voice = createDeviceVoice(settings);
  setDeviceVoice(voice);
  /** Loaded with the lesson. */
  let speller = $state.raw<Speller | null>(null);
  /** The one accessor of "letter names on": the setting is on and the names table is loaded. */
  const namesOn = $derived(settings.get('quizLetterNames') && speller !== null);
  setLetterNaming((script) => (namesOn && speller ? speller(script) : null));
  /** What the learner hears after a choice of letter names, for the step it was made on. */
  let namesNote = $state<{ view: number; text: string; failed: boolean } | null>(null);
  /**
   * The presses of "Use letter names" on the notice for which the names did not load. It changes
   * on each such press, so that the failure is announced again, as `saveAttempt` does.
   */
  let noticeFailures = $state(0);
  /** The step on which the learner turned the setting on late. Null before that. */
  let offeredAt = $state<number | null>(null);

  let saveFailed = $state(false);
  /** Changes on each failed "Save again", so that the failure is announced again. */
  let saveAttempt = $state(0);
  let savedMessage = $state('');
  const recorder = createRecorder(
    (event) => getEventLog().appendEvent(event),
    (saved) => {
      saveFailed = !saved;
      if (!saved) savedMessage = '';
    },
    () => namesOn,
  );

  let phase = $state<'loading' | 'error' | 'start' | 'step' | 'finishing' | 'end'>('loading');
  let lesson = $state.raw<{ input: LessonInput; items: Items; draft: boolean } | null>(null);
  let session = $state.raw<run.Session | null>(null);
  let leaveOpen = $state(false);
  /** The end screen has the install box. Decided before the screen renders. */
  let installBox = $state(false);
  /** The kind of each item that this run put into review. Read before the end screen renders. */
  let newKinds = $state.raw<ReviewKind[]>([]);
  /** The store of the day counts. The end reads it one time. */
  const practiceStore = getPractice();
  /** The day counts after this run, and the change of the streak. Read before the end renders. */
  let endPractice = $state.raw<EndPractice>(NO_PRACTICE);
  let streakChange = $state.raw<StreakChange>(NO_CHANGE);
  let message = $state('');
  let feedbackKey = $state(0);
  let announcement = $state('');
  let root: HTMLElement;
  /** One for all screens of the lesson, so an open form and its draft stay. */
  const report = createReportForm();
  /** Where the learner is now. The form asks when it has loaded. */
  const reportPlace = (): Place =>
    lesson
      ? { screen: 'lesson', lessonId, lessonTitle: lesson.input.lesson.title_en }
      : { screen: 'lesson' };
  /** Gives the lesson with the due reviews of this start, for one sound state. */
  let lessonFor: (sound: run.Sound) => LoadedLesson;
  let restarting = false;
  /** The offer of this run of the lesson has been made. */
  let offerMade = false;
  let destroyed = false;

  /** The notice takes the place of the first step that shows Telugu letters. */
  const notice = $derived(
    !namesOn &&
      !settings.get('letterNamesNoticeSeen') &&
      !!session &&
      session.view === session.engine.position &&
      showsScript(session.engine.step),
  );
  const offered = $derived(
    session && offeredAt === session.view ? presentedItems(session.engine) : [],
  );
  const sound = $derived<run.Sound>({
    on: settings.get('soundSteps'),
    voice: voice.hasVoice,
    clip: (ref) => !!lesson?.items.item(ref).clip,
  });
  const helpers = $derived<Helpers>({
    romanization: settings.get('showRomanization'),
    english: settings.get('showEnglish'),
    sound: sound.on,
  });

  const history = createLessonHistory(window.history, {
    onLesson: () => window.location.pathname.replace(/\/$/, '') === `/lesson/${lessonId}`,
    // The report form too. On the start screen (depth 0), "Back" leaves the lesson and ends the
    // form, as on each other screen of the app.
    dialogOpen: () => leaveOpen || voice.checking || report.isOpen(),
    closeDialog: () => {
      void report.close();
      leaveOpen = false;
      void closeVoiceCheck();
    },
    ended: () => phase === 'end',
    showStep,
    askToLeave: () => (leaveOpen = true),
    left: () => {
      // The path shows the return, and the new progress after the lesson end (return-motion.ts).
      markReturn(lessonId, phase === 'end');
      onexit();
    },
  });

  /** The heading of the result in the action bar (Feedback.svelte). */
  const RESULT_HEADING = '.abar h2';

  /**
   * The mark of a new result on the page, for its motion (lesson.css, motions 7 and 8). Each other
   * move of the focus is a new screen, and removes it. The value `bar` says that the result bar
   * comes up.
   */
  const RESULT_MOTION = 'data-up';
  /** The number of results that got the focus. A change makes `pin` measure its parts at once. */
  let resultCount = $state(0);

  async function focus(selector = 'h1') {
    await tick();
    const result = selector === RESULT_HEADING;
    if (!result) root.removeAttribute(RESULT_MOTION);
    root.querySelector<HTMLElement>(selector)?.focus();
    if (!result) return;
    // After the focus: the browser scrolls to the heading at its place, not to the place below
    // the edge where the bar starts.
    // A result makes the bar higher, and the bars can then stop to be pinned. The page measures
    // its parts again in a later frame. That is too late for the mark, so `pin` measures now: it
    // reads `resultCount`. This wait ends before the browser shows the result.
    resultCount += 1;
    await tick();
    // While the bars are not pinned (large text, or an open Telugu keyboard on a short phone), the
    // bar is the last part of the page, not a bar at the bottom edge of the window. It does not
    // come up then. So the heading stays where the layout keeps it, the field of a retype is at
    // its place when it gets the focus, and reveal.ts scrolls to that place.
    const pinned = root.getAttribute(PINNED_ATTRIBUTE) !== 'false';
    root.setAttribute(RESULT_MOTION, pinned ? 'bar' : '');
  }

  /**
   * The pages with an action bar: the lesson start, the letter names notice, each step and the
   * lesson end. Each one has "Report a problem" in the part that scrolls. The notice has its own
   * `barPage` value: it has new parts, and it has no Telugu keyboard.
   */
  const barPage = $derived(
    phase === 'start' || phase === 'end'
      ? phase
      : phase !== 'step'
        ? null
        : notice
          ? 'notice'
          : 'step',
  );
  const keys = $derived(!!session && hasKeyboard(session));
  /** The banner of a failed save. It is a pinned part while it shows. */
  let saveBanner = $state<HTMLElement>();
  /**
   * On a step with the Telugu keyboard: the element that counts the open keyboard panel as a
   * pinned part (keys-room.ts), and the height of the panel.
   */
  let keysPart = $state<HTMLElement>();
  let keysHeight = $state(0);
  const watchKeys = followKeys((height) => (keysHeight = height));
  /**
   * The header and the action bar of such a page stay in view while they fit (layout/pinned.ts).
   * The lesson end has no header.
   * The banner of a failed save is above the header, so it counts as a part too. The helper reads
   * `saveBanner`, so it starts again when the banner comes or goes. A new screen has new parts, so
   * it gets a new attachment.
   *
   * On a step with the Telugu keyboard, the open keyboard panel counts too (`keysPart`): the bars
   * stay in view only while the content keeps 30% of the viewport height. The helper reads
   * `keysHeight`, so it starts again, and measures at once, when the panel opens, closes or changes
   * its height. It reads `resultCount` for the same effect when a result comes (`focus`).
   */
  const pin = $derived(
    barPage
      ? pinnedParts(
          () => {
            void keysHeight;
            void resultCount;
            return [
              saveBanner,
              keysPart,
              ...root.querySelectorAll(':scope > header, :scope > .abar'),
            ];
          },
          { scrollBox: () => root.querySelector(':scope > .panes') },
        )
      : null,
  );

  /** Builds the lesson for the engine. It throws if the lesson cannot start. */
  function assemble(loaded: LoadedLesson, seed: number) {
    const due = resolvableDueReviews(loaded.dueReviews ?? [], loaded.records);
    if (due.missingRefs.length > 0) {
      console.warn('lesson player: dropped due reviews', due.missingRefs);
    }
    const input = {
      lesson: loaded.lesson,
      records: loaded.records,
      dueReviews: due.dueReviews,
      seed,
    };
    // A trial start, so that a lesson with a missing record fails here. It saves nothing.
    engine.startLesson(input);
    // With no flag, the lesson counts as a draft (docs/specs/lessons.md section 7).
    const items = createItems(loaded.records, loaded.kinRules);
    return { input, items, draft: loaded.draft !== false };
  }

  /** Reads the lesson and the events that give its due reviews. */
  const read = () => prepareLesson(lessonId, () => getEventLog().events());
  const newSeed = () => crypto.getRandomValues(new Uint32Array(1))[0]!;

  async function load() {
    phase = 'loading';
    try {
      const [prepared, names] = await Promise.all([
        read(),
        // A failed import must not stop a lesson that does not use the names.
        tryLoadSpeller(),
        findTeluguVoice(window.speechSynthesis),
        settings.ready,
      ]);
      voice.load();
      speller = requireNames(names, settings.get('quizLetterNames'));
      lessonFor = prepared;
      lesson = assemble(lessonFor(sound), newSeed());
      document.title = `${lesson!.input.lesson.title_en} - Other Tongue`;
      phase = 'start';
    } catch (e) {
      console.warn(
        'lesson player: cannot start the lesson',
        e instanceof LessonInputError ? e.missingRefs : e,
      );
      document.title = 'We could not load this lesson - Other Tongue';
      phase = 'error';
    }
    void focus();
  }
  void load();
  onDestroy(() => {
    destroyed = true;
    // A last try for events that are not saved. The queue goes away with the player.
    void recorder.retry();
    // Stops the test word of an open voice check. The play buttons stop their own audio.
    voice.destroy();
    document.title = 'Other Tongue';
  });

  async function saveAgain() {
    await recorder.retry();
    if (saveFailed) {
      saveAttempt += 1;
      return;
    }
    // The button is gone, so the focus moves to the heading.
    savedMessage = 'Progress saved.';
    void focus();
  }

  function apply(change: run.Change) {
    session = change.session;
    void recorder.record(change.events);
  }

  function clearMessages() {
    message = '';
    announcement = '';
    savedMessage = '';
  }

  /** Starts the lesson at step 1. */
  function begin() {
    clearMessages();
    offeredAt = null;
    offerMade = false;
    namesNote = null;
    noticeFailures = 0;
    recorder.startRun();
    apply(run.startSession(engine, lesson!.input, sound));
    phase = 'step';
  }

  /**
   * The choice of the notice (`fromNotice`) or of the button of a script quiz step. The step keeps
   * its focus on the button, and a status line says what changed.
   */
  async function chooseLetterNames(on: boolean, fromNotice: boolean) {
    const view = session?.view ?? 0;
    if (on && !speller) {
      // The table did not load with the lesson. Try again, and set nothing if it fails.
      speller = await tryLoadSpeller();
      if (!speller) {
        namesNote = { view, text: LETTER_NAMES_FAILED, failed: true };
        if (fromNotice) noticeFailures += 1;
        return;
      }
    }
    void settings.set('letterNamesNoticeSeen', true);
    void settings.set('quizLetterNames', on);
    // Turned on after a `present` step: one offer of what the lesson has presented. Turned off, the
    // offer goes, and turning on again does not make a second one.
    offeredAt = null;
    if (on && !offerMade && session && presentedItems(session.engine).length > 0) {
      offeredAt = session.view;
      offerMade = true;
    }
    message = '';
    namesNote = fromNotice
      ? null
      : { view, text: on ? 'Letter names on.' : 'Letter names off.', failed: false };
    if (fromNotice) void focus();
  }

  function start() {
    begin();
    history.reached(0);
    void focus();
  }

  /**
   * The lesson for "Do the lesson again". It is a new start, so the events of this run are saved
   * first, and then the due reviews are chosen again. If that is not possible, it keeps the due
   * reviews of this run that got no answer.
   */
  async function nextRun() {
    await recorder.retry();
    if (!saveFailed) {
      try {
        return assemble((await read())(sound), newSeed());
      } catch (e) {
        console.warn('lesson player: cannot choose the due reviews again', e);
      }
    }
    const { input } = lesson!;
    const dueReviews = unanswered(input.dueReviews, session!.engine.results);
    return { ...lesson!, input: { ...input, dueReviews } };
  }

  async function again() {
    if (restarting) return;
    restarting = true;
    const next = await nextRun();
    restarting = false;
    // The learner can leave while the app reads.
    if (destroyed || phase !== 'end') return;
    // No await between these two lines: the end screen cannot show the old run with the new records.
    lesson = next;
    begin();
    history.restart();
    void focus();
  }

  function showStep(view: number) {
    if (!session) return;
    clearMessages();
    apply(run.show(engine, session, view, sound));
    void focus();
  }

  /** "Continue", "Done" or "Skip this step". */
  function advance() {
    clearMessages();
    apply(run.leaveStep(engine, session!, sound));
    if (session!.engine.step) {
      history.reached(session!.view);
      void focus();
    } else void finish();
  }

  /**
   * The end screen: one read of the events for the new items in review and the day counts, and
   * then the decision about the install box, so that nothing shows later. The decision saves that
   * the box was shown, so it is the last wait.
   */
  async function finish() {
    if (phase === 'finishing') return;
    // The engine has no step now: no step screen can render while the app decides.
    phase = 'finishing';
    const data = await readEnd(recorder.saved, () => getEventLog().events(), practiceStore);
    const box = await decideInstallBox(() => destroyed);
    if (destroyed) return;
    installBox = box;
    // The records of the lesson give the kind of each item. The run had these records.
    newKinds = reviewKinds(data.newInReview, lesson!.items);
    endPractice = data.practice;
    // The end shows the streak now, so the store saves it as seen. No await from here to the
    // render: an end that does not show saves nothing.
    streakChange = showEndStreak(practiceStore, data.practice);
    phase = 'end';
    void focus();
  }

  function main(event: MouseEvent) {
    if (!session || !accept('main', event.detail)) return;
    switch (run.mainButton(session)) {
      case 'return':
        showStep(session.engine.position);
        history.reached(session.view);
        break;
      case 'check': {
        if (isRetyping(session.engine.step)) {
          checkRetype();
          break;
        }
        const result = run.check(engine, session, sound);
        const { position, step } = session.engine;
        const ask = run.needsListen(session)
          ? listenFirst(step!)
          : needAnswer(step!, session.played[position]);
        message = result.changed ? '' : ask;
        // A new key announces the same text again, when the step asks again.
        feedbackKey += 1;
        apply(result);
        // To the heading of the result, if the answer gave one. It is in no live region.
        if (result.changed) void focus(RESULT_HEADING);
        break;
      }
      default:
        advance();
    }
  }

  /**
   * "Check" of the retype. The focus is in the field after a check with no match, and on
   * "Continue" after the retype closes (docs/design-standard, chapter 7, "Retype after a miss").
   * It moves before the field becomes read-only, so that it is never lost.
   */
  function checkRetype() {
    const result = run.check(engine, session!, sound);
    clearMessages();
    const open = isRetyping(result.session.engine.step);
    const target = root.querySelector<HTMLElement>(open ? '.abar input' : '.abar [data-main]');
    target?.focus({ preventScroll: !open });
    apply(result);
  }

  /** "Continue without typing". It shares the press guard of the main button. */
  function continueWithout(event: MouseEvent) {
    if (accept('main', event.detail)) advance();
  }

  function back(event: MouseEvent) {
    if (accept('back', event.detail)) history.back();
  }

  function next(event: MouseEvent) {
    if (!session || !accept('next', event.detail)) return;
    showStep(session.view + 1);
    history.reached(session.view);
  }

  function skip(event: MouseEvent) {
    if (accept('skip', event.detail)) advance();
  }

  function reveal() {
    clearMessages();
    feedbackKey += 1;
    apply(run.reveal(engine, session!, sound));
    void focus(RESULT_HEADING);
  }

  function setSound(on: boolean) {
    void settings.set('soundSteps', on);
    // Turning sound on takes back "I cannot hear audio" and "No", so the app asks again.
    if (on) voice.checkAgain();
    // Before the lesson starts, the due reviews follow the switch: with sound off, none needs sound.
    // A running lesson keeps its due reviews.
    if (phase === 'start') lesson = assemble(lessonFor({ ...sound, on }), lesson!.input.seed);
    if (!session || phase !== 'step') return;
    const before = session;
    session = run.soundChanged(session, { ...sound, on });
    const { position, step } = session.engine;
    const reason = session.reading[position];
    announcement =
      step && reason && session !== before && session.view === position
        ? heading(step, lesson!.items, reason)
        : '';
  }

  /** Closes the voice check with no answer. The focus goes back to the play button. */
  async function closeVoiceCheck() {
    if (!voice.checking) return;
    const button = voice.close();
    await tick();
    button?.focus();
  }

  async function answerVoiceCheck(answer: VoiceCheck['answer']) {
    const button = voice.answer(answer);
    if (answer === 'yes') {
      await tick();
      button?.focus();
      return;
    }
    // The play button goes away, so the focus moves to the heading.
    if (answer === 'cannot-hear') setSound(false);
    else if (session) session = run.showReading(session);
    announcement = '';
    void focus();
  }

  function toggle(name: keyof Helpers) {
    if (name === 'romanization') void settings.set('showRomanization', !helpers.romanization);
    else if (name === 'english') void settings.set('showEnglish', !helpers.english);
    else setSound(!sound.on);
  }

  const words = $derived.by(() => {
    if (!lesson || !session) return [];
    const refs = lesson.input.lesson.new_items.length
      ? lesson.input.lesson.new_items
      : [...new Set(session.engine.results.map((r) => r.item))];
    return refs.map((ref) => lesson!.items.item(ref));
  });
</script>

<svelte:window onpopstate={(event) => history.popped(event.state)} />

{#snippet reportEntry()}
  <ReportButton form={report} place={reportPlace} />
{/snippet}

<!-- On each screen of the lesson, a control that gets the focus from the keyboard is fully in view. -->
<main class="lesson" bind:this={root} onfocusin={showFocused} {@attach pin}>
  {#if saveFailed}
    <div class="save-failed" role="alert" bind:this={saveBanner}>
      {#key saveAttempt}
        <p>
          Your progress could not be saved on this device. If you leave the lesson now, it can be
          lost.
        </p>
      {/key}
      <button type="button" class="btn" onclick={() => void saveAgain()}>Save again</button>
    </div>
  {/if}
  <p class="visually-hidden" role="status">{savedMessage}</p>
  <!-- It only measures: the style sheet hides it, and it has no content. -->
  {#if keys && barPage === 'step'}
    <div class="keys-part" bind:this={keysPart} {@attach watchKeys}></div>
  {/if}

  {#if phase === 'loading'}
    <p class="plain-page" role="status">Loading lesson…</p>
  {:else if phase === 'error'}
    <div class="plain-page">
      <h1 tabindex="-1">We could not load this lesson.</h1>
      <p role="alert">
        This lesson needs a content update. Connect to the internet and update, or go back to the
        path.
      </p>
      <div class="actions">
        <button type="button" class="btn primary" onclick={() => void load()}>Try again</button>
        <button type="button" class="btn" onclick={() => history.leave()}>Back to the path</button>
      </div>
    </div>
  {:else if phase === 'finishing'}
    <p class="visually-hidden" role="status">Loading…</p>
  {:else if phase === 'start' && lesson}
    <StartScreen
      draft={lesson.draft}
      lesson={lesson.input.lesson}
      steps={lesson.input.dueReviews.length + lesson.input.lesson.steps.length}
      usesSound={[...lesson.input.dueReviews, ...lesson.input.lesson.steps].some(
        (s) => s.kind === 'quiz' && hasAudioFacet(s.quiz),
      )}
      {helpers}
      ontoggle={toggle}
      showTip={!settings.get('lessonTipSeen')}
      ontipseen={() => void settings.set('lessonTipSeen', true)}
      onstart={start}
      onback={() => history.leave()}
      children={reportEntry}
    />
  {:else if phase === 'step' && session && lesson && notice}
    <LetterNamesNotice
      draft={lesson.draft}
      number={session.view + 1}
      total={session.engine.steps.length}
      failures={noticeFailures}
      onchoose={(on) => void chooseLetterNames(on, true)}
      onclose={() => (leaveOpen = true)}
      children={reportEntry}
    />
  {:else if phase === 'step' && session && lesson}
    <StepScreen
      letterNames={namesOn}
      {offered}
      {namesNote}
      onletternames={(on) => void chooseLetterNames(on, false)}
      draft={lesson.draft}
      {session}
      items={lesson.items}
      {sound}
      {helpers}
      {message}
      {feedbackKey}
      {announcement}
      {accept}
      ontoggle={toggle}
      onclose={() => (leaveOpen = true)}
      onmain={main}
      onback={back}
      onnext={next}
      onreveal={reveal}
      onskip={skip}
      onsoundoff={() => {
        setSound(false);
        // The focus moves to the heading, which says the same words.
        announcement = '';
        void focus();
      }}
      onreading={() => {
        session = run.showReading(session!);
        void focus();
      }}
      onfail={() => (session = run.playbackFailed(session!))}
      onworked={() => (session = run.playbackWorked(session!))}
      onplayed={(ref) => {
        message = '';
        session = run.markPlayed(session!, ref);
      }}
      ondraft={(draft) => {
        message = '';
        session = run.setDraft(session!, draft);
      }}
      onretype={(text) => (session = run.setRetype(session!, text))}
      onwithout={continueWithout}
      children={reportEntry}
    />
  {:else if phase === 'end' && session && lesson}
    <EndScreen
      draft={lesson.draft}
      summary={summary(session)}
      {words}
      {newKinds}
      practice={endPractice}
      change={streakChange}
      install={installBox}
      onpath={() => history.leave()}
      onagain={() => void again()}
      children={reportEntry}
    />
  {/if}

  <VoiceCheckDialog
    open={voice.checking}
    failed={voice.testFailed}
    onplay={voice.playTest}
    onanswer={(answer) => void answerVoiceCheck(answer)}
    onclose={() => void closeVoiceCheck()}
  />
  <LeaveDialog
    open={leaveOpen}
    unsaved={saveFailed}
    onstay={() => (leaveOpen = false)}
    onleave={() => {
      leaveOpen = false;
      history.leave();
    }}
  />
  <!-- A page with an action bar has it as the last item of its part that scrolls. -->
  {#if !barPage}{@render reportEntry()}{/if}
  <!-- Here, not with the button: the screens change under an open form. -->
  <ReportSheetHost form={report} />
</main>
