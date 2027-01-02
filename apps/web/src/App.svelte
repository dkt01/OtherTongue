<script lang="ts">
  import { flushSync, untrack } from 'svelte';
  import type { Failure } from './lib/auth/api';
  import { getAuth } from './lib/auth/auth.svelte';
  import { askBeforeLeave } from './lib/auth/codes';
  import { takeLinkToken } from './lib/auth/link-token';
  import RecoveryCodes from './lib/auth/RecoveryCodes.svelte';
  import { accountScreen, isAccountPath, needsSession } from './lib/auth/screens';
  import SignIn from './lib/auth/SignIn.svelte';
  import SignUp from './lib/auth/SignUp.svelte';
  import { clearSignUpDraft } from './lib/auth/sign-up-draft.svelte';
  import { createVerification } from './lib/auth/verification.svelte';
  import { getEventLog } from './lib/events/log';
  import KeyboardDock from './lib/keyboard/KeyboardDock.svelte';
  import Home from './lib/path/Home.svelte';
  import PageShell from './lib/path/PageShell.svelte';
  import ListWaiting from './lib/dictionary/ListWaiting.svelte';
  import { PANES_MEDIA, placeAt, placePath, type Place, type ShellNav } from './lib/path/places';
  import {
    CULTURE_PATH,
    DICTIONARY_PATH,
    EMAIL_PATH,
    FROM_SIGN_UP,
    HELP_PATH,
    homePath,
    isDictionaryPath,
    isPrivacyPath,
    isReviewPath,
    isYouPath,
    LESSON_PATH,
    lessonPath,
    NEW_CODES_PATH,
    parseHomePath,
    RESET_PATH,
    SETTINGS_PATH,
    SIGN_IN_PATH,
    SIGN_UP_PATH,
    VERIFY_EMAIL_PATH,
    WELCOME_PATH,
    type HomeRoute,
  } from './lib/path/routes';
  import { setSignInOpener } from './lib/report/sign-in';
  import ReviewLoadError from './lib/review/ReviewLoadError.svelte';
  import SyncAnnouncer from './lib/sync/SyncAnnouncer.svelte';

  const lessonInPath = () => LESSON_PATH.exec(location.pathname)?.[1] ?? null;
  const auth = getAuth();
  let path = $state(location.pathname);
  let lessonId = $state(lessonInPath());
  /** The home page now, or the one that a lesson goes back to. */
  let route = $state.raw(parseHomePath(location.pathname));
  /** The page before goes away with the focused control, so the new one must take the focus. */
  let returned = $state(false);
  /** The username that the sign-in form starts with, from the sign-up form. */
  let prefill = $state('');
  /** Why the learner must sign in after a sign-up. The sign-in page says it. */
  let problem = $state.raw<Failure | undefined>(undefined);
  // The token of a mailed link leaves the address before the app shows a page or sends it.
  const takeTokenAt = (at: string) => (location.pathname === at ? takeLinkToken() : null);
  let resetToken = $state(takeTokenAt(RESET_PATH));
  const takeLinkToVerify = () => {
    const token = takeTokenAt(VERIFY_EMAIL_PATH);
    return token ? createVerification(token, () => void auth.emailVerified()) : null;
  };
  let verification = $state.raw(takeLinkToVerify());
  /** The first-run tour is on screen. It holds the lesson that "Start lesson 1" opens. */
  let tour = $state.raw<{ firstLesson: string | null } | null>(null);
  /** The event that ends the tour is being saved. A second press does nothing. */
  let endingTour = false;
  /** The learner comes back to Help from the welcome page: the button that opened it has the focus. */
  let helpRefocus = $state(false);
  setSignInOpener(() => go(SIGN_IN_PATH));
  /** A page of the signed-in person. */
  const isUserPage = (at: string) => at === SETTINGS_PATH || needsSession(at);

  /** The form that shows in place of the page, or `null`. */
  const authForm = $derived(accountScreen(path, auth.status, auth.expired));
  const signInProblem = $derived<Failure | undefined>(
    needsSession(path) && auth.expired ? { code: 'unauthenticated' } : problem,
  );

  // A signed-in person with a session has nothing to do on the account form paths, except the
  // mailed links. After a sign-out on a page of that person, the next one starts at home.
  $effect(() => {
    const signedIn = auth.status === 'signedIn' && !authForm;
    const leave =
      (signedIn && isAccountPath(path)) || (auth.status === 'signedOut' && isUserPage(path));
    if (leave) untrack(() => goHome());
  });

  // Nothing of the first-run tour or of Help goes to the next person on this device.
  $effect(() => {
    if (auth.status === 'signedOut') {
      tour = null;
      helpRefocus = false;
    }
  });
  // Help used the focus hint when it opened. A later visit to Help starts with the heading.
  $effect(() => {
    if (path !== HELP_PATH && path !== WELCOME_PATH) helpRefocus = false;
  });

  // The dictionary screens are a lazy chunk. It loads at idle time, so that the place "Dictionary"
  // can render the landing page in its tap.
  let dictionary = $state.raw<typeof import('./lib/dictionary/screen')>();
  let dictionaryFailed = $state(false);
  const loadDictionaryScreen = () =>
    void import('./lib/dictionary/screen').then(
      (module) => {
        // The loading page is in view: the screens take its place with no second motion.
        const waited = !dictionary && isDictionaryPath(path);
        if (waited) document.documentElement.dataset.waited = '';
        // The screens have a title of their own. It takes the focus of the title that goes away, in
        // the same step: the focus does not wait on `body` for the words (spec dictionary.md 11.3,
        // rule 7, "No field"). It does not take the focus from another control.
        const held = waited && document.activeElement?.id === 'dictionary-title';
        dictionary = module;
        if (held) {
          flushSync();
          focusTitle();
        }
      },
      () => (dictionaryFailed = true),
    );
  $effect(() => {
    if (!isDictionaryPath(path)) delete document.documentElement.dataset.waited;
  });
  $effect(() => {
    // The words and the index go away at sign-out.
    if (auth.status === 'signedOut') untrack(() => dictionary?.clear());
    // Safari has no `requestIdleCallback`.
    else if (isDictionaryPath(path)) untrack(loadDictionaryScreen);
    else if (auth.status === 'signedIn') {
      // A busy page can have no idle time, so the chunk also loads after 5 seconds.
      if ('requestIdleCallback' in window)
        requestIdleCallback(loadDictionaryScreen, { timeout: 5000 });
      else setTimeout(loadDictionaryScreen);
    }
  });

  // The festival of the day (docs/specs/festivals.md section 6). Each change of route is a new page
  // view. The code is a small lazy chunk: it removes `data-festival` before a task page paints.
  // A visitor with no data on this device gets it only on the privacy note. After its load, each
  // page has it: a form after the privacy note must not keep the badge.
  let pageView: ((open: typeof go) => void) | undefined;
  $effect.pre(() => {
    // `path` is read first, so that each change of route runs this again.
    const wanted = isPrivacyPath(path) || auth.ownerId;
    if (pageView) pageView(go);
    else if (wanted)
      void import('./lib/festival/page.svelte').then(
        (festival) => {
          pageView = festival.pageView;
          pageView(go);
        },
        () => {},
      );
  });

  // What the person typed stays only on sign-up and on the privacy note, until a sign-in.
  $effect(() => {
    const onDraftPage = path === SIGN_UP_PATH || isPrivacyPath(path);
    if (auth.status === 'signedIn' || !onDraftPage) clearSignUpDraft();
  });

  /** Marks a history entry that has the path of Learn or Script before it. */
  const FROM_LIST = 'otFromList';
  /** Marks the welcome page that Help opened. */
  const FROM_HELP = 'otFromHelp';

  /** To a page that is not a home page or a lesson. */
  function go(to: string, username = '', why?: Failure) {
    returned = true;
    prefill = username;
    problem = why;
    // "Back to the app" goes to the place Learn.
    if (to === '/') route = parseHomePath(to);
    const fromSignUp = path === SIGN_UP_PATH && isPrivacyPath(to);
    history.pushState(fromSignUp ? { [FROM_SIGN_UP]: true } : null, '', to);
    path = to;
    lessonId = null;
  }

  /** Replaces the history entry: "Back" must not come to a page that sends the learner here. */
  function replace(to: string) {
    returned = true;
    history.replaceState(null, '', to);
    path = location.pathname;
    lessonId = null;
  }

  /**
   * Opens the landing page of the Dictionary. The place "Dictionary" calls this from another page,
   * and while the file of the screens loads. The focus goes to the title, not to the search field.
   * So no keyboard covers the word list (spec dictionary.md 11.3, rule 7, decision H21). The screens
   * handle a press on a dictionary page (DictionaryPage.svelte).
   */
  function openDictionary() {
    if (location.pathname !== DICTIONARY_PATH) history.pushState(null, '', DICTIONARY_PATH);
    returned = true;
    path = DICTIONARY_PATH;
    lessonId = null;
    flushSync();
    focusTitle();
  }

  function goHome() {
    route = { tab: 'lessons', selected: null };
    replace(homePath(route));
  }

  const focusTitle = () => document.querySelector<HTMLElement>('main h1')?.focus();

  /**
   * A place of the bar or the rail. On the first page of the place, only the focus moves, to its
   * title: also at another address of that page, for example `/progress`.
   */
  function openPlace(place: Place) {
    if (place === 'dictionary') return openDictionary();
    if (placeAt(location.pathname) === place) return focusTitle();
    if (place === 'you') return go(placePath(place));
    navigate({ tab: place === 'script' ? 'script' : 'lessons', selected: null });
    lessonId = null;
    returned = true;
  }

  /**
   * After a sign-in or a sign-up. A path to a page stays, for example a lesson. The effect above
   * leaves the sign-in and sign-up paths.
   */
  function signedIn() {
    returned = true;
    prefill = '';
    problem = undefined;
    lessonId = lessonInPath();
    route = parseHomePath(location.pathname);
  }

  function navigate(to: HomeRoute) {
    const fromList = to.selected !== null && route.selected === null;
    history.pushState(fromList ? { [FROM_LIST]: true } : null, '', homePath(to));
    path = location.pathname;
    route = to;
  }

  /** "Back to the path" on a phone. It goes back in the history if the path is there. */
  function backToList() {
    if (history.state?.[FROM_LIST]) {
      history.back();
      return;
    }
    const to = { tab: route.tab, selected: null };
    history.replaceState(null, '', homePath(to));
    route = to;
  }

  function openLesson(id: string) {
    history.pushState(null, '', lessonPath(id));
    path = location.pathname;
    lessonId = id;
  }

  /** Finishing or skipping the tour writes `onboarding.done`. Reopening it from Help writes nothing. */
  async function endTour(): Promise<void> {
    // A second press while the event is saved does nothing.
    if (!tour || endingTour) return;
    endingTour = true;
    try {
      await getEventLog().appendEvent({ type: 'onboarding.done', payload: {} });
    } catch (error) {
      console.warn('tour: cannot save that the tour is done', error);
    }
    endingTour = false;
    tour = null;
    returned = true;
  }

  async function startFirstLesson(id: string) {
    if (!tour || endingTour) return;
    await endTour();
    openLesson(id);
  }

  function openHelp() {
    if (path === HELP_PATH) return focusTitle();
    helpRefocus = false;
    go(HELP_PATH);
  }

  const shellNav: ShellNav = { openPlace, openHelp };

  /** The welcome page opened from Help: "Close" goes back in the history. */
  function openWelcome() {
    returned = true;
    history.pushState({ [FROM_HELP]: true }, '', WELCOME_PATH);
    path = WELCOME_PATH;
    lessonId = null;
  }

  /** Back to Help with no new history entry: Help opened the welcome page just before. */
  function closeWelcome() {
    helpRefocus = true;
    if (history.state?.[FROM_HELP]) history.back();
    else replace(HELP_PATH);
  }

  function showHome() {
    returned = true;
    lessonId = null;
  }

  function closeLesson() {
    history.replaceState(null, '', homePath(route));
    path = location.pathname;
    showHome();
  }

  /**
   * After the codes. A new set goes back to Settings. After a sign-up with no session, the learner
   * signs in first.
   */
  function leaveCodes() {
    const account = auth.newAccount;
    auth.dismissCodes();
    if (account?.renewed) {
      returned = true;
      // Codes that arrive after the learner went elsewhere do not move them.
      if (path === NEW_CODES_PATH || path === SETTINGS_PATH) replace(SETTINGS_PATH);
    } else if (auth.status === 'signedIn') signedIn();
    else go(SIGN_IN_PATH, account?.username, account?.problem);
  }

  /** After a new password from the mailed link: the link is spent. */
  function passwordSet() {
    resetToken = null;
    goHome();
  }

  /** Back and forward between the home screen and a lesson. The player handles its own steps. */
  function followAddress() {
    const before = path;
    problem = undefined;
    // A second mailed link in the same tab changes only the fragment.
    resetToken = takeTokenAt(RESET_PATH) ?? resetToken;
    verification = takeLinkToVerify() ?? verification;
    path = location.pathname;
    if (
      isUserPage(path) ||
      isYouPath(path) ||
      isAccountPath(path) ||
      isReviewPath(path) ||
      isPrivacyPath(path) ||
      isDictionaryPath(path) ||
      path === HELP_PATH ||
      path === WELCOME_PATH
    ) {
      returned = true;
      lessonId = null;
      return;
    }
    const id = lessonInPath();
    if (id) {
      lessonId = id;
      return;
    }
    route = parseHomePath(location.pathname);
    if (lessonId || before !== path) showHome();
  }

  /** The error screen of a file that did not load: it names the page and takes the focus. */
  function showLoadError(heading: HTMLElement) {
    document.title = `${heading.textContent!.slice(0, -1)} - Other Tongue`;
    heading.focus();
  }

  function nameDictionary(heading: HTMLElement) {
    document.title = `${heading.textContent} - Other Tongue`;
  }
</script>

<svelte:window
  onpopstate={followAddress}
  onbeforeunload={(event) => auth.renewingCodes && askBeforeLeave(event)}
/>

<!-- `link`: a mailed link opened the page. Its token is in memory only, so no reload is offered. -->
{#snippet loadError(what: string, onback: () => void, link = false)}
  <main class="fallback">
    <h1 tabindex="-1" use:showLoadError>We could not load this {what}.</h1>
    <p role="alert">
      Connect to the internet, then {link ? 'open the link in the email again' : 'try again'}.
    </p>
    <div class="actions">
      {#if !link}
        <button type="button" onclick={() => location.reload()}>Try again</button>
      {/if}
      <button type="button" onclick={onback}>Back to the path</button>
    </div>
  </main>
{/snippet}

<!-- The blocks of a page that loads (docs/design-standard/components/feedback.md). -->
{#snippet blocks()}
  <div aria-hidden="true">
    <div class="skeleton"></div>
    <div class="skeleton"></div>
    <div class="skeleton"></div>
  </div>
{/snippet}

<!--
  The file of "You", Settings or Help loads: the place navigation stays. "Loading…" is the `h1`
  of this state, in a status region. No page has this title, so a test that waits for the title
  of the page that comes does not find this one.
-->
{#snippet loading(place: Place | null)}
  <PageShell {place} nav={shellNav} help={path === HELP_PATH} content={false}>
    <div class="page" role="status">
      <h1>Loading…</h1>
      {@render blocks()}
    </div>
  </PageShell>
{/snippet}

<!-- The file of a main page did not load: the place navigation stays, and it is the way out. -->
{#snippet pageLoadError(place: Place | null)}
  <PageShell {place} nav={shellNav} help={path === HELP_PATH}>
    <div class="page">
      <h1 tabindex="-1" use:showLoadError>We could not load this page.</h1>
      <p role="alert">Connect to the internet, then try again.</p>
      <div class="actions">
        <button type="button" class="button primary" onclick={() => location.reload()}>
          Try again
        </button>
      </div>
    </div>
  </PageShell>
{/snippet}

{#if auth.status === 'loading'}
  <main class="fallback"><p role="status">Loading…</p></main>
{:else if auth.status === 'error'}
  <main class="fallback">
    <h1>We could not open the app.</h1>
    <p role="alert">The browser did not give the app its saved data. Try again.</p>
    <div class="actions">
      <button type="button" onclick={() => location.reload()}>Try again</button>
    </div>
  </main>
{:else if auth.newAccount}
  <RecoveryCodes
    codes={auth.newAccount.codes}
    renewed={auth.newAccount.renewed}
    ondone={leaveCodes}
  />
{:else if authForm === 'signUp'}
  <SignUp focusOnShow={returned} onnavigate={go} ondone={signedIn} />
{:else if authForm === 'signIn'}
  <!-- A session that ends in /review takes the focused control away, also on the first page. -->
  <SignIn
    {prefill}
    problem={signInProblem}
    focusOnShow={returned || (auth.expired && isReviewPath(path))}
    onnavigate={go}
    ondone={signedIn}
  />
{:else if authForm === 'recover'}
  <!-- These three forms work online only. They load on demand, so that the first screen stays small. -->
  {#await import('./lib/auth/Recover.svelte')}
    <main class="fallback"><p role="status">Loading…</p></main>
  {:then { default: Recover }}
    <Recover focusOnShow={returned} onnavigate={go} ondone={signedIn} />
  {:catch}
    {@render loadError('page', goHome)}
  {/await}
{:else if authForm === 'forgot'}
  {#await import('./lib/auth/ForgotPassword.svelte')}
    <main class="fallback"><p role="status">Loading…</p></main>
  {:then { default: ForgotPassword }}
    <ForgotPassword focusOnShow={returned} onnavigate={go} />
  {:catch}
    {@render loadError('page', goHome)}
  {/await}
{:else if authForm === 'reset'}
  {#await import('./lib/auth/ResetPassword.svelte')}
    <main class="fallback"><p role="status">Loading…</p></main>
  {:then { default: ResetPassword }}
    {#key resetToken}
      <ResetPassword
        token={resetToken}
        focusOnShow={returned}
        onnavigate={go}
        ondone={passwordSet}
      />
    {/key}
  {:catch}
    {@render loadError('page', goHome)}
  {/await}
{:else if authForm === 'verify'}
  <!-- Only a mailed link opens this page, and its check needs the server. -->
  <!-- A second link loads the page again: after a failed load, that is its only retry. -->
  {#key verification}
    {#await import('./lib/auth/VerifyEmail.svelte')}
      <main class="fallback"><p role="status">Loading…</p></main>
    {:then { default: VerifyEmail }}
      <VerifyEmail {verification} focusOnShow={returned} onnavigate={go} />
    {:catch}
      {@render loadError('page', goHome, true)}
    {/await}
  {/key}
{:else if isPrivacyPath(path)}
  <!-- The note is a lazy chunk. The service worker precaches it, so it opens offline. -->
  {#await import('./lib/privacy/PrivacyScreen.svelte')}
    <main class="fallback"><p role="status">Loading…</p></main>
  {:then { default: PrivacyScreen }}
    <PrivacyScreen focusOnShow={returned} onnavigate={go} />
  {:catch}
    {@render loadError('page', goHome)}
  {/await}
{:else if path === EMAIL_PATH || path === NEW_CODES_PATH}
  <!-- These forms work online only. They load on demand, so that the first screen stays small. -->
  {#await path === EMAIL_PATH ? import('./lib/auth/EmailScreen.svelte') : import('./lib/auth/NewCodesScreen.svelte')}
    <main class="fallback"><p role="status">Loading…</p></main>
  {:then { default: AccountPage }}
    <AccountPage focusOnShow={returned} onnavigate={go} />
  {:catch}
    {@render loadError('page', goHome)}
  {/await}
{:else if path === SETTINGS_PATH}
  <!-- Settings and "You" load on demand, so that the first screen stays small. -->
  {#await import('./lib/settings/SettingsScreen.svelte')}
    {@render loading('you')}
  {:then { default: SettingsScreen }}
    <SettingsScreen
      focusOnShow={returned}
      onnavigate={go}
      nav={shellNav}
      onsignout={() => (returned = true)}
    />
  {:catch}
    {@render pageLoadError('you')}
  {/await}
{:else if isYouPath(path)}
  {#await import('./lib/path/YouPage.svelte')}
    {@render loading('you')}
  {:then { default: YouPage }}
    <YouPage focusOnShow={returned} nav={shellNav} onnavigate={go} />
  {:catch}
    {@render pageLoadError('you')}
  {/await}
{:else if path === HELP_PATH}
  {#await import('./lib/onboarding/Help.svelte')}
    {@render loading(null)}
  {:then { default: Help }}
    <Help focusOnShow={returned} refocus={helpRefocus} onwelcome={openWelcome} nav={shellNav} />
  {:catch}
    {@render pageLoadError(null)}
  {/await}
{:else if path === WELCOME_PATH}
  {#await import('./lib/onboarding/Welcome.svelte')}
    <main class="fallback"><p role="status">Loading…</p></main>
  {:then { default: Welcome }}
    <Welcome mode={{ kind: 'again', onclose: closeWelcome }} focusOnShow={returned} />
  {:catch}
    {@render loadError('page', goHome)}
  {/await}
{:else if isDictionaryPath(path)}
  {#if dictionary}
    <dictionary.Page arrived={returned} nav={shellNav} onnavigate={go} />
  {:else}
    <PageShell place="dictionary" nav={shellNav} content={dictionaryFailed}>
      <!-- The same columns as the screens, so no part moves when they come. -->
      {@const culture = path.startsWith(CULTURE_PATH)}
      {@const wide = !dictionaryFailed && !culture && matchMedia(PANES_MEDIA).matches}
      <div class="contents">
        <div class={wide ? 'panes' : 'page'}>
          <div>
            <h1 id="dictionary-title" tabindex="-1" use:nameDictionary>Dictionary</h1>
            {#if dictionaryFailed}
              <p role="alert">Search did not start. Connect to the internet, then try again.</p>
              <div class="actions">
                <button type="button" class="button primary" onclick={() => location.reload()}>
                  Try again
                </button>
              </div>
            {:else}
              <ListWaiting search={!culture} />
            {/if}
          </div>
          {#if wide}
            <div class="entry-page">
              <!-- A path with a word opens that word, so no word is to choose. -->
              {#if path === DICTIONARY_PATH}
                <p class="muted">Choose a word to see more about it.</p>
              {/if}
            </div>
          {/if}
        </div>
      </div>
    </PageShell>
  {/if}
{:else if isReviewPath(path)}
  <!-- The review portal is online only. A learner never downloads it. -->
  {#await import('./lib/review/ReviewPage.svelte')}
    <main class="fallback"><p role="status">Loading…</p></main>
  {:then { default: ReviewPage }}
    <ReviewPage focusOnShow={returned} onnavigate={go} />
  {:catch}
    <ReviewLoadError onnavigate={go} />
  {/await}
{:else if lessonId}
  <!-- The player, the engine and the Telugu answer rules load only for a lesson. -->
  {#key lessonId}
    {#await import('./lib/player/LessonPlayer.svelte')}
      <main class="fallback"><p role="status">Loading lesson…</p></main>
    {:then { default: LessonPlayer }}
      <LessonPlayer {lessonId} onexit={closeLesson} />
    {:catch}
      {@render loadError('lesson', closeLesson)}
    {/await}
  {/key}
{:else if tour}
  {#await import('./lib/onboarding/Welcome.svelte')}
    <main class="fallback"><p role="status">Loading…</p></main>
  {:then { default: Welcome }}
    <Welcome
      mode={{
        kind: 'first-run',
        firstLesson: tour.firstLesson,
        onstart: (id) => void startFirstLesson(id),
        onskip: () => void endTour(),
      }}
      focusOnShow={returned}
    />
  {:catch}
    {@render loadError('page', goHome)}
  {/await}
{:else}
  <Home
    {route}
    focusOnShow={returned}
    onnavigate={navigate}
    onback={backToList}
    onopen={openLesson}
    nav={shellNav}
    onemail={() => go(EMAIL_PATH)}
    ontour={(firstLesson) => (tour = { firstLesson })}
  />
{/if}

<KeyboardDock />

<!-- Last, so that the status region of a page stays the first one. -->
<SyncAnnouncer />

<style>
  /* A page with no page shell: the app starts, or a file did not load. */
  .fallback {
    max-width: var(--c-layout-width-page);
    margin: 0 auto;
    padding: var(--c-space-6) min(var(--c-space-4), 16px);
  }
  /* The title of the error block (docs/design-standard/components/feedback.md). */
  .fallback h1 {
    font-size: var(--c-type-size-title);
    font-weight: var(--c-type-weight-title);
    line-height: var(--c-type-leading-title);
    letter-spacing: -0.01em;
  }
  p {
    color: var(--s-color-text-muted);
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: var(--c-space-2);
  }
  /*
   * The second button of docs/design-standard/components/actions.md. Not the button style of
   * path.css or lesson.css: that file is not on a page with no page shell, or it did not load.
   */
  .fallback button {
    font: inherit;
    font-weight: var(--c-type-weight-control);
    color: var(--s-color-text);
    background: var(--s-color-card);
    min-height: var(--c-size-control);
    padding: var(--c-space-2) min(var(--c-space-4), 16px);
    border: var(--c-shape-line) solid var(--s-color-line);
    border-radius: var(--c-shape-radius-control);
    cursor: pointer;
  }
  /* The first action is the main button. */
  .fallback button:first-child {
    color: var(--s-color-on-accent);
    background: var(--s-color-accent);
    border-color: var(--s-color-accent);
  }
</style>
