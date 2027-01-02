<!--
  The view "Culture notes" of the Dictionary (docs/specs/festivals.md section 8): the list at
  /dictionary/culture and the page of one festival at /dictionary/culture/<festival id>. The look is
  docs/design-standard/components/content.md, "Culture note". This file and its imports are a lazy
  chunk of their own (spec section 10). The page reads the pack through the read layer of the
  dictionary only, so it needs no network.
-->
<script lang="ts">
  import { onMount, tick, untrack } from 'svelte';
  import { loadDictionary, type Dictionary } from '../dictionary/data';
  import '../dictionary/dictionary.css';
  import {
    entryPath,
    FROM_ENTRY,
    LOADING,
    NO_PACK,
    NOTE_FROM,
    notePath,
    type Visit,
  } from '../dictionary/view';
  import { today } from '../festival/day';
  import { hasSkin } from '../festival/skins';
  import { LANGUAGE } from '../packs/id';
  import { plainClick } from '../path/plain-click';
  import { CULTURE_PATH, DICTIONARY_PATH, SETTINGS_PATH } from '../path/routes';
  import { getSettings } from '../settings/settings.svelte';
  import './culture.css';
  import CultureList from './CultureList.svelte';
  import CultureNote from './CultureNote.svelte';
  import { backLabel, LIST_TITLE, listRows, noteView, ofDayId, type Device } from './view';

  let {
    visit,
    show,
    onnavigate,
  }: {
    visit: Visit;
    /** The address changed to another dictionary page: the Dictionary shows it. */
    show: (how: Visit['how']) => void;
    /** To a page that is not a dictionary page. */
    onnavigate: (path: string) => void;
  } = $props();

  /** On a history entry: the row or the link of this page that opened the next page. */
  const OPENED = 'otCultureOpened';
  const NO_PACK_HELP = `${NO_PACK} Connect to the internet, then try again.`;

  const settings = getSettings();
  let phase = $state<'loading' | 'ready' | 'no-pack' | 'error'>('loading');
  let dictionary = $state.raw<Dictionary | null>(null);
  /** For a screen reader. The region mounts empty: text that is there at the mount is not said. */
  let status = $state('');
  let root: HTMLElement;
  /** True after the page is gone. `load` then stops: it changes nothing on the next page. */
  let gone = false;

  /** Empty for the list. This component is new for each page, so the ID does not change. */
  const festivalId = untrack(() => visit.culture ?? '');
  /** The day of this page view. A page that stays in view does not change at midnight. */
  const day = today();
  /** What the rule for the day reads on this device. */
  const device = $derived<Device>({
    hasSkin: (skin) => hasSkin(LANGUAGE, skin),
    decorations: settings.get('festivalDecorations'),
  });
  // The festival of the day is the first row of the list (spec section 8, rule 2).
  const rows = $derived(
    dictionary && !festivalId ? listRows(dictionary, day, ofDayId(dictionary, day, device)) : [],
  );
  const note = $derived(
    dictionary && festivalId ? noteView(dictionary, festivalId, device, day) : null,
  );
  /** The page that opened this note is the history entry before it. */
  const from: unknown = history.state?.[NOTE_FROM];

  const title = () => root.querySelector<HTMLElement>('h1');

  /** The history entry of this page keeps the item that opens the next page. */
  const mark = (opened?: string) =>
    history.replaceState({ ...history.state, [OPENED]: opened }, '');

  async function load(again = false) {
    const before = document.activeElement;
    phase = 'loading';
    status = LOADING;
    if (again) {
      // The button goes away while the page loads, so the heading takes the focus.
      await tick();
      if (gone) return;
      title()?.focus();
    }
    try {
      // The note reads the setting for its first paint, so it waits for the settings store.
      [dictionary] = await Promise.all([loadDictionary(again), settings.ready]);
      phase = dictionary ? 'ready' : 'no-pack';
    } catch (error) {
      console.warn('culture', error);
      phase = 'error';
    }
    if (gone) return;
    status = phase === 'no-pack' ? NO_PACK_HELP : '';
    document.title = `${note?.nameEn ?? (festivalId && phase === 'ready' ? 'Culture note not found' : LIST_TITLE)} - Other Tongue`;
    await tick();
    if (gone) return;
    // The mark of the item that opened the next page is for one return to this page.
    const opened: unknown = history.state?.[OPENED];
    if (opened) mark();
    // A new page takes the focus, but not on the first load of the app, and not from a control
    // that the learner went to while the page loaded.
    const focused = document.activeElement;
    if (visit.how === 'load' && !again) return;
    if (focused && focused !== before && focused !== document.body && !root.contains(focused))
      return;
    // "Back" puts the focus on the row or the link that opened the next page (rule 10).
    const item =
      visit.how === 'history' && typeof opened === 'string'
        ? root.querySelector<HTMLElement>(`[data-focus="${CSS.escape(opened)}"]`)
        : null;
    (item ?? title())?.focus();
  }

  /** To another dictionary page. */
  function open(path: string, state: object | null, how: Visit['how'], opened?: string) {
    if (opened) mark(opened);
    history.pushState(state, '', path);
    show(how);
  }

  function openSettings() {
    mark('settings');
    onnavigate(SETTINGS_PATH);
  }

  const openNote = (id: string) =>
    open(notePath(id), { [NOTE_FROM]: 'list' }, 'open', `note-${id}`);
  const openWord = (id: string) =>
    open(entryPath(id), { [FROM_ENTRY]: true }, 'open', `word-${id}`);
  /** The note of the festival of the day, from the note of another festival that is on. */
  const openOther = (id: string) =>
    open(notePath(id), { [NOTE_FROM]: 'note' }, 'open', `other-${id}`);
  // The view "Words" puts the focus on its title for a visit from the history, and for no other
  // visit. A new route needs that focus (rule 10), so this visit has that kind.
  const openWords = () => open(DICTIONARY_PATH, null, 'history');

  /** The way back of a note. It goes back in the history if the page that opened it is there. */
  function back() {
    if (from) return history.back();
    history.replaceState(null, '', CULTURE_PATH);
    show('history');
  }

  /** "All culture notes". The list is the entry before a note that the list opened. */
  const openList = () => (from === 'list' ? history.back() : open(CULTURE_PATH, null, 'link'));

  onMount(() => {
    void load();
    return () => {
      gone = true;
    };
  });
</script>

<div class="culture" bind:this={root}>
  <p role="status" class="visually-hidden">{status}</p>
  {#if note}
    <CultureNote
      {note}
      back={backLabel(from)}
      onback={back}
      onlist={openList}
      onword={openWord}
      onnote={openOther}
      onsettings={openSettings}
    />
  {:else if phase === 'ready' && festivalId}
    <h1 tabindex="-1">Culture note not found</h1>
    <p>This note is not in the dictionary.</p>
    <p>
      <a class="button" href={CULTURE_PATH} onclick={plainClick(back)}>Back to culture notes</a>
    </p>
  {:else if phase === 'ready'}
    <CultureList {rows} onopen={openNote} onwords={openWords} />
  {:else}
    <h1 tabindex="-1">Dictionary</h1>
    {#if phase === 'loading'}
      <p>{LOADING}</p>
      <div class="blocks" aria-hidden="true">
        <div class="skeleton"></div>
        <div class="skeleton"></div>
        <div class="skeleton"></div>
      </div>
    {:else}
      {#if phase === 'no-pack'}
        <p>{NO_PACK_HELP}</p>
      {:else}
        <p role="alert">The culture notes did not load. Try again.</p>
      {/if}
      <button type="button" class="button primary" onclick={() => void load(true)}>
        Try again
      </button>
    {/if}
  {/if}
</div>
