<!--
  The places Learn and Script (docs/design-standard/layout-navigation.md, "Home on a phone" and
  "Home on desktop"): the title, the helper switches, the next-lesson card, the due card and the
  path of word tiles. Script also has the letters. A press on a tile shows the lesson: on a phone
  as its own page, on a wide screen beside the path. On desktop, Learn also has the "Today" card
  in the side column. The rules are in next.ts, course.ts, view.ts and ../srs/due.ts. The frame of
  the page is PageShell.svelte.
-->
<script lang="ts">
  import { onMount, tick, untrack } from 'svelte';
  import { getAuth } from '../auth/auth.svelte';
  import { LANGUAGE } from '../packs/id';
  import { updatePack } from '../packs/startup';
  import ReportEntry from '../report/ReportEntry.svelte';
  import HelperSwitches, { type Helpers } from '../player/HelperSwitches.svelte';
  import Icon from '../player/Icon.svelte';
  import { getSettings } from '../settings/settings.svelte';
  import { syncStore } from '../sync/store.svelte';
  import type { CourseLesson, Unit } from './course';
  import { afterPaint } from './after-paint';
  import type { HomeData, Popup, Visit } from './load';
  import { mainNext, scriptNext } from './next';
  import NextLessonCard from './NextLessonCard.svelte';
  import PageShell from './PageShell.svelte';
  import PathIcon from './PathIcon.svelte';
  import { PANES_MEDIA, type ShellNav } from './places';
  import { plainClick } from './plain-click';
  import { EMAIL_PATH, homePath, type HomeRoute } from './routes';
  import { tileView, unitView } from './tiles';
  import UnitHeader from './UnitHeader.svelte';
  import UnitPath from './UnitPath.svelte';
  import {
    cardText,
    cardWord,
    dueText,
    isNewLearner,
    lessonsInTab,
    lessonState,
    noNextText,
    unitsInTab,
  } from './view';

  /** The letter of the language skin (docs/design-standard/motifs.md). */
  const SKIN_LETTER = 'అ';

  let {
    route,
    onnavigate,
    onback,
    onopen,
    nav,
    onemail,
    ontour,
    focusOnShow = false,
  }: {
    route: HomeRoute;
    onnavigate: (route: HomeRoute) => void;
    /** Closes the lesson page of a phone. */
    onback: () => void;
    onopen: (lessonId: string) => void;
    nav: ShellNav;
    /** To the page that adds an email address. */
    onemail: () => void;
    /**
     * Called once, when the first load ends, if the learner gets the first-run tour. It gets the
     * lesson that "Start lesson 1" opens.
     */
    ontour: (firstLesson: string | null) => void;
    /** True when the learner comes back from a lesson. The first load moves no focus. */
    focusOnShow?: boolean;
  } = $props();

  const settings = getSettings();
  const auth = getAuth();
  const media = window.matchMedia(PANES_MEDIA);

  let wide = $state(media.matches);
  let phase = $state<'loading' | 'error' | 'ready'>('loading');
  let announcement = $state('');
  /** The result of the last reset, in a status region that is already in the page. */
  let resetNote = $state('');
  let data = $state.raw<HomeData | null>(null);
  /** The path and the letters come one frame after the next-lesson card. */
  let listShown = $state(false);
  /**
   * A page with no list yet, or with none, is as tall as the screen, so that a place bar that is
   * not pinned does not move on the screen at the next state. A lesson page of a phone is short,
   * so not there.
   */
  const tall = $derived(wide || !route.selected);
  /**
   * The page of one lesson. It is a chunk of its own, because a visit to the path needs no such
   * page. It loads after the path shows, or before the page shows if the address names a lesson.
   */
  let LessonPage = $state.raw<typeof import('./LessonPage.svelte').default>();
  /** The chunk did not load. The lesson then has its title and "Try again". */
  let lessonFailed = $state(false);
  let lessonLoad: Promise<void> | undefined;
  /** The due reviews. Null until the count has loaded, and when it cannot load. */
  let due = $state<number | null>(null);
  /** The units that the learner opened or closed. */
  let toggled = $state<Record<string, boolean>>({});
  let root: HTMLElement;
  /** The lazy code of home, when the first load has it. */
  let lazy: typeof import('./load') | undefined;
  /** The visit to home for "What's new" (docs/specs/whats-new.md section 4). */
  let visit: Visit | undefined;
  /** The component is destroyed. A load that runs then does no more. */
  let gone = false;
  /** The open popup "What's new". */
  let popup = $state.raw<Popup | null>(null);

  const tab = $derived(route.tab);
  const script = $derived(tab === 'script');
  const lessons = $derived(data?.course.lessons ?? []);
  const tabLessons = $derived(lessonsInTab(lessons, tab));
  const units = $derived(unitsInTab(data?.course.units ?? [], tab));
  const next = $derived(data ? (script ? scriptNext : mainNext)(lessons, data.completed) : null);
  const selected = $derived(tabLessons.find((l) => l.id === route.selected) ?? null);
  const isDone = (lesson: CourseLesson) => lessonState(data?.progress[lesson.id]) === 'done';
  const notDone = $derived(tabLessons.filter((l) => !isDone(l)).length);
  const lessonPage = $derived(phase === 'ready' && !wide && selected !== null);
  /** On a wide screen, the lesson that shows beside the path. The next lesson has its card. */
  const sideLesson = $derived(wide && selected?.id !== next?.id ? selected : null);
  /** Nothing is started, done or reset: the page shows no zero and no empty box. */
  const newLearner = $derived(data ? isNewLearner(lessons, data.progress) : false);
  const heading = $derived(script ? 'Script' : 'Learn');
  /** All the lessons of each unit, for its stamp: the place Script shows a part of a unit. */
  const allLessons = $derived(new Map((data?.course.units ?? []).map((u) => [u.id, u.lessons])));
  const visible = $derived({
    romanization: settings.get('showRomanization'),
    english: settings.get('showEnglish'),
  });
  /** The unit that is open before the learner opens or closes one. */
  const startUnit = $derived(
    next?.unitNumber ?? units.find((u) => !u.lessons.every(isDone))?.number,
  );
  const isOpen = (unit: Unit) =>
    toggled[unit.id] ?? (unit.number === startUnit || unit.number === selected?.unitNumber);

  $effect(() => {
    const page =
      phase === 'error' ? 'Lessons could not load' : lessonPage ? selected!.title : heading;
    document.title = `${page} - Other Tongue`;
  });

  /** Focuses the first of these `data-focus` keys that is on the page. */
  async function focus(...keys: string[]) {
    await tick();
    for (const key of keys) {
      const element = root.querySelector<HTMLElement>(`[data-focus="${CSS.escape(key)}"]`);
      if (element) return element.focus();
    }
  }

  // The reader and the scheduler load on demand, after the first paint.
  const loadCode = async () => (lazy ??= await import('./load'));
  /** The mark of this mount. A new mount is a new page: its load step decides the festival again. */
  const mount = {};
  const read = async () => (await loadCode()).loadHome(mount);

  /** Home is the place Learn with no chosen lesson (docs/specs/whats-new.md section 1). */
  const isHome = (at: HomeRoute) => at.tab === 'lessons' && !at.selected;
  const startVisit = () => lazy?.startVisit((open) => (popup = open));

  /**
   * The note "New: days practiced", if this page view shows it (../practice/DayNote.svelte). The
   * top bar decides it, so a page with no day chip has no note. The lazy code is there when the
   * phase is `ready`.
   */
  const DayNote = $derived(phase === 'ready' ? lazy?.dayNoteNow() : null);
  /** The lazy code, for the parts of the page that show after the load step. */
  const code = $derived(phase === 'ready' ? lazy : undefined);

  /**
   * The "Today" card, if this page view shows it (../practice/TodayCard.svelte): on Learn, in the
   * side column of desktop, when 1 or more of its rows shows. The top bar decides the page view,
   * so the card and the chips show the same counts.
   */
  const TodayCard = $derived(phase === 'ready' && wide && !script ? lazy?.todayCardNow() : null);
  /** The lessons of the pack that are done now, for the last line of the card. */
  const doneCount = $derived(lessons.filter(isDone).length);
  /**
   * The notice and the last line of a festival day, if this page view shows them
   * (docs/specs/festivals.md section 6). They are on the page with the next-lesson card only.
   */
  const Festival = $derived(!lessonPage && tabLessons.length ? code?.festivalNow() : null);

  /** A visit to home with no load step (docs/specs/whats-new.md section 4, rule 2). */
  function visitWithNoLoad() {
    visit = startVisit();
    void visit?.check();
    visit?.show();
  }

  /** Home is not on the screen any more. An open popup goes away, and nothing is stored. */
  function endVisit() {
    visit?.end();
    visit = undefined;
    popup = null;
  }

  /** The learner closed the popup. No control opened it, so the title takes the focus. */
  function closePopup() {
    popup?.store();
    popup = null;
    void focus('heading');
  }

  function show(found: HomeData) {
    data = found;
    void found.due.then(
      (count) => {
        if (data === found) due = count;
      },
      (error: unknown) => console.warn('home: cannot count the due reviews', error),
    );
  }

  /** Shows new data. If that removes the focused control, the focus goes to the heading. */
  async function showKeepingFocus(found: HomeData) {
    const active = document.activeElement as HTMLElement | null;
    const held = active && root.contains(active) ? active : null;
    show(found);
    await tick();
    if (held && !held.isConnected) void focus('heading', 'lesson-heading');
  }

  /**
   * It resolves when the page of a lesson can show, or when it cannot load. It does not clear
   * `lessonFailed`: a load that the learner did not start must not remove the message.
   */
  function loadLessonPage(): Promise<void> {
    return (lessonLoad ??= import('./LessonPage.svelte').then(
      (parts) => {
        LessonPage = parts.default;
      },
      (error: unknown) => {
        console.warn('home: cannot load the lesson page', error);
        // The next call tries again.
        lessonLoad = undefined;
        lessonFailed = true;
      },
    ));
  }

  /** The title of the lesson that shows. The next lesson shows in its card. */
  async function focusLesson() {
    const id = route.selected;
    // The learner asked for the lesson, so a message of an earlier load goes away. The title
    // shows while the page loads, and it takes the focus.
    lessonFailed = false;
    void focus('lesson-heading', 'next-heading');
    if (LessonPage) return;
    await loadLessonPage();
    // The page has a new title element. Not if the learner left the lesson in that time.
    if (route.selected === id) await focus('lesson-heading', 'next-heading');
  }

  /** The sync version of the events that the page shows. */
  let dataVersion = 0;

  // A sync can bring progress of another device. Read it with no loading state.
  $effect(() => {
    const version = syncStore.version;
    if (phase !== 'ready' || version === dataVersion) return;
    dataVersion = version;
    void read()
      .then((found) => (found ? showKeepingFocus(found) : undefined))
      .catch((error: unknown) => console.warn('home: cannot show the synced progress', error));
  });

  /**
   * The home data, and whether a sync ran to its end before the read. The order is important: a
   * first sync that ends during the read has events that the data does not have. A "try again" load
   * decides no tour, and a guest or a sign-up here needs no sync, so those do not read the sync
   * state.
   */
  async function readAfterSync(again: boolean) {
    const synced = !again && !auth.dataHere && (await (await loadCode()).syncedNow());
    return { synced, found: await read() };
  }

  async function load(again = false) {
    endVisit();
    dataVersion = syncStore.version;
    phase = 'loading';
    listShown = false;
    announcement = '';
    // First the status region comes into the page. Then it gets its text.
    await tick();
    // "Try again" and "Check again" go away while this loads, so the heading takes the focus.
    if (again) void focus('heading');
    announcement = 'Loading your lessons…';
    try {
      await settings.ready;
      const code = await loadCode();
      // It listens before the content of home shows. "Try again" starts no decision.
      if (!gone && !again && isHome(route)) visit = startVisit();
      let { found, synced } = await readAfterSync(again);
      if (again || !found?.course.lessons.length) {
        // The first visit, or a try again: wait for the pack.
        await updatePack({ again });
        ({ found, synced } = await readAfterSync(again));
      } else {
        // Show the installed pack now. If a newer one arrives, show it.
        void updatePack()
          .then(async (changed) => {
            const newer = changed ? await read() : null;
            // Also for the page that is not there yet: it must not show the older pack later.
            if (newer) show((found = newer));
          })
          .catch((error: unknown) => console.warn('home: cannot show the new pack', error));
      }
      if (gone) return;
      if (!found) throw new Error('No content pack is installed');
      // "What's new" reads these facts before the tour: a new account gets its event first.
      if (!again) {
        const facts = {
          synced,
          onboardingDone: found.onboardingDone,
          hasProgress: Object.keys(found.progress).length > 0,
          releaseSeen: found.releaseSeen,
          rejectedRelease: found.rejectedRelease,
        };
        if (isHome(route)) await (visit ??= startVisit())?.check(facts);
        else await code.askOtherPlace(facts);
      }
      // Decided once, before the page shows, so that no tour opens over a page that is in use.
      if (!again && (await code.tourNow(found, synced))) {
        endVisit();
        ontour(mainNext(found.course.lessons, found.completed)?.id ?? null);
        return;
      }
      // The heading of the load phase goes away. If it has the focus, for example from a press on
      // the place of this page, the new heading takes the focus.
      const held = document.activeElement === root.querySelector('[data-focus="heading"]');
      // The lesson that the address names shows with the page, not after it.
      if (route.selected) await loadLessonPage();
      show(found);
      phase = 'ready';
      // The card is on the page first. The path is a second task, because one long task blocks
      // the input of a slow phone for longer.
      await tick();
      if (gone) return;
      // After "Back", the link of the festival notice that opened the next page takes the focus.
      if (focusOnShow || again || held)
        void focus(...code.openedLink(), 'heading', 'lesson-heading');
      // The content of home shows: the times of "What's new" start now.
      if (!again && isHome(route)) {
        if (visit) visit.show();
        else visitWithNoLoad();
      }
      await afterPaint();
      listShown = true;
      // Then the page of a lesson, so that a press on a tile shows it at once.
      void afterPaint().then(loadLessonPage);
    } catch (error) {
      console.warn('home: cannot show the lessons', error);
      endVisit();
      phase = 'error';
      void focus('error');
    }
  }

  onMount(() => {
    void load();
    // A change between the phone and the wide layout keeps the focus on the same control, or on
    // the heading of the same lesson.
    const relayout = () => {
      const active = document.activeElement as HTMLElement | null;
      const key = active && root.contains(active) ? active.dataset.focus : undefined;
      wide = media.matches;
      if (!key) return;
      // The next lesson has its button on its card, or on its lesson page of a phone. The button
      // of another lesson is not the same control.
      const twin = key === 'open' ? 'next-open' : key === 'next-open' ? 'open' : key;
      const same = selected && selected.id === next?.id ? twin : key;
      void focus(key, same, 'lesson-heading', 'next-heading', 'heading');
    };
    media.addEventListener('change', relayout);
    return () => {
      gone = true;
      media.removeEventListener('change', relayout);
      visit?.end();
    };
  });

  // The focus moves when the page changes (design, "Focus order"). It does not move on the first
  // load.
  let shown = untrack(() => route);
  $effect(() => {
    const now = route;
    untrack(() => {
      const before = shown;
      shown = now;
      if (!isHome(now)) endVisit();
      else if (!isHome(before) && phase === 'ready') visitWithNoLoad();
      if (now.tab !== before.tab) {
        toggled = {};
        void focus('heading');
      } else if (now.selected && now.selected !== before.selected) {
        resetNote = '';
        void focusLesson();
      } else if (!now.selected && before.selected) {
        resetNote = '';
        focusRow(before.selected);
      }
    });
  });

  function focusRow(lessonId: string) {
    const unit = units.find((u) => u.lessons.some((l) => l.id === lessonId));
    if (unit) toggled[unit.id] = true;
    void focus(`row-${lessonId}`, 'heading');
  }

  function pick(lesson: CourseLesson) {
    // The unit stays open when the learner comes back to the path.
    const unit = units.find((u) => u.lessons.includes(lesson));
    if (unit) toggled[unit.id] = true;
    if (route.selected === lesson.id) void focusLesson();
    else onnavigate({ tab, selected: lesson.id });
  }

  /** The dialog is closed. Show the new state, say what happened and focus the lesson title. */
  async function afterReset(note: string) {
    try {
      const found = await read();
      if (found) show(found);
    } catch (error) {
      console.warn('home: cannot show the reset', error);
    }
    resetNote = note;
    void focus('lesson-heading');
  }

  function toggleSwitch(name: keyof Helpers) {
    if (name === 'romanization') void settings.set('showRomanization', !visible.romanization);
    if (name === 'english') void settings.set('showEnglish', !visible.english);
  }

  /** The notice and its button go away, so the focus moves to the heading. */
  function closeNotice() {
    auth.dismissNotice();
    void focus('heading', 'lesson-heading');
  }
</script>

{#snippet switches()}
  <div role="group" aria-label="Helpers">
    <HelperSwitches helpers={visible} ontoggle={toggleSwitch} />
  </div>
{/snippet}

<!--
  Near the top of the page, so that a screen reader that starts at the title reads it. Not while
  the lessons load: the ready page draws the notice again, below the switches, so a click or the
  focus on its link would be lost.
-->
{#snippet notice()}
  {#if auth.deletionNotice}
    <!-- After each sign-in of an account with no verified email (ADR-0004 section 9). -->
    <div class="notice">
      <p>
        <strong>Your account has no verified email address.</strong> We delete an account after 18 months
        with no sign-in. With a verified email address, we warn you first.
      </p>
      <div class="notice-actions">
        <a class="button" href={EMAIL_PATH} onclick={plainClick(onemail)}>Add email address</a>
        <button type="button" class="button" onclick={closeNotice}>Not now</button>
      </div>
    </div>
  {/if}
{/snippet}

{#snippet pageHeading()}
  <h1 tabindex="-1" data-focus="heading">{heading}</h1>
  {#if script}
    <p class="first-line">Letters and reading. You do not need the speaking lessons first.</p>
  {/if}
{/snippet}

{#snippet resultNote()}
  <p class="reset-note" class:empty={!resetNote} role="status">
    {#if resetNote}<Icon name="info" />{resetNote}{/if}
  </p>
{/snippet}

<!-- The page of one lesson of the path, with its redo actions. -->
{#snippet lessonCard(lesson: CourseLesson, level: 1 | 2)}
  {#if LessonPage}
    {@const isNext = lesson.id === next?.id}
    {@const text = cardText(lesson, { tab, isNext, newLearner: newLearner && !script })}
    <LessonPage
      {lesson}
      progress={data!.progress[lesson.id]}
      showStatus={!isNext}
      {level}
      {visible}
      {onopen}
      {...text}
      afterTitle={level === 1 ? switches : undefined}
      onreset={(note) => void afterReset(note)}
    />
  {:else}
    <!-- The title shows while the file of the page loads, and when it cannot load. -->
    <svelte:element
      this={level === 1 ? 'h1' : 'h2'}
      class="lesson-title"
      tabindex="-1"
      data-focus="lesson-heading"
    >
      {lesson.title}
    </svelte:element>
    {#if lessonFailed}
      <p role="alert">This lesson could not load. Connect to the internet, then try again.</p>
      <button
        type="button"
        class="button primary"
        data-focus="retry"
        onclick={() => void focusLesson()}
      >
        Try again
      </button>
    {/if}
  {/if}
{/snippet}

<!-- The title, the helper switches, a notice, and the next lesson or why there is none. -->
{#snippet lead()}
  <div class="home-lead">
    {@render pageHeading()}
    {#if newLearner && !script}
      <p class="first-line"><strong>Welcome.</strong> Your first lesson starts with one word.</p>
    {/if}
    {@render switches()}
    {#if Festival}<Festival.Notice />{/if}
    {@render notice()}
    {#if DayNote}<DayNote />{/if}
    {#if next}
      {@const text = cardText(next, { tab, isNext: true, newLearner: newLearner && !script })}
      <NextLessonCard
        lesson={next}
        lead={text.lead}
        openLabel={text.openLabel}
        word={cardWord(next, tab, visible)}
        second={script}
        lang={LANGUAGE}
        letter={SKIN_LETTER}
        {onopen}
      />
    {:else}
      {@const none = noNextText(tab, tabLessons.length, notDone)}
      <div class="plain-card">
        <h2 class="lesson-title" tabindex="-1" data-focus="next-heading">{none.heading}</h2>
        <p>{none.text}</p>
      </div>
    {/if}
  </div>
{/snippet}

<!-- The count is a fact: the card has no button. A learner with no due item sees no card. -->
{#snippet dueCard()}
  {#if !script && due !== null && due > 0}
    {@const box = dueText(due, next !== null, notDone)}
    <p class="due-card">
      <PathIcon name="review" />
      <span>
        <strong>{box.lead}</strong>
        {box.note}
      </span>
    </p>
  {/if}
{/snippet}

{#snippet path()}
  {#if listShown}
    <div class="home-path">
      {#if tabLessons.some((l) => l.draft)}
        <p class="legend muted">
          <span class="draft-tag"><PathIcon name="alert" /> Draft</span> means: not yet checked by a native
          speaker.
        </p>
      {/if}
      {#each units as unit (unit.id)}
        {@const open = isOpen(unit)}
        <UnitHeader
          unit={unitView(unit, {
            progress: data!.progress,
            completed: data!.completed,
            all: allLessons.get(unit.id),
          })}
          {open}
          plain={newLearner}
          ontoggle={() => (toggled[unit.id] = !open)}
        />
        {#if open}
          <UnitPath
            tiles={unit.lessons.map((lesson) =>
              tileView(lesson, {
                progress: data!.progress[lesson.id],
                nextId: next?.id,
                currentId: sideLesson?.id,
                visible,
              }),
            )}
            hrefOf={(id) => homePath({ tab, selected: id })}
            lang={LANGUAGE}
            onpick={(id) => pick(unit.lessons.find((lesson) => lesson.id === id)!)}
          />
        {/if}
      {/each}
    </div>
  {/if}
{/snippet}

<!-- The letters come with the path, so the lazy code of home has their component: the first
     load of the app stays small (scripts/check-bundle-size.mjs). -->
{#snippet letters()}
  {#if script && listShown && code}
    <div class="home-letters">
      <code.LetterGrid
        letters={code.scriptLetters(data!.course)}
        inReview={data!.inReview}
        {visible}
      />
    </div>
  {/if}
{/snippet}

<PageShell place={script ? 'script' : 'learn'} {nav} content={phase === 'ready'} loads>
  <div class="contents" bind:this={root}>
    {#if phase !== 'ready'}
      <div class="page" class:tall>
        <h1 tabindex="-1" data-focus="heading">{heading}</h1>
        {#if phase === 'error'}{@render notice()}{/if}
        <p role="status">{phase === 'loading' ? announcement : ''}</p>
        {#if phase === 'loading'}
          <div aria-hidden="true">
            <div class="skeleton"></div>
            <div class="skeleton"></div>
            <div class="skeleton"></div>
          </div>
        {:else}
          <h2 tabindex="-1" data-focus="error">The lessons could not load</h2>
          <p>Your progress is safe on this device. Connect to the internet, then try again.</p>
          <button
            type="button"
            class="button primary"
            data-focus="retry"
            onclick={() => void load(true)}
          >
            Try again
          </button>
        {/if}
      </div>
    {:else if tabLessons.length === 0}
      <div class="page" class:tall>
        {@render pageHeading()}
        {@render notice()}
        <h2>No {script ? 'script ' : ''}lessons yet</h2>
        <p>New lessons come with a content update.</p>
        <button type="button" class="button" data-focus="check" onclick={() => void load(true)}>
          Check again
        </button>
      </div>
    {:else if lessonPage}
      <div class="home">
        {@render resultNote()}
        <button type="button" class="button quiet" data-focus="back" onclick={onback}>
          <PathIcon name="back" />Back to the path
        </button>
        <div class="plain-card">{@render lessonCard(selected!, 1)}</div>
        {@render notice()}
      </div>
    {:else if wide}
      <div class="home wide" class:tall={!listShown}>
        <div class="home-main">
          {@render lead()}
          {#if sideLesson}
            <a
              class="button skip"
              data-focus="skip"
              href="#lesson-side"
              onclick={plainClick(() => void focus('lesson-heading'))}
            >
              Skip to lesson
            </a>
          {/if}
          {@render path()}
        </div>
        <div class="home-side" id="lesson-side">
          {@render resultNote()}
          {#if sideLesson}
            {@const shown = sideLesson}
            <div class="plain-card">
              {@render lessonCard(shown, 2)}
              <button
                type="button"
                class="button quiet"
                data-focus="back"
                onclick={() => focusRow(shown.id)}
              >
                <PathIcon name="back" />Back to the path
              </button>
            </div>
          {/if}
          {@render dueCard()}
          <!-- The "Today" card, or the card of a new learner in its place. -->
          {#if TodayCard}
            <TodayCard inReview={data!.inReview.size} done={doneCount} total={lessons.length} />
          {:else if newLearner && !script && code}
            <code.GoodToKnow />
          {/if}
          {@render letters()}
        </div>
      </div>
    {:else}
      <div class="home" class:tall={!listShown}>
        {@render lead()}
        {@render dueCard()}
        {@render path()}
        {@render letters()}
      </div>
    {/if}
    <!-- The last line of a festival day comes with the path, so it moves no part that is in view. -->
    {#if Festival && listShown}<Festival.Last />{/if}
    <ReportEntry place={{ screen: script ? 'script' : 'lessons' }} />
    {#if popup}<popup.Sheet seen={popup.seen} onclose={closePopup} />{/if}
  </div>
</PageShell>
