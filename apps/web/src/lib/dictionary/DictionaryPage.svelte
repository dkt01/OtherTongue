<!--
  /dictionary and /dictionary/<id> (design/OtherTongue-6l7.34, option A, with the look of
  design/OtherTongue-cdta.1, option B, screens 10a and 10b). On a wide screen the entry is beside
  the list. On a phone the list stays in the page, hidden, so it keeps its state.

  /dictionary/culture and /dictionary/culture/<festival id> are the view "Culture notes"
  (docs/specs/festivals.md section 8). It has one column, and its code is a lazy chunk of its own.
-->
<script lang="ts">
  import ReportEntry from '../report/ReportEntry.svelte';
  import { flushSync, onMount, tick } from 'svelte';
  import PageShell from '../path/PageShell.svelte';
  import { PANES_MEDIA, type ShellNav } from '../path/places';
  import { DICTIONARY_PATH } from '../path/routes';
  import DictionaryEntry from './DictionaryEntry.svelte';
  import DictionaryList from './DictionaryList.svelte';
  import { entryPath, FROM_ENTRY, FROM_RESULTS, LOADING, visitAt, type Visit } from './view';

  let {
    arrived,
    nav,
    onnavigate,
  }: {
    /** False on the first load, which moves no focus. */
    arrived: boolean;
    nav: ShellNav;
    /** To a page that is not a dictionary page. */
    onnavigate: (path: string) => void;
  } = $props();

  const media = window.matchMedia(PANES_MEDIA);
  let wide = $state(media.matches);
  let visit = $state.raw<Visit>(visitAt(location.pathname, initialHow()));
  let root: HTMLElement;

  function initialHow(): Visit['how'] {
    return arrived ? 'history' : 'load';
  }

  const entryId = $derived(visit.entryId);
  /** The view "Culture notes": its list or one note. */
  const culture = $derived(visit.culture !== undefined);
  /**
   * "Report a problem" is on the page. On the search page, it comes when the first load of the list
   * ends, with words or with a message, so it does not move. An entry page has it at once. Then it
   * stays: a new one would lose an open report form.
   */
  let reportShown = $state(false);
  $effect(() => {
    if (entryId || culture) reportShown = true;
  });
  /** The title of the page. On an entry page, it is the heading of the entry. */
  const title = () => root.querySelector<HTMLElement>('h1');
  /** Counts "Try again". The list and the entry beside it both try again. */
  let retries = $state(0);
  const retry = () => retries++;

  $effect(() => {
    if (!entryId && !culture) document.title = 'Dictionary - Other Tongue';
  });

  function show(how: Visit['how']) {
    const next = visitAt(location.pathname, how);
    keepPanes(!!next.entryId);
    visit = next;
  }

  /**
   * A new entry can be shorter than the last one. So that the browser does not move the list, the
   * 2 columns keep the height down to the end of the window (spec section 16.5, rule 7). Each call
   * also ends the offset of a high entry (`stayInView`).
   */
  function keepPanes(entry: boolean) {
    const panes = root.firstElementChild as HTMLElement;
    const { top } = panes.getBoundingClientRect();
    panes.style.minHeight = wide && entry && top < 0 ? `${innerHeight - top}px` : '';
    panes.querySelector<HTMLElement>('.entry-page')?.style.removeProperty('margin-top');
  }

  /**
   * To another dictionary page, as a new history entry. `state` marks the entry with the page
   * that opened it. With no mark, the page is a view of the Dictionary.
   */
  function open(path: string, state: object | null = null) {
    history.pushState(state, '', path);
    show(state ? 'open' : 'link');
  }

  /**
   * Handles a press on the place "Dictionary" on a dictionary page (spec section 11.3, rule 7,
   * decision H21). On the landing page, the field takes the focus in the tap. iOS opens the
   * keyboard only then. A landing page with no field gives the focus to its title. An entry page
   * and the view "Culture notes" open the landing page with the focus on its title, as App.svelte
   * does. So no keyboard covers the word list. A wide screen, with the list beside the entry, obeys
   * the same rule.
   */
  function openSearch() {
    if (entryId || culture) {
      open(DICTIONARY_PATH);
      flushSync();
      title()?.focus();
    } else {
      (document.getElementById('dictionary-search') ?? title())?.focus();
    }
  }

  const places: ShellNav = {
    openPlace: (to) => (to === 'dictionary' ? openSearch() : nav.openPlace(to)),
    openHelp: () => nav.openHelp(),
  };

  function openEntry(id: string) {
    open(entryPath(id), { [FROM_RESULTS]: true });
    // On a phone, the entry is a page of its own. It starts at its top, not where the list was.
    if (!wide) toTop();
  }

  /** For a change of the field or of the check box, not of the report form. */
  function changed({ target }: Event) {
    if (root.firstElementChild!.contains(target as Node)) keepPanes(false);
  }

  function toTop() {
    root.closest('main')!.scrollTop = 0;
    document.documentElement.scrollTop = 0;
  }

  /**
   * Beside the list, the entry stays in view while the list scrolls, but only while the window is
   * high enough for it (spec section 16.5, rule 7). It is not a second box that scrolls. A higher
   * entry starts at the top of the part in view, and then scrolls with the page.
   */
  function stayInView(column: HTMLElement) {
    // Svelte runs this again at each open of a word, also of the same word again.
    void visit;
    const main = column.closest('main')!;
    /** How far the part of the page in view starts below the top of the 2 columns. */
    const past = () =>
      Math.max(
        0,
        Math.max(0, main.getBoundingClientRect().top) -
          column.parentElement!.getBoundingClientRect().top,
      );
    let tall: boolean | undefined;
    const fit = () => {
      const was = tall;
      tall = column.offsetHeight > Math.min(main.clientHeight, innerHeight);
      column.classList.toggle('stays', !tall);
      // Only at the change: a later scroll down does not move the entry.
      if (tall !== was) column.style.marginTop = tall && wide ? `${past()}px` : '';
    };
    // A scroll up above the start of the entry takes the entry up too: no blank column.
    const follow = () => {
      if (parseFloat(column.style.marginTop) > past()) column.style.marginTop = `${past()}px`;
    };
    const sizes = new ResizeObserver(fit);
    sizes.observe(column);
    sizes.observe(main);
    // The heading of the entry takes the focus before the observer runs. The entry must be at its
    // place before the page shell looks for the focused control and scrolls to it.
    column.addEventListener('focusin', fit);
    addEventListener('scroll', follow, true);
    fit();
    return () => {
      sizes.disconnect();
      column.removeEventListener('focusin', fit);
      removeEventListener('scroll', follow, true);
    };
  }

  /** The path held the ID of an alias or of a form: the page now shows the lexeme. */
  function redirect(id: string) {
    visit = { ...visit, entryId: id };
  }

  /** "Back to results" on a phone. It goes back in the history if the results are there. */
  function back() {
    if (history.state?.[FROM_RESULTS] || history.state?.[FROM_ENTRY]) {
      history.back();
      return;
    }
    history.replaceState(null, '', DICTIONARY_PATH);
    show('history');
  }

  function followAddress() {
    if (location.pathname.startsWith(DICTIONARY_PATH)) show('history');
  }

  onMount(() => {
    // Spec section 16.5, rule 7.8. No layout makes a new element for a control that it shows.
    const relayout = async () => {
      const active = document.activeElement;
      wide = media.matches;
      keepPanes(false);
      // The list gets new heights in the next frames, so no offset would hold. At the top of the
      // page, the entry needs none, on each layout.
      if (entryId) toTop();
      if (!root.contains(active)) return;
      await tick();
      // A control with no box is hidden or gone on this layout: then the title takes the focus.
      // The focus does not stay on the body.
      if (!active?.getClientRects().length) title()?.focus();
      // With an entry, the page went to its top: the control that has the focus comes into view
      // again. Not at once: the page shell puts the places in the new layout after this function,
      // and then measures its pinned bars in a frame. With no entry, the page stays where it is.
      else if (entryId)
        requestAnimationFrame(() =>
          requestAnimationFrame(() => {
            // Not if the focus went to another control in that time.
            if (active === document.activeElement) active.scrollIntoView({ block: 'nearest' });
          }),
        );
    };
    media.addEventListener('change', relayout);
    return () => media.removeEventListener('change', relayout);
  });
</script>

<svelte:window onpopstate={followAddress} oninput={changed} />

<PageShell place="dictionary" nav={places}>
  <div class="contents" bind:this={root}>
    <!-- One element for the 2 views: a change of view is not a change of place, so it has no
         motion of a new page (path.css, motion 1). -->
    <div class={wide && !culture ? 'panes' : 'page'}>
      {#if culture}
        {#await import('../culture/Culture.svelte')}
          <h1>Dictionary</h1>
          <p role="status">{LOADING}</p>
        {:then { default: Culture }}
          <!-- A new note is a new page: no state of the last one stays. -->
          {#key visit.culture}
            <Culture {visit} {show} {onnavigate} />
          {/key}
        {:catch}
          <!-- The file is in the precache, so this is rare. The alert needs no focus. -->
          <h1>Dictionary</h1>
          <p role="alert">This page did not load. Connect to the internet, then try again.</p>
        {/await}
      {:else}
        <div hidden={!wide && !!entryId}>
          {#if entryId}
            <p class="pane-title">Dictionary</p>
          {:else}
            <h1 id="dictionary-title" tabindex="-1">Dictionary</h1>
          {/if}
          <DictionaryList
            {visit}
            {retries}
            onretry={retry}
            onopen={openEntry}
            onview={open}
            onsettled={() => (reportShown = true)}
          />
        </div>
        {#if entryId}
          <div class="entry-page" {@attach stayInView}>
            <!-- A new entry is a new page: no state of the last one stays. -->
            {#key entryId}
              <DictionaryEntry
                {visit}
                {retries}
                onretry={retry}
                beside={wide}
                onback={back}
                onopen={open}
                onredirect={redirect}
              />
            {/key}
          </div>
        {:else if wide}
          <div class="entry-page" {@attach stayInView}>
            <p class="muted">Choose a word to see more about it.</p>
          </div>
        {/if}
      {/if}
    </div>
    {#if reportShown || entryId}
      <ReportEntry place={{ screen: 'dictionary' }} />
    {/if}
  </div>
</PageShell>
