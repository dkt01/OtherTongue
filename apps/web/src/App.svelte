<script lang="ts">
  import { untrack } from 'svelte';
  import { getAuth } from './lib/auth/auth.svelte';
  import SignIn from './lib/auth/SignIn.svelte';
  import SignUp from './lib/auth/SignUp.svelte';
  import Home from './lib/path/Home.svelte';
  import {
    homePath,
    lessonPath,
    parseHomePath,
    SETTINGS_PATH,
    SIGN_IN_PATH,
    SIGN_UP_PATH,
    type HomeRoute,
    type Tab,
  } from './lib/path/routes';
  import SettingsScreen from './lib/settings/SettingsScreen.svelte';

  const LESSON_PATH = /^\/lesson\/([a-z0-9-]{1,64})\/?$/;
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

  /** The form that shows in place of the page, or `null`. With no user, every path shows one. */
  const authForm = $derived.by(() => {
    if (auth.status === 'signedOut') return path === SIGN_UP_PATH ? 'signUp' : 'signIn';
    return auth.expired && path === SIGN_IN_PATH ? 'signIn' : null;
  });

  // A signed-in person with a session has nothing to do on the sign-in and sign-up paths. After a
  // sign-out on Settings, the next person starts at home.
  $effect(() => {
    const signedIn = auth.status === 'signedIn' && !authForm;
    const leave =
      (signedIn && (path === SIGN_IN_PATH || path === SIGN_UP_PATH)) ||
      (auth.status === 'signedOut' && path === SETTINGS_PATH);
    if (leave) untrack(() => goHome());
  });

  /** Marks a history entry that has the list before it. */
  const FROM_LIST = 'otFromList';

  /** To a page that is not a home page or a lesson. */
  function go(to: string, username = '') {
    returned = true;
    prefill = username;
    history.pushState(null, '', to);
    path = to;
    lessonId = null;
  }

  /** Replaces the history entry: "Back" must not come to a page that sends the learner here. */
  function goHome() {
    returned = true;
    route = { tab: 'lessons', selected: null };
    history.replaceState(null, '', homePath(route));
    path = location.pathname;
  }

  function openTab(tab: Tab) {
    navigate({ tab, selected: null });
    returned = true;
  }

  /**
   * After a sign-in or a sign-up. A path to a page stays, for example a lesson. The effect above
   * leaves the sign-in and sign-up paths.
   */
  function signedIn() {
    returned = true;
    prefill = '';
    lessonId = lessonInPath();
    route = parseHomePath(location.pathname);
  }

  function navigate(to: HomeRoute) {
    const fromList = to.selected !== null && route.selected === null;
    history.pushState(fromList ? { [FROM_LIST]: true } : null, '', homePath(to));
    path = location.pathname;
    route = to;
  }

  /** "Back to list" on a phone. It goes back in the history if the list is there. */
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

  function showHome() {
    returned = true;
    lessonId = null;
  }

  function closeLesson() {
    history.replaceState(null, '', homePath(route));
    path = location.pathname;
    showHome();
  }

  /** Back and forward between the home screen and a lesson. The player handles its own steps. */
  function followAddress() {
    const before = path;
    path = location.pathname;
    if (path === SETTINGS_PATH || path === SIGN_IN_PATH || path === SIGN_UP_PATH) {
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

  /** The error screen of the player file: it names the page and takes the focus. */
  function showLoadError(heading: HTMLElement) {
    document.title = 'We could not load this lesson - Other Tongue';
    heading.focus();
  }
</script>

<svelte:window onpopstate={followAddress} />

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
{:else if authForm === 'signUp'}
  <SignUp focusOnShow={returned} onnavigate={go} ondone={signedIn} />
{:else if authForm === 'signIn'}
  <SignIn {prefill} focusOnShow={returned} onnavigate={go} ondone={signedIn} />
{:else if path === SETTINGS_PATH}
  <SettingsScreen
    focusOnShow={returned}
    onnavigate={go}
    ontab={openTab}
    onsignout={() => (returned = true)}
  />
{:else if lessonId}
  <!-- The player, the engine and the Telugu answer rules load only for a lesson. -->
  {#key lessonId}
    {#await import('./lib/player/LessonPlayer.svelte')}
      <main class="fallback"><p role="status">Loading lesson…</p></main>
    {:then { default: LessonPlayer }}
      <LessonPlayer {lessonId} onexit={closeLesson} />
    {:catch}
      <main class="fallback">
        <h1 tabindex="-1" use:showLoadError>We could not load this lesson.</h1>
        <p role="alert">Connect to the internet, then try again.</p>
        <div class="actions">
          <button type="button" onclick={() => location.reload()}>Try again</button>
          <button type="button" onclick={closeLesson}>Back to the path</button>
        </div>
      </main>
    {/await}
  {/key}
{:else}
  <Home
    {route}
    focusOnShow={returned}
    onnavigate={navigate}
    onback={backToList}
    onopen={openLesson}
    onsettings={() => go(SETTINGS_PATH)}
  />
{/if}

<style>
  .fallback {
    max-width: 40rem;
    margin: 0 auto;
    padding: 1.5rem;
  }
  p {
    color: var(--muted);
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
  }
  /* Not the button style of lesson.css: that file loads with the player, which failed here. */
  button {
    font: inherit;
    color: var(--fg);
    background: var(--bg);
    min-height: 44px;
    padding: 0.375rem 0.875rem;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    cursor: pointer;
  }
</style>
