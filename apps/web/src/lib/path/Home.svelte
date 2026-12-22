<!--
  The home screen (design/OtherTongue-6l7.32, option B): the lessons and the script path, with the
  next lesson. On a wide screen the list and the lesson are two panes. On a phone they are two
  pages. The rules are in next.ts, course.ts and ../srs/due.ts.
-->
<script module lang="ts">
  /** The users who got the tour in this page load. A later visit to home shows none. */
  const tourDecided: string[] = [];
</script>

<script lang="ts">
  import { onMount, tick, untrack } from 'svelte';
  import { getAuth } from '../auth/auth.svelte';
  import { getEventLog } from '../events/log';
  import { appUpdate } from '../pwa/update.svelte';
  import { updatePack } from '../packs/startup';
  import UpdateNeededNotice from '../pwa/UpdateNeededNotice.svelte';
  import UpdateNotice from '../pwa/UpdateNotice.svelte';
  import ReportEntry from '../report/ReportEntry.svelte';
  import { updateNeeded } from '../pwa/update-needed.svelte';
  import HelperSwitches, { type Helpers } from '../player/HelperSwitches.svelte';
  import Icon from '../player/Icon.svelte';
  import { getSettings } from '../settings/settings.svelte';
  import { syncStore } from '../sync/store.svelte';
  import { scriptLetters, type CourseLesson, type Unit } from './course';
  import { afterPaint } from './after-paint';
  import LessonCard from './LessonCard.svelte';
  import LetterGrid from './LetterGrid.svelte';
  import type { HomeData } from './load';
  import Masthead from './Masthead.svelte';
  import { mainNext, scriptNext } from './next';
  import './path.css';
  import { plainClick } from './plain-click';
  import ProgressPanel from './ProgressPanel.svelte';
  import { canRedo, resetDoneText, resetLesson } from './redo';
  import RedoOptions from './RedoOptions.svelte';
  import { EMAIL_PATH, type HomeRoute, type Tab } from './routes';
  import Tabs from './Tabs.svelte';
  import UnitList from './UnitList.svelte';
  import { cardText, dueText, lessonsInTab, lessonState, noNextText, unitsInTab } from './view';

  let {
    route,
    onnavigate,
    onback,
    onopen,
    onsettings,
    onsearch,
    onemail,
    onhelp,
    ontour,
    focusOnShow = false,
  }: {
    route: HomeRoute;
    onnavigate: (route: HomeRoute) => void;
    /** Closes the lesson page of a phone. */
    onback: () => void;
    onopen: (lessonId: string) => void;
    onsettings: () => void;
    /** To the dictionary search field. */
    onsearch: () => void;
    /** To the page that adds an email address. */
    onemail: () => void;
    onhelp: () => void;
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
  const media = window.matchMedia('(min-width: 48rem)');

  let wide = $state(media.matches);
  let phase = $state<'loading' | 'error' | 'ready'>('loading');
  let announcement = $state('');
  /** The result of the last reset, in a status region that is already in the page. */
  let resetNote = $state('');
  let data = $state.raw<HomeData | null>(null);
  /** The unit list and the letters come one frame after the lesson card. */
  let listShown = $state(false);
  /**
   * A page with no list yet, or with none, is as tall as the screen, so that the tabs of a phone
   * do not move on the screen at the next state. A lesson page of a phone is short, so not there.
   */
  const tall = $derived(wide || !route.selected);
  /** The due reviews. Null until the count has loaded, and when it cannot load. */
  let due = $state<number | null>(null);
  /** The units that the learner opened or closed. */
  let toggled = $state<Record<string, boolean>>({});
  let root: HTMLElement;

  const tab = $derived(route.tab);
  const script = $derived(tab === 'script');
  const progressTab = $derived(tab === 'progress');
  const lessons = $derived(data?.course.lessons ?? []);
  const tabLessons = $derived(lessonsInTab(lessons, tab));
  const units = $derived(unitsInTab(data?.course.units ?? [], tab));
  const next = $derived(data ? (script ? scriptNext : mainNext)(lessons, data.completed) : null);
  /** The Progress tab says what the main "Next" offers, also when the tab is not Lessons. */
  const mainNextLesson = $derived(data ? mainNext(lessons, data.completed) : null);
  const selected = $derived(tabLessons.find((l) => l.id === route.selected) ?? null);
  const isDone = (lesson: CourseLesson) => lessonState(data?.progress[lesson.id]) === 'done';
  const notDone = $derived(tabLessons.filter((l) => !isDone(l)).length);
  const lessonPage = $derived(phase === 'ready' && !wide && selected !== null);
  // The welcome page (6l7.76) replaces the tip of the first visit. Until the learner finishes or
  // skips it, the first lesson says "First lesson".
  const firstRun = $derived(
    !script &&
      tabLessons.length > 0 &&
      data?.onboardingDone === false &&
      !tabLessons.some((l) => data?.progress[l.id]),
  );
  const heading = $derived(
    progressTab
      ? 'Progress'
      : script
        ? 'Script'
        : phase === 'ready' && firstRun
          ? 'Welcome'
          : 'Lessons',
  );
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

  async function read() {
    // The reader and the scheduler load on demand, after the first paint.
    const { loadHome } = await import('./load');
    return loadHome();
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

  /** True when a sync of this account ran to its end on this device. */
  async function syncedNow(): Promise<boolean> {
    try {
      // It loads on demand: its sync key is in the sync code, which is not in the first chunk.
      const { hasSynced } = await import('../onboarding/decide');
      return await hasSynced(await getEventLog().database());
    } catch (error) {
      console.warn('tour: cannot read the sync state', error);
      return false;
    }
  }

  /**
   * The home data, and whether a sync ran to its end before the read. The order is important: a
   * first sync that ends during the read has events that the data does not have. A "try again" load
   * decides no tour, and a sign-up here needs no sync, so those do not read the sync state.
   */
  async function readAfterSync(again: boolean) {
    const synced = !again && !auth.signedUpHere && (await syncedNow());
    return { synced, found: await read() };
  }

  /** True when the tour is due, once for this user in this page load. */
  async function tourNow(found: HomeData, synced: boolean): Promise<boolean> {
    const { decideTour } = await import('../onboarding/decide');
    return decideTour({
      userId: auth.user?.userId,
      hasLessons: found.course.lessons.length > 0,
      signedUpHere: auth.signedUpHere,
      synced: async () => synced,
      onboardingDone: found.onboardingDone,
      hasProgress: Object.keys(found.progress).length > 0,
      busyPage: () => updateNeeded.active || appUpdate.visible || syncStore.failed,
      shown: tourDecided,
    });
  }

  async function load(again = false) {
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
            if (newer) show(newer);
          })
          .catch((error: unknown) => console.warn('home: cannot show the new pack', error));
      }
      if (!found) throw new Error('No content pack is installed');
      // Decided once, before the page shows, so that no tour opens over a page that is in use.
      if (!again && (await tourNow(found, synced))) {
        ontour(mainNext(found.course.lessons, found.completed)?.id ?? null);
        return;
      }
      show(found);
      phase = 'ready';
      // The card is on the page first. The list is a second task, because one long task blocks
      // the input of a slow phone for longer.
      await tick();
      if (focusOnShow || again) void focus('heading', 'lesson-heading');
      await afterPaint();
      listShown = true;
    } catch (error) {
      console.warn('home: cannot show the lessons', error);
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
      if (key) void focus(key, 'lesson-heading', 'heading');
    };
    media.addEventListener('change', relayout);
    return () => media.removeEventListener('change', relayout);
  });

  // The focus moves when the page changes (design, "Focus order"). It does not move on the first
  // load.
  let shown = untrack(() => route);
  $effect(() => {
    const now = route;
    untrack(() => {
      const before = shown;
      shown = now;
      if (now.tab !== before.tab) {
        toggled = {};
        void focus('heading');
      } else if (now.selected && now.selected !== before.selected) {
        resetNote = '';
        void focus('lesson-heading');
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
    // The unit stays open when the learner comes back to the list.
    const unit = units.find((u) => u.lessons.includes(lesson));
    if (unit) toggled[unit.id] = true;
    if (route.selected === lesson.id) void focus('lesson-heading');
    else onnavigate({ tab, selected: lesson.id });
  }

  async function saveReset(lesson: CourseLesson) {
    await resetLesson(getEventLog(), lesson.id);
  }

  /** The dialog is closed. Show the new state, say what happened and focus the lesson title. */
  async function afterReset(lesson: CourseLesson) {
    try {
      const found = await read();
      if (found) show(found);
    } catch (error) {
      console.warn('home: cannot show the reset', error);
    }
    resetNote = resetDoneText(lesson.title);
    void focus('lesson-heading');
  }

  function pickTab(to: Tab) {
    if (to !== tab || route.selected) onnavigate({ tab: to, selected: null });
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

<!-- After the heading, so that a screen reader that starts there reads it. -->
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
  {@render notice()}
  {#if script}
    <p>Letters and reading. You do not need the speaking lessons first.</p>
  {/if}
{/snippet}

{#snippet resultNote()}
  <p class="reset-note" class:empty={!resetNote} role="status">
    {#if resetNote}<Icon name="info" />{resetNote}{/if}
  </p>
{/snippet}

{#snippet card(lesson: CourseLesson, level: 1 | 2)}
  {#snippet redo()}
    <RedoOptions {lesson} {onopen} onreset={saveReset} ondone={(l) => void afterReset(l)} />
  {/snippet}
  {@const isNext = lesson.id === next?.id}
  {@const text = cardText(lesson, { tab, isNext, firstRun, progress: data!.progress[lesson.id] })}
  <LessonCard
    {lesson}
    redo={canRedo(data!.progress[lesson.id]) ? redo : undefined}
    {isNext}
    {level}
    {visible}
    {onopen}
    {...text}
    afterTitle={level === 1 ? switches : undefined}
  />
{/snippet}

<!-- The next lesson, or why there is none, with the due reviews. -->
{#snippet summary()}
  {#if next}
    {@render card(next, 2)}
  {:else}
    {@const none = noNextText(tab, tabLessons.length, notDone)}
    <h2 class="lesson-title" tabindex="-1" data-focus="lesson-heading">{none.heading}</h2>
    <p>{none.text}</p>
  {/if}
  {#if !script && due !== null && due > 0}
    {@const box = dueText(due, next !== null, notDone)}
    <p class="due">
      <Icon name="review" />
      <span>
        <strong>{box.lead}</strong>
        {box.note}
      </span>
    </p>
  {/if}
{/snippet}

{#snippet list()}
  {#if listShown}
    {#if tabLessons.some((l) => l.draft)}
      <p class="legend muted">
        <span class="tag">Draft</span> means: not yet checked by a native speaker.
      </p>
    {/if}
    <UnitList
      {units}
      {tab}
      progress={data!.progress}
      nextId={next?.id}
      showingId={wide ? (selected ?? next)?.id : undefined}
      countNotDone={!next}
      {isOpen}
      ontoggle={(unit) => (toggled[unit.id] = !isOpen(unit))}
      onpick={pick}
    />
  {/if}
{/snippet}

{#snippet letters()}
  {#if script && listShown}
    <LetterGrid letters={scriptLetters(data!.course)} inReview={data!.inReview} {visible} />
  {/if}
{/snippet}

<div class="path" class:wide bind:this={root}>
  <!-- It moves the focus itself: a change of the address hash would look like a step back. -->
  <a
    class="button skip"
    data-focus="skip-content"
    href="#content"
    onclick={plainClick(() => void focus('content'))}
  >
    Skip to content
  </a>
  <Masthead {onsettings} {onsearch} {onhelp} />
  {#if wide}<Tabs {tab} onpick={pickTab} />{/if}
  {#if updateNeeded.active}
    <UpdateNeededNotice />
  {:else}
    <UpdateNotice onlater={() => void focus('heading', 'lesson-heading')} />
  {/if}
  <main id="content" tabindex="-1" data-focus="content">
    {#if phase !== 'ready'}
      <div class="page" class:tall>
        <h1 tabindex="-1" data-focus="heading">{heading}</h1>
        {@render notice()}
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
    {:else if progressTab}
      <div class="page progress">
        <h1 tabindex="-1" data-focus="heading">{heading}</h1>
        {@render notice()}
        <ProgressPanel data={data!} {due} hasNext={mainNextLesson !== null} />
      </div>
    {:else if tabLessons.length === 0}
      <div class="page" class:tall>
        {@render pageHeading()}
        <h2>No {script ? 'script ' : ''}lessons yet</h2>
        <p>New lessons come with a content update.</p>
        <button type="button" class="button" data-focus="check" onclick={() => void load(true)}>
          Check again
        </button>
      </div>
    {:else if lessonPage}
      <div class="page">
        {@render resultNote()}
        <button type="button" class="button link" data-focus="back" onclick={onback}>
          Back to list
        </button>
        {@render card(selected!, 1)}
        {@render notice()}
      </div>
    {:else if wide}
      <div class="panes" class:tall={!listShown}>
        <div class="list-pane">
          {@render pageHeading()}
          {@render switches()}
          <a
            class="button skip"
            data-focus="skip"
            href="#lesson-pane"
            onclick={plainClick(() => void focus('lesson-heading'))}
          >
            Skip to {selected || next ? 'lesson' : 'message'}
          </a>
          {@render list()}
        </div>
        <div class="lesson-pane" id="lesson-pane">
          {@render resultNote()}
          {#if selected && selected.id !== next?.id}
            {@render card(selected, 2)}
          {:else}
            {@render summary()}
          {/if}
          {#if selected || next}
            <p>
              <button
                type="button"
                class="button link"
                data-focus="back"
                onclick={() => focusRow((selected ?? next)!.id)}
              >
                Back to the list
              </button>
            </p>
          {/if}
          {@render letters()}
        </div>
      </div>
    {:else}
      <div class="page" class:tall={!listShown}>
        {@render pageHeading()}
        {@render switches()}
        {@render summary()}
        {@render list()}
        {@render letters()}
      </div>
    {/if}
    <ReportEntry
      place={{ screen: progressTab ? 'other' : tab === 'script' ? 'script' : 'lessons' }}
    />
  </main>
  {#if !wide}<Tabs {tab} onpick={pickTab} />{/if}
</div>
