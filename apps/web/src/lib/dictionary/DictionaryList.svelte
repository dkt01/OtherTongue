<!-- The search field, the status region and the results (spec dictionary.md sections 5 to 7). -->
<script lang="ts">
  import { onDestroy, onMount, tick, untrack } from 'svelte';
  import { onEventAppended } from '../events/log';
  import { plainClick } from '../path/plain-click';
  import Icon from '../player/Icon.svelte';
  import { syncStore } from '../sync/store.svelte';
  import { teluguLang } from '../telugu';
  import {
    hasFestival,
    hasLearnedWord,
    loadDictionary,
    type Dictionary,
    type Searcher,
  } from './data';
  import './dictionary.css';
  import { readLearnedIds, readOnlyLearned, writeOnlyLearned } from './learned';
  import type { SearchResult } from './search';
  import {
    entryPath,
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
  let list = $state<HTMLElement>();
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

  const result = $derived<SearchResult | null>(
    searcher ? searcher.search(query, { onlyLearned, learnedIds }) : null,
  );
  const hits = $derived(result?.kind === 'hits' ? result.hits : []);
  const otherCount = $derived(onlyLearned && result?.kind === 'hits' ? result.otherCount : 0);
  const hasLearned = $derived(dictionary ? hasLearnedWord(dictionary.words, learnedIds) : false);
  const rows = $derived(
    hits.slice(0, shown).map((hit) => row(dictionary!.words.get(hit.lexemeId)!, hit)),
  );

  function message() {
    if (phase === 'loading') return LOADING;
    if (phase === 'no-pack') return NO_PACK;
    return result ? statusText(result, shown, { onlyLearned, hasLearned }) : '';
  }

  /**
   * One status region. When a message is due, it empties first, so that a screen reader also reads
   * the same text again (spec section 5.1). It keeps the old text until then, so that the results do
   * not move at each key.
   */
  function announce(delay = 0) {
    clearTimeout(announceTimer);
    announceTimer = setTimeout(async () => {
      status = '';
      // The empty region reaches the page before the new text.
      await tick();
      status = message();
    }, delay);
  }

  /** If the field goes away while it has the focus, the title takes it (spec 11.3, rule 7). */
  async function leaveField(next: 'no-pack' | 'error') {
    const held = document.activeElement === field;
    phase = next;
    await tick();
    // A wide entry page has no `dictionary-title`: its `h1` is the one in the main part.
    if (held) document.querySelector<HTMLElement>('main h1')?.focus();
  }

  async function load(again = false) {
    phase = 'loading';
    announce();
    try {
      const found = await loadDictionary(again);
      if (found) {
        const [built, learned, only] = await Promise.all([
          found.searcher(),
          readLearnedIds().catch((error: unknown) => {
            console.warn('dictionary: cannot read the learned words', error);
            return new Set<string>();
          }),
          readOnlyLearned(),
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
    announce(Math.max(0, typedAt + SETTLE_MS - Date.now()));
  }

  /** The button goes away while it loads, so the title of the page takes the focus. */
  function retry() {
    document.querySelector<HTMLElement>('main h1')?.focus();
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
    query = value;
    shown = PAGE_SIZE;
    opened = undefined;
    typedAt = Date.now();
    announce(SETTLE_MS);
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
    list?.querySelectorAll<HTMLElement>('a')[first]?.focus();
  }

  /** A lesson or a sync changed the learned words. The screen follows (spec section 8, rule 7). */
  async function refreshLearned() {
    if (phase !== 'ready') return;
    try {
      const learned = await readLearnedIds();
      if (learned.size === learnedIds.size && [...learned].every((id) => learnedIds.has(id)))
        return;
      learnedIds = learned;
      announce(SETTLE_MS);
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
    list?.querySelector<HTMLElement>('a')?.focus();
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

  /** "Back" puts the focus on the row that opened the entry, or else on the title. */
  async function focusOpened(id: string | undefined) {
    const before = document.activeElement;
    await loading;
    await tick();
    // The learner moved the focus while the words loaded.
    if (document.activeElement !== before && document.activeElement !== document.body) return;
    const link = id
      ? list?.querySelector<HTMLElement>(`[data-focus="row-${CSS.escape(id)}"]`)
      : null;
    if (link) link.focus();
    else if (document.activeElement !== field) {
      document.getElementById('dictionary-title')?.focus();
    }
  }

  // Each visit of the search page shows what its history entry has. So does the first one of an
  // entry page, for the list beside it.
  $effect.pre(() => {
    const { entryId, how } = visit;
    untrack(() => {
      const first = !loading;
      if (entryId && !first) return;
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
        data-focus="search-field"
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
      onchange={(event) => setOnlyLearned(event.currentTarget.checked)}
    />
    <span>Only learned words</span>
  </label>
{/if}

<!-- Above the status region: a message that arrives later must not move the button under a tap. -->
{#if phase === 'ready' && otherCount > 0}
  <p class="show-all">
    <button type="button" class="button" data-focus="show-all" onclick={showAll}>
      Show all words
    </button>
  </p>
{/if}
<p class="status-line" role="status">{status}</p>

{#snippet telugu(text: string, size: 'mid' | 'small')}
  {@const parts = searcher && markStart(text, query, searcher.normalize, searcher.aksharas)}
  <span class={size} lang="te">
    {#if parts}
      <!-- The name of the link holds the whole word, not its parts. -->
      <span aria-hidden="true"><mark>{parts[0]}</mark>{parts[1]}</span>
      <span class="visually-hidden">{text}</span>
    {:else}
      {text}
    {/if}
  </span>
{/snippet}

{#if phase === 'loading'}
  <div aria-hidden="true">
    <div class="skeleton"></div>
    <div class="skeleton"></div>
    <div class="skeleton"></div>
  </div>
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
{:else if rows.length > 0}
  <ul class="results" bind:this={list}>
    {#each rows as word (word.id)}
      <li>
        <a
          class="result"
          data-focus="row-{word.id}"
          href={entryPath(word.id)}
          aria-current={visit.entryId === word.id ? 'true' : undefined}
          onclick={plainClick(() => open(word.id))}
        >
          <span class="grow">
            {@render telugu(word.script, 'mid')}
            <span class="line">
              <span class="roman" lang="te-Latn">{word.romanization}</span>
              <span class="muted">{word.gloss}</span>
            </span>
            {#if word.meaning}
              <span class="matched">Matched: {word.meaning}</span>
            {/if}
            {#if word.form}
              <span class="matched">
                Matched {word.form.label}:
                {@render telugu(word.form.script, 'small')}
                <span lang="te-Latn">{word.form.romanization}</span>
              </span>
            {/if}
            {#if word.unverified || (word.learned && !onlyLearned)}
              <span>
                {#if word.learned && !onlyLearned}
                  <span class="tag learned"><Icon name="check" /> Learned</span>
                {/if}
                {#if word.unverified}
                  <span class="tag"><Icon name="alert" /> Unverified</span>
                {/if}
              </span>
            {/if}
          </span>
          <Icon name="next" />
        </a>
      </li>
    {/each}
  </ul>
  {#if hits.length > shown}
    <button type="button" class="button more" data-focus="more" onclick={showMore}>
      Show {PAGE_SIZE} more
    </button>
  {/if}
{/if}
