<!--
  The search field, the status region, and the results or the word list (spec dictionary.md
  sections 5 to 7 and 16). The word list is a lazy chunk of its own.
-->
<script lang="ts">
  import { onDestroy, onMount, tick, untrack } from 'svelte';
  import { onEventAppended } from '../events/log';
  import Icon from '../player/Icon.svelte';
  import { syncStore } from '../sync/store.svelte';
  import { teluguLang } from '../telugu';
  import {
    hasFestival,
    hasLearnedWord,
    inMemory,
    loadDictionary,
    type Dictionary,
    type Searcher,
  } from './data';
  import './dictionary.css';
  import ListBlocks from './ListBlocks.svelte';
  import { readLearnedIds, readOnlyLearned, writeOnlyLearned } from './learned';
  import ResultRow from './ResultRow.svelte';
  import type { SearchResult } from './search';
  import {
    LOADING,
    markStart,
    NO_PACK,
    PAGE_SIZE,
    readSaved,
    row,
    save,
    statusText,
    type Visit,
  } from './view';
  import Views from './Views.svelte';

  let {
    visit,
    retries,
    onretry,
    onopen,
    onview,
    onsettled,
  }: {
    visit: Visit;
    /** How often the learner asked to try again, on this page. */
    retries: number;
    onretry: () => void;
    onopen: (lexemeId: string) => void;
    /** The other view of the Dictionary: its path. */
    onview: (path: string) => void;
    /** A load ended, with words or with a message. */
    onsettled: () => void;
  } = $props();

  /** A screen reader gets a message this long after the last key. */
  const SETTLE_MS = 1000;
  const SAVE_MS = 300;

  let phase = $state<'loading' | 'ready' | 'no-pack' | 'error'>('loading');
  let query = $state('');
  let shown = $state(PAGE_SIZE);
  let opened: string | undefined;
  let status = $state('');
  let online = $state(navigator.onLine);
  let dictionary = $state.raw<Dictionary | null>(null);
  let searcher = $state.raw<Searcher | null>(null);
  /** The part below the status line. */
  let below = $state<HTMLElement>();
  let listModule = $state.raw<typeof import('./WordList.svelte') | null>(null);
  let listFailed = $state(false);
  /** The learner typed after the failed load: its error is not a new alert. */
  let listAlerted = $state(false);
  let field = $state<HTMLInputElement>();
  let loading: Promise<void> | undefined;
  let announceTimer: ReturnType<typeof setTimeout> | undefined;
  let saveTimer: ReturnType<typeof setTimeout> | undefined;
  let typedAt = 0;

  /** "Only learned words" (spec section 8). On until the saved state is read. */
  let onlyLearned = $state(true);
  /** The learner used the toggle on this page. The saved state, when it arrives, is older. */
  let chosen = false;
  let learnedIds = $state.raw<ReadonlySet<string>>(new Set());
  /** The first read of the learned words failed (spec section 16.4, rule 8). */
  let unread = false;

  const result = $derived<SearchResult | null>(
    searcher ? searcher.search(query, { onlyLearned, learnedIds }) : null,
  );
  const hits = $derived(result?.kind === 'hits' ? result.hits : []);
  const otherCount = $derived(onlyLearned && result?.kind === 'hits' ? result.otherCount : 0);
  const hasLearned = $derived(dictionary ? hasLearnedWord(dictionary.words, learnedIds) : false);
  const rows = $derived(
    hits.slice(0, shown).map((hit) => row(dictionary!.words.get(hit.lexemeId)!, hit)),
  );
  /** The words of the list, when the field has no query (spec section 16). */
  const listed = $derived(
    result?.kind === 'empty' ? searcher!.list(learnedIds, onlyLearned) : null,
  );
  const mark = (text: string) =>
    searcher && markStart(text, query, searcher.normalize, searcher.aksharas);

  function message() {
    if (phase === 'loading') return LOADING;
    if (phase === 'no-pack') return NO_PACK;
    if (listed) return listModule?.listStatus(listed, onlyLearned, unread) ?? '';
    return result ? statusText(result, shown, { onlyLearned, hasLearned }) : '';
  }

  /**
   * One status region. When a message is due, it empties first, so that a screen reader also reads
   * the same text again (spec section 5.1). It keeps the old text until then, so that the results do
   * not move at each key. With no delay, the message comes in the same frame as the change, so it
   * does not move a row of the word list (spec section 16.4, rule 3).
   */
  function announce(delay = 0) {
    clearTimeout(announceTimer);
    const say = async () => {
      status = '';
      // The empty region reaches the page before the new text.
      await tick();
      status = message();
    };
    if (delay) announceTimer = setTimeout(say, delay);
    else void say();
  }

  /** The chunk of the word list. Search works without it. */
  async function loadList() {
    try {
      listModule = await import('./WordList.svelte');
      listFailed = false;
    } catch (error) {
      listAlerted = false;
      console.warn('dictionary: the word list did not load', error);
      listFailed = true;
    }
  }

  // A wide entry page has no `dictionary-title`: its `h1` is the one in the main part.
  const focusTitle = () => document.querySelector<HTMLElement>('main h1')?.focus();

  /** The button goes away, so the title of the page takes the focus. */
  async function retryList() {
    focusTitle();
    listFailed = false;
    await loadList();
    announce();
  }

  /**
   * A browser moves the page when the new content is shorter than the old content. The part below
   * the status line keeps the height that it needs, so the field and the check box stay at their
   * places (spec section 16.4, rule 5).
   */
  function keepHeight() {
    if (below) {
      // One window at most: a list that is scrolled far does not leave a long empty page.
      const rest = innerHeight - Math.max(0, below.getBoundingClientRect().top);
      below.style.minHeight = `${Math.max(0, rest)}px`;
    }
  }

  /** If the field goes away while it has the focus, the title takes it (spec 11.3, rule 7). */
  async function leaveField(next: 'no-pack' | 'error') {
    const held = document.activeElement === field;
    phase = next;
    await tick();
    if (held) focusTitle();
  }

  async function load(again = false) {
    phase = 'loading';
    unread = false;
    announce();
    try {
      const found = await loadDictionary(again);
      if (found) {
        const [built, learned, only] = await Promise.all([
          found.searcher(),
          readLearnedIds().catch((error: unknown) => {
            console.warn('dictionary: cannot read the learned words', error);
            unread = true;
            return new Set<string>();
          }),
          readOnlyLearned(),
          loadList(),
        ]);
        learnedIds = learned;
        if (!chosen) onlyLearned = only;
        dictionary = found;
        searcher = built;
        phase = 'ready';
      } else {
        await leaveField('no-pack');
      }
    } catch (error) {
      console.warn('dictionary: search did not start', error);
      await leaveField('error');
    }
    onsettled();
    // A learner who types while the words load hears the result after the last key.
    announce(listed ? 0 : Math.max(0, typedAt + SETTLE_MS - Date.now()));
  }

  /** The button goes away while it loads, so the title of the page takes the focus. */
  function retry() {
    focusTitle();
    onretry();
  }

  const firstRetry = untrack(() => retries);
  $effect(() => {
    if (retries === firstRetry) return;
    untrack(() => {
      if (phase === 'no-pack' || phase === 'error') loading = load(true);
    });
  });

  function store() {
    clearTimeout(saveTimer);
    saveTimer = undefined;
    save({ query, shown, ...(opened ? { opened } : {}) });
  }

  function type(value: string) {
    keepHeight();
    listAlerted = true;
    query = value;
    shown = PAGE_SIZE;
    opened = undefined;
    typedAt = Date.now();
    // The message of the word list comes at once.
    announce(listed ? 0 : SETTLE_MS);
    // Not at each key: WebKit limits the number of history writes.
    clearTimeout(saveTimer);
    saveTimer = setTimeout(store, SAVE_MS);
  }

  async function showMore() {
    const first = shown;
    shown += PAGE_SIZE;
    store();
    announce();
    await tick();
    below?.querySelectorAll<HTMLElement>('a.result')[first]?.focus();
  }

  /** A lesson or a sync changed the learned words. The screen follows (spec section 8, rule 7). */
  async function refreshLearned() {
    if (phase !== 'ready') return;
    try {
      const learned = await readLearnedIds();
      const same =
        learned.size === learnedIds.size && [...learned].every((id) => learnedIds.has(id));
      if (same && !unread) return;
      unread = false;
      // An empty list has no row that a message can move.
      const empty = listed?.count === 0;
      learnedIds = learned;
      announce(empty ? 0 : SETTLE_MS);
    } catch (error) {
      console.warn('dictionary: cannot read the learned words', error);
    }
  }

  function setOnlyLearned(value: boolean) {
    chosen = true;
    onlyLearned = value;
    shown = PAGE_SIZE;
    store();
    announce();
    void writeOnlyLearned(value);
  }

  /** "Show all words" saves the toggle as off (H14). The focus goes to the first row. */
  async function showAll() {
    setOnlyLearned(false);
    await tick();
    below?.querySelector<HTMLElement>('a.result')?.focus();
  }

  onMount(() => onEventAppended(() => void refreshLearned()));

  let seenSync = untrack(() => syncStore.version);
  $effect(() => {
    const version = syncStore.version;
    if (version === seenSync) return;
    seenSync = version;
    untrack(() => void refreshLearned());
  });

  function open(id: string) {
    opened = id;
    store();
    onopen(id);
  }

  /**
   * The focus after "Back" and "Forward" to the landing page. This function is the only code that
   * gives it (spec sections 11.3, rule 10, and 16.5, rule 3). It runs one time for each such move,
   * after the words loaded.
   * - The results: the row that opened the entry gets the focus, or else the title.
   * - The word list: the list says which control gets it (`focusPlace` of WordList.svelte). That is
   *   the row of its place, not the row that opened the entry.
   */
  async function focusOpened(id: string | undefined) {
    const before = document.activeElement;
    await loading;
    await tick();
    // The learner moved the focus while the words loaded.
    if (document.activeElement !== before && document.activeElement !== document.body) return;
    const link = id
      ? below?.querySelector<HTMLElement>(`[data-focus="row-${CSS.escape(id)}"]`)
      : null;
    // The word list is in the page: the row that opened the entry does not count.
    if (listed && listModule) listModule.focusPlace();
    else if (link) link.focus();
    else if (document.activeElement !== field) focusTitle();
  }

  // Each visit of the search page shows what its history entry has. So does the first one of an
  // entry page, for the list beside it.
  $effect.pre(() => {
    const { entryId, how } = visit;
    untrack(() => {
      const first = !loading;
      if (entryId && !first) return;
      // The next page does not keep the height of the last change.
      if (how !== 'open' && below) below.style.minHeight = '';
      // A timer that waits would write to the entry of another page.
      clearTimeout(saveTimer);
      saveTimer = undefined;
      const saved = readSaved(history.state);
      const changed = saved.query !== query || saved.shown !== shown;
      ({ query, shown } = saved);
      opened = saved.opened;
      if (first) loading = load();
      else if (changed) announce();
      if (!entryId && how === 'history') void focusOpened(saved.opened);
    });
  });

  onDestroy(() => {
    clearTimeout(announceTimer);
    clearTimeout(saveTimer);
  });
</script>

<svelte:window ononline={() => (online = true)} onoffline={() => (online = false)} />

<!-- The 2 views, if the pack has a festival (festivals.md section 8, rule 9). While the app reads
     the pack, the control keeps its place free, so that the field does not move when it comes. -->
{#if phase === 'loading'}
  <div class="view-switch"></div>
{:else if dictionary && hasFestival(dictionary)}
  <Views culture={false} onopen={onview} />
{/if}
{#if phase === 'loading' || phase === 'ready'}
  <div class="search-field">
    <label for="dictionary-search">Search words</label>
    <span class="hint" id="dictionary-hint">Telugu, romanized or English</span>
    <span class="box">
      <Icon name="search" />
      <input
        bind:this={field}
        id="dictionary-search"
        type="search"
        value={query}
        lang={teluguLang(query)}
        aria-describedby="dictionary-hint"
        autocapitalize="none"
        autocomplete="off"
        autocorrect="off"
        spellcheck="false"
        oninput={(event) => type(event.currentTarget.value)}
        onblur={() => saveTimer !== undefined && store()}
      />
    </span>
  </div>
  <label class="toggle">
    <input
      type="checkbox"
      data-focus="only-learned"
      checked={onlyLearned}
      onchange={(event) => {
        keepHeight();
        setOnlyLearned(event.currentTarget.checked);
      }}
    />
    <span>Only learned words</span>
  </label>
{/if}

<!-- Above the status region: a message that arrives later must not move the button under a tap. -->
{#if phase === 'ready' && otherCount > 0}
  <p class="show-all">
    <button type="button" class="button" onclick={showAll}> Show all words </button>
  </p>
{/if}
<p class="status-line" role="status">{status}</p>

<div bind:this={below}>
  {#if phase === 'loading'}
    <!-- With the words in memory, the list comes at once: no block flashes. -->
    {#if !inMemory()}
      <ListBlocks />
    {/if}
  {:else if phase === 'no-pack'}
    <p>
      {online ? '' : 'You are offline. '}Connect to the internet to download the words. After that,
      the dictionary works offline.
    </p>
    <button type="button" class="button primary" onclick={retry}>Try again</button>
  {:else if phase === 'error'}
    <div class="notice" role="alert">
      <p><strong>Search did not start.</strong></p>
      <p>Your progress is not affected. Try again.</p>
      <button type="button" class="button primary" onclick={retry}>Try again</button>
    </div>
  {:else if listed}
    {#if listModule}
      {@const WordList = listModule.default}
      <!-- A change of the check box starts the list at its first letter. -->
      {#key onlyLearned}
        <WordList groups={listed.groups} {onlyLearned} {visit} onopen={open} onshowall={showAll} />
      {/key}
    {:else if listFailed}
      <p class="list-error" role={listAlerted ? undefined : 'alert'}>
        <Icon name="alert" /> The word list did not load. You can still search.
      </p>
      <button type="button" class="button primary" onclick={retryList}>Try again</button>
    {/if}
  {:else if rows.length > 0}
    <ul class="results">
      {#each rows as word (word.id)}
        <li>
          <ResultRow
            {word}
            current={visit.entryId === word.id}
            learnedTag={!onlyLearned}
            {mark}
            onopen={open}
          />
        </li>
      {/each}
    </ul>
    {#if hits.length > shown}
      <button type="button" class="button more" data-focus="more" onclick={showMore}>
        Show {PAGE_SIZE} more
      </button>
    {/if}
  {/if}
</div>
