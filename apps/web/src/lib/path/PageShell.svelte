<!--
  The frame of each main page (docs/design-standard/layout-navigation.md): the skip links, the top
  bar, the update notices, `main` and the 4 places. The places are a bar at the bottom of a phone
  and a rail at the left on desktop. They are in the page one time, in the DOM order of the layout
  in use. The bars stay pinned only while they take half of the viewport height or less
  (../layout/pinned.ts). Pinned, the page scrolls in `main`. Not pinned, the document scrolls.
-->
<script lang="ts">
  import { onMount, tick, type Snippet } from 'svelte';
  import { pinnedParts } from '../layout/pinned';
  import Icon from '../player/Icon.svelte';
  import UpdateNeededNotice from '../pwa/UpdateNeededNotice.svelte';
  import UpdateNotice from '../pwa/UpdateNotice.svelte';
  import { updateNeeded } from '../pwa/update-needed.svelte';
  import { syncView } from '../sync/view';
  import Brand from './Brand.svelte';
  import './path.css';
  import { plainClick } from './plain-click';
  import { placeName, PLACES, type Place, type ShellNav } from './places';
  import { HELP_PATH } from './routes';

  let {
    place,
    nav,
    help = false,
    children,
  }: {
    /** The current place. Null on a page that is in no place: Help. */
    place: Place | null;
    nav: ShellNav;
    /** True on the Help page. */
    help?: boolean;
    children: Snippet;
  } = $props();

  const media = window.matchMedia('(min-width: 48rem)');
  let wide = $state(media.matches);
  /** False with large text: then the place bar is the last part of the page. */
  let pinned = $state(true);
  let top = $state<HTMLElement>();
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

  onMount(() => {
    // The places move in the page, so the focused one is a new element: focus it again.
    const relayout = async () => {
      const active = document.activeElement as HTMLElement | null;
      const key = active && bar?.contains(active) ? active.dataset.focus : undefined;
      wide = media.matches;
      if (!key) return;
      await tick();
      bar?.querySelector<HTMLElement>(`[data-focus="${key}"]`)?.focus();
    };
    media.addEventListener('change', relayout);
    return () => media.removeEventListener('change', relayout);
  });
</script>

<!-- On desktop, the logo tile and the app name are in the rail: so they are in a landmark. -->
{#snippet places()}
  <nav class={wide ? 'rail' : 'places'} id="places" aria-label="Main" bind:this={bar}>
    {#if wide}<Brand />{/if}
    {#each PLACES as { place: key, label, href } (key)}
      {@const state = key === 'you' ? sync : null}
      <a
        class="place"
        class:warn={state?.warn}
        data-focus="place-{key}"
        {href}
        aria-label={state ? placeName(label, state.short, state.newNotice) : undefined}
        aria-current={place === key ? 'page' : undefined}
        onclick={plainClick(() => nav.place(key))}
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
          <!-- The same words as in Settings. -->
          {#if state}<small>{state.short}</small>{/if}
        </span>
      </a>
    {/each}
  </nav>
{/snippet}

<div
  class="path shell"
  class:wide
  {@attach pinnedParts(() => (wide ? [top] : [top, bar]), {
    scrollBox: () => main,
    onChange: (now) => (pinned = now),
  })}
>
  <!-- Each skip link moves the focus itself: a change of the address hash would look like a step back. -->
  <a
    class="button skip"
    data-focus="skip-content"
    href="#content"
    onclick={plainClick(() => main?.focus())}
  >
    Skip to content
  </a>
  {#if !wide && !pinned}
    <a
      class="button skip"
      href="#places"
      onclick={plainClick(() => bar?.querySelector('a')?.focus())}
    >
      Skip to places
    </a>
  {/if}
  {#if wide}{@render places()}{/if}
  <div class="col">
    <div class="top" bind:this={top}>
      <header class="topbar">
        {#if !wide}<Brand quiet />{/if}
        <a
          class="help"
          data-focus="help"
          href={HELP_PATH}
          aria-current={help ? 'page' : undefined}
          onclick={plainClick(() => nav.help())}
        >
          <Icon name="help" />
          Help
        </a>
      </header>
      {#if updateNeeded.active}
        <UpdateNeededNotice />
      {:else}
        <UpdateNotice onlater={focusTitle} />
      {/if}
    </div>
    <main id="content" tabindex="-1" data-focus="content" bind:this={main} onfocusin={reveal}>
      {@render children()}
    </main>
  </div>
  {#if !wide}{@render places()}{/if}
</div>
