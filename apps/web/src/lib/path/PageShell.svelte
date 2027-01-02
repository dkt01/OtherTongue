<!--
  The frame of each main page (docs/design-standard/layout-navigation.md): the skip links, the top
  bar, `main` with the update notices, and the 4 places. The places are a bar at the bottom of a
  phone and a rail at the left on desktop. They are in the page one time, in the DOM order of the
  layout in use. The bars stay pinned only while they take half of the viewport height or less
  (../layout/pinned.ts). Pinned, the page scrolls in `main`. Not pinned, the document scrolls.
  After "Back", "Forward" and a reload, the page shows the part that it showed before
  (../layout/scroll-memory.ts).

  The top bar has a slot for the chips of the day counts (../practice/TopChips.svelte). Their code
  is a lazy chunk: the first page shell loads it, and each later one has it from its start. If the
  chunk does not load, the page shows with no chips (docs/specs/practice-days.md, section 8).
-->
<script lang="ts" module>
  let Chips = $state.raw<typeof import('../practice/TopChips.svelte').default>();
</script>

<script lang="ts">
  import { onMount, tick, untrack, type Snippet } from 'svelte';
  import { pinnedParts } from '../layout/pinned';
  import { keepScroll } from '../layout/scroll-memory';
  import { sendScrollKey } from '../layout/scroll-keys';
  import Icon from '../player/Icon.svelte';
  import UpdateNeededNotice from '../pwa/UpdateNeededNotice.svelte';
  import UpdateNotice from '../pwa/UpdateNotice.svelte';
  import { updateNeeded } from '../pwa/update-needed.svelte';
  import { syncView } from '../sync/view';
  import Brand from './Brand.svelte';
  import './path.css';
  import { plainClick } from './plain-click';
  import { placeName, PLACES, RAIL_MEDIA, type Place, type ShellNav } from './places';
  import { HELP_PATH } from './routes';

  let {
    place,
    nav,
    help = false,
    content = true,
    loads = false,
    children,
  }: {
    /** The current place. Null on a page that is in no place: Help. */
    place: Place | null;
    nav: ShellNav;
    /** True on the Help page. */
    help?: boolean;
    /** False while the page shows only its loading blocks. The chips come with the content. */
    content?: boolean;
    /** The load step of the page gives its events to the practice store (load.ts). */
    loads?: boolean;
    children: Snippet;
  } = $props();

  /**
   * True if this shell was there before the code of the chips. Its content can then be in view
   * when the code arrives, and that page view shows no chip (spec practice-days.md, section 8).
   */
  const waited = untrack(() => !Chips);

  const media = window.matchMedia(RAIL_MEDIA);
  /** True on desktop: the places are a rail. */
  let desktop = $state(media.matches);
  /** False with large text: then the place bar is the last part of the page. */
  let pinned = $state(true);
  let shell = $state<HTMLElement>();
  let topBar = $state<HTMLElement>();
  let bar = $state<HTMLElement>();
  let main = $state<HTMLElement>();

  const sync = $derived(syncView());

  /** The buttons of the update notice go away, so the title of the page takes the focus. */
  const focusTitle = () => (main?.querySelector<HTMLElement>('h1') ?? main)?.focus();

  /**
   * A control that gets the focus from the keyboard shows fully in `main`, so no bar hides it
   * (WCAG 2.4.11). WebKit does not always scroll `main` for a control that is in the viewport but
   * outside the part of `main` that shows. A pointer does not move the page under itself.
   */
  function reveal(event: FocusEvent) {
    const control = event.target as HTMLElement;
    if (!main || control === main || !control.matches(':focus-visible')) return;
    const box = main.getBoundingClientRect();
    const { top, bottom } = control.getBoundingClientRect();
    if (top < box.top || bottom > box.bottom) control.scrollIntoView({ block: 'nearest' });
  }

  /** Pinned, only `main` scrolls. A scroll key with the focus outside `main` also moves the page. */
  function scrollKey(event: KeyboardEvent) {
    if (pinned && shell && main) sendScrollKey(event, shell, main);
  }

  onMount(() => {
    if (!Chips)
      void import('../practice/TopChips.svelte').then(
        (chunk) => (Chips = chunk.default),
        // The page shows with no chips. The next page shell tries again.
        (error: unknown) => console.warn('shell: cannot load the chips of the top bar', error),
      );
    // The places move in the page, so the focused one is a new element: focus it again.
    const relayout = async () => {
      const active = document.activeElement as HTMLElement | null;
      const key = active && bar?.contains(active) ? active.dataset.focus : undefined;
      desktop = media.matches;
      if (!key) return;
      await tick();
      bar?.querySelector<HTMLElement>(`[data-focus="${key}"]`)?.focus();
    };
    media.addEventListener('change', relayout);
    return () => media.removeEventListener('change', relayout);
  });
</script>

<svelte:window onkeydown={scrollKey} />

<!-- On desktop, the logo tile and the app name are in the rail: so they are in a landmark. -->
{#snippet places()}
  <nav class={desktop ? 'rail' : 'places'} id="places" aria-label="Main" bind:this={bar}>
    {#if desktop}<Brand />{/if}
    {#each PLACES as { place: key, label, href } (key)}
      {@const state = key === 'you' ? sync : null}
      <a
        class="place"
        data-focus="place-{key}"
        {href}
        aria-label={state ? placeName(label, state.short, state.newNotice) : undefined}
        aria-current={place === key ? 'page' : undefined}
        onclick={plainClick(() => nav.openPlace(key))}
      >
        <span class="place-icon">
          {#if key === 'script'}
            <span lang="te" aria-hidden="true">అ</span>
          {:else if key === 'learn'}
            <!-- Not in Icon.svelte: only the places have it. -->
            <svg class="icon" viewBox="0 0 24 24" aria-hidden="true">
              <path
                d="M6 4a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM18 16a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM8 6h6a3 3 0 0 1 0 6h-4a3 3 0 0 0 0 6h6"
              />
            </svg>
          {:else}
            <Icon name={key === 'you' ? 'user' : 'search'} />
          {/if}
        </span>
        <span>
          {label}{#if state?.newNotice}<span class="newmark" aria-hidden="true"></span>{/if}
          <!-- The same words as in Settings. A state that needs the learner has the icon of the
               sync panel before its words. path.css gives the gap between the 2. -->
          {#if state}
            <small>
              {#if state.needsLearner}<Icon name={state.icon} />{/if}{state.short}
            </small>
          {/if}
        </span>
      </a>
    {/each}
  </nav>
{/snippet}

<div
  class="path shell"
  class:wide={desktop}
  bind:this={shell}
  {@attach pinnedParts(() => (desktop ? [topBar] : [topBar, bar]), {
    scrollBox: () => main,
    onChange: (now) => (pinned = now),
  })}
>
  <!-- Each skip link moves the focus itself. A change of the address hash would look like a step
       back. Not pinned, the place bar is the last part of the page: its skip link is the first
       link (layout-navigation.md, "Pinned parts", rule 6). -->
  {#if !desktop && !pinned}
    <a
      class="button skip"
      href="#places"
      onclick={plainClick(() => bar?.querySelector('a')?.focus())}
    >
      Skip to places
    </a>
  {/if}
  <a class="button skip" href="#content" onclick={plainClick(() => main?.focus())}>
    Skip to content
  </a>
  {#if desktop}{@render places()}{/if}
  <div class="col">
    <header class="topbar" bind:this={topBar}>
      {#if !desktop}<Brand quiet />{/if}
      {#if Chips}<Chips place={place ?? 'help'} {content} {loads} {waited} />{/if}
      <a
        class="help"
        href={HELP_PATH}
        aria-current={help ? 'page' : undefined}
        onclick={plainClick(() => nav.openHelp())}
      >
        <Icon name="help" />
        Help
      </a>
    </header>
    <main
      id="content"
      tabindex="-1"
      bind:this={main}
      onfocusin={reveal}
      {@attach (box) => keepScroll(box, () => content)}
    >
      <!-- A notice is the first item of `main`, not a part of the top bar: it scrolls with the
           page, so its height does not count for the pinned bars. -->
      {#if updateNeeded.active}
        <UpdateNeededNotice />
      {:else}
        <UpdateNotice onlater={focusTitle} />
      {/if}
      {@render children()}
    </main>
  </div>
  {#if !desktop}{@render places()}{/if}
</div>
