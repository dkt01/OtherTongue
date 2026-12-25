<!--
  /dictionary and /dictionary/<id> (design/OtherTongue-6l7.34, option A, with the look of
  design/OtherTongue-cdta.1, option B, screens 10a and 10b). On a wide screen the entry is beside
  the list. On a phone the list stays in the page, hidden, so it keeps its state.
-->
<script lang="ts">
  import ReportEntry from '../report/ReportEntry.svelte';
  import { flushSync, onMount, tick } from 'svelte';
  import PageShell from '../path/PageShell.svelte';
  import { PANES_MEDIA, type ShellNav } from '../path/places';
  import { DICTIONARY_PATH } from '../path/routes';
  import DictionaryEntry from './DictionaryEntry.svelte';
  import DictionaryList from './DictionaryList.svelte';
  import { entryId as idInPath, entryPath, FROM_ENTRY, FROM_RESULTS, type Visit } from './view';

  let {
    arrived,
    nav,
  }: {
    /** False on the first load, which moves no focus. */
    arrived: boolean;
    nav: ShellNav;
  } = $props();

  const media = window.matchMedia(PANES_MEDIA);
  let wide = $state(media.matches);
  let visit = $state.raw<Visit>({
    entryId: idInPath(location.pathname),
    how: initialHow(),
  });
  let root: HTMLElement;

  function initialHow(): Visit['how'] {
    return arrived ? 'history' : 'load';
  }

  const entryId = $derived(visit.entryId);
  /**
   * "Report a problem" is on the page. On the search page, it comes when the first load of the list
   * ends, with words or with a message, so it does not move. An entry page has it at once. Then it
   * stays: a new one would lose an open report form.
   */
  let reportShown = $state(false);
  $effect(() => {
    if (entryId) reportShown = true;
  });
  /** The title of the page. On an entry page, it is the heading of the entry. */
  const title = () => root.querySelector<HTMLElement>('h1');
  /** Counts "Try again". The list and the entry beside it both try again. */
  let retries = $state(0);
  const retry = () => retries++;

  $effect(() => {
    if (!entryId) document.title = 'Dictionary - Other Tongue';
  });

  function show(how: Visit['how']) {
    visit = { entryId: idInPath(location.pathname), how };
  }

  /**
   * The place "Dictionary", pressed on a dictionary page. The field takes the focus in the tap, as
   * in App.svelte. An entry page of a phone has no field: then the search page comes first.
   */
  function openSearch() {
    if (entryId) {
      history.pushState(null, '', DICTIONARY_PATH);
      show('link');
      flushSync();
    }
    (document.getElementById('dictionary-search') ?? title())?.focus();
  }

  const places: ShellNav = {
    openPlace: (to) => (to === 'dictionary' ? openSearch() : nav.openPlace(to)),
    openHelp: () => nav.openHelp(),
  };

  function openEntry(id: string) {
    history.pushState({ [FROM_RESULTS]: true }, '', entryPath(id));
    show('open');
  }

  /** A synonym link on an entry page. "Back" returns to the word that the learner came from. */
  function openSynonym(id: string) {
    history.pushState({ [FROM_ENTRY]: true }, '', entryPath(id));
    show('open');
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
    // A control can move on the page, so the focused one is a new element: focus it again.
    const relayout = async () => {
      const active = document.activeElement as HTMLElement | null;
      const key = active && root.contains(active) ? active.dataset.focus : undefined;
      wide = media.matches;
      if (!key) return;
      await tick();
      // Some controls show on one layout only: then the title takes the focus.
      (root.querySelector<HTMLElement>(`[data-focus="${CSS.escape(key)}"]`) ?? title())?.focus();
    };
    media.addEventListener('change', relayout);
    return () => media.removeEventListener('change', relayout);
  });
</script>

<svelte:window onpopstate={followAddress} />

<PageShell place="dictionary" nav={places}>
  <div class="contents" bind:this={root}>
    <div class={wide ? 'panes' : 'page'}>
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
          onsettled={() => (reportShown = true)}
        />
      </div>
      {#if entryId}
        <div class="entry-page">
          <!-- A new entry is a new page: no state of the last one stays. -->
          {#key entryId}
            <DictionaryEntry
              {visit}
              {retries}
              onretry={retry}
              beside={wide}
              onback={back}
              onopen={openSynonym}
              onredirect={redirect}
            />
          {/key}
        </div>
      {:else if wide}
        <div class="entry-page">
          <p class="muted">Choose a word to see more about it.</p>
        </div>
      {/if}
    </div>
    {#if reportShown || entryId}
      <ReportEntry place={{ screen: 'dictionary' }} />
    {/if}
  </div>
</PageShell>
