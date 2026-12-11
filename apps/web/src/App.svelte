<script lang="ts">
  import Home from './lib/path/Home.svelte';
  import { homePath, lessonPath, parseHomePath, type HomeRoute } from './lib/path/routes';

  const LESSON_PATH = /^\/lesson\/([a-z0-9-]{1,64})\/?$/;
  const lessonInPath = () => LESSON_PATH.exec(location.pathname)?.[1] ?? null;
  let lessonId = $state(lessonInPath());
  /** The home page now, or the one that a lesson goes back to. */
  let route = $state.raw(parseHomePath(location.pathname));
  /** The lesson goes away with the focused control, so the home screen must take the focus. */
  let returned = $state(false);

  /** Marks a history entry that has the list before it. */
  const FROM_LIST = 'otFromList';

  function navigate(to: HomeRoute) {
    const fromList = to.selected !== null && route.selected === null;
    history.pushState(fromList ? { [FROM_LIST]: true } : null, '', homePath(to));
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
    lessonId = id;
  }

  function showHome() {
    returned = true;
    lessonId = null;
  }

  function closeLesson() {
    history.replaceState(null, '', homePath(route));
    showHome();
  }

  /** Back and forward between the home screen and a lesson. The player handles its own steps. */
  function followAddress() {
    const id = lessonInPath();
    if (id) {
      lessonId = id;
      return;
    }
    route = parseHomePath(location.pathname);
    if (lessonId) showHome();
  }

  /** The error screen of the player file: it names the page and takes the focus. */
  function showLoadError(heading: HTMLElement) {
    document.title = 'We could not load this lesson - Other Tongue';
    heading.focus();
  }
</script>

<svelte:window onpopstate={followAddress} />

{#if lessonId}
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
  />
{/if}

<style>
  h1 {
    font-size: 2rem;
    line-height: 1.25;
    letter-spacing: -0.02em;
  }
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
