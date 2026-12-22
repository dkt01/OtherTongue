<!--
  /dictionary and /dictionary/<id> (design/OtherTongue-6l7.34, option A). On a wide screen the
  entry is beside the list. On a phone the list stays in the page, hidden, so it keeps its state.
-->
<script lang="ts">
  import ReportEntry from '../report/ReportEntry.svelte';
  import { flushSync, onMount, tick } from 'svelte';
  import Masthead from '../path/Masthead.svelte';
  import '../path/path.css';
  import { plainClick } from '../path/plain-click';
  import { DICTIONARY_PATH, type Tab } from '../path/routes';
  import Tabs from '../path/Tabs.svelte';
  import UpdateNeededNotice from '../pwa/UpdateNeededNotice.svelte';
  import UpdateNotice from '../pwa/UpdateNotice.svelte';
  import { updateNeeded } from '../pwa/update-needed.svelte';
  import DictionaryEntry from './DictionaryEntry.svelte';
  import DictionaryList from './DictionaryList.svelte';
  import { entryId as idInPath, entryPath, FROM_ENTRY, FROM_RESULTS, type Visit } from './view';

  let {
    arrived,
    onsettings,
    onhelp,
    ontab,
  }: {
    /** False on the first load, which moves no focus. */
    arrived: boolean;
    onsettings: () => void;
    onhelp: () => void;
    ontab: (tab: Tab) => void;
  } = $props();

  const media = window.matchMedia('(min-width: 48rem)');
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
  /** The title of the page. On an entry page, it is the heading of the entry. */
  const title = () => root.querySelector<HTMLElement>('main h1');
  /** Counts "Try again". The list and the entry beside it both try again. */
  let retries = $state(0);
  const retry = () => retries++;

  $effect(() => {
    if (!entryId) document.title = 'Dictionary - Other Tongue';
  });

  function show(how: Visit['how']) {
    visit = { entryId: idInPath(location.pathname), how };
  }

  /** The masthead link on an entry page. The field takes the focus in the tap, as in App.svelte. */
  function openSearch() {
    history.pushState(null, '', DICTIONARY_PATH);
    show('link');
    flushSync();
    (document.getElementById('dictionary-search') ?? title())?.focus();
  }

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
    // The tabs move on the page, so the focused one is a new element: focus it again.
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

<div class="path" class:wide bind:this={root}>
  <a
    class="button skip"
    href="#content"
    onclick={plainClick(() => document.getElementById('content')?.focus())}
  >
    Skip to content
  </a>
  <!-- A page with the search field has no second search control. -->
  <Masthead {onsettings} {onhelp} onsearch={entryId && !wide ? openSearch : undefined} />
  {#if wide}<Tabs tab={null} onpick={ontab} />{/if}
  {#if updateNeeded.active}
    <UpdateNeededNotice />
  {:else}
    <UpdateNotice onlater={() => title()?.focus()} />
  {/if}
  <main id="content" tabindex="-1">
    <div class={wide ? 'panes' : 'page'}>
      <div class={wide ? 'list-pane' : undefined} hidden={!wide && !!entryId}>
        {#if entryId}
          <p class="pane-title">Dictionary</p>
        {:else}
          <h1 id="dictionary-title" tabindex="-1">Dictionary</h1>
        {/if}
        <DictionaryList {visit} {retries} onretry={retry} onopen={openEntry} />
      </div>
      {#if entryId}
        <div class={wide ? 'lesson-pane' : undefined}>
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
        <div class="lesson-pane">
          <p class="muted">Choose a word to see more about it.</p>
        </div>
      {/if}
    </div>
    <ReportEntry place={{ screen: 'dictionary' }} />
  </main>
  {#if !wide}<Tabs tab={null} onpick={ontab} />{/if}
</div>
