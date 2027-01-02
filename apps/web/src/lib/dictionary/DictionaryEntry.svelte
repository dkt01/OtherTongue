<!--
  The entry page (spec dictionary.md section 11, design option A). The headword, its romanization
  and the "Unverified" label are here. EntryBody has the rest.
-->
<script lang="ts">
  import { onMount, tick, untrack } from 'svelte';
  import PathIcon from '../path/PathIcon.svelte';
  import { plainClick } from '../path/plain-click';
  import { DICTIONARY_PATH } from '../path/routes';
  import { loadDictionary, resolve, type Dictionary, type Word } from './data';
  import './dictionary.css';
  import {
    entryPath,
    FROM_ENTRY,
    FROM_RESULTS,
    LOADING,
    NO_PACK,
    OPENED_NOTE,
    type Visit,
  } from './view';

  let {
    visit,
    retries,
    onretry,
    beside,
    onback,
    onopen,
    onredirect,
  }: {
    visit: Visit;
    /** How often the learner asked to try again, on this page. */
    retries: number;
    onretry: () => void;
    /** True if the list is beside the entry: then there is no "Back" button. */
    beside: boolean;
    onback: () => void;
    /** A link of the entry to another dictionary page. `state` marks its history entry. */
    onopen: (path: string, state: object) => void;
    /** The ID in the path is an alias or a form: the page shows the lexeme with this ID. */
    onredirect: (id: string) => void;
  } = $props();

  let phase = $state<'loading' | 'ready' | 'not-found' | 'no-pack' | 'error'>('loading');
  let word = $state.raw<Word | null>(null);
  let dictionary = $state.raw<Dictionary | null>(null);
  /** The parts below the headword are a lazy chunk of their own (spec section 9). */
  let Body = $state.raw<typeof import('./EntryBody.svelte').default | null>(null);
  let heading = $state<HTMLElement>();
  const fromResults = !!history.state?.[FROM_RESULTS];
  const fromEntry = !!history.state?.[FROM_ENTRY];

  async function load(again = false) {
    phase = 'loading';
    if (again) {
      // The button goes away while the page loads, so the heading takes the focus (it has no
      // other control to hold it).
      await tick();
      heading?.focus();
    }
    try {
      const [found, body] = await Promise.all([
        loadDictionary(again),
        import('./EntryBody.svelte'),
      ]);
      Body = body.default;
      const verdict = found ? resolve(found, visit.entryId!) : null;
      if (found && verdict?.kind === 'redirect') {
        // The path names the lexeme from now on. The page loads again for it.
        history.replaceState(history.state, '', entryPath(verdict.id));
        onredirect(verdict.id);
        return;
      }
      word = verdict?.kind === 'word' ? verdict.word : null;
      dictionary = found;
      phase = !found ? 'no-pack' : word ? 'ready' : 'not-found';
    } catch (error) {
      console.warn('dictionary: cannot show the word', error);
      phase = 'error';
    }
    const name = word?.romanization_casual[0];
    document.title = `${name ?? (phase === 'not-found' ? 'Word not found' : 'Dictionary')} - Other Tongue`;
    await tick();
    // A new page takes the focus, but never out of the search field. After "Try again", the
    // heading already has the focus. If the learner moved it, it stays where it is.
    const focused = document.activeElement;
    const lost = !focused || focused === document.body;
    if (again ? lost : visit.how !== 'load' && focused?.id !== 'dictionary-search') {
      // "Back" from a culture note puts the focus on the link that opened it (festivals.md 8.10).
      const link =
        visit.how === 'history' && history.state?.[OPENED_NOTE]
          ? document.querySelector<HTMLElement>('[data-focus="culture-note"]')
          : null;
      // Beside the list, the focus does not scroll: a high entry would move the list.
      (link ?? heading)?.focus({ preventScroll: beside && !link });
    }
  }

  const announced = $derived(
    phase === 'loading'
      ? LOADING
      : phase === 'no-pack'
        ? `${NO_PACK} Connect to the internet, then try again.`
        : '',
  );

  // A live region that has text when it mounts is not always announced. It mounts empty.
  let status = $state('');
  $effect(() => {
    const text = announced;
    void tick().then(() => (status = text));
  });

  onMount(() => void load());

  const first = untrack(() => retries);
  $effect(() => {
    if (retries === first) return;
    untrack(() => {
      if (phase === 'no-pack' || phase === 'error') void load(true);
    });
  });
</script>

<!-- On a phone, the list is hidden, so its status region says nothing. This one does. -->
{#if !beside}
  <p role="status" class="visually-hidden">{status}</p>
  <!-- The way back (docs/design-standard/components/navigation.md, "Way back"). -->
  <button type="button" class="button quiet" onclick={onback}>
    <PathIcon name="back" />
    {fromEntry ? 'Back' : fromResults ? 'Back to results' : 'Back to search'}
  </button>
{/if}

{#if phase === 'loading'}
  <h1 tabindex="-1" bind:this={heading}>Dictionary</h1>
  <p>{LOADING}</p>
  <div class="blocks" aria-hidden="true">
    <div class="skeleton"></div>
    <div class="skeleton"></div>
    <div class="skeleton"></div>
  </div>
{:else if word}
  <h1 class="headword" tabindex="-1" lang="te" bind:this={heading}>{word.script}</h1>
  <p class="roman" lang="te-Latn">{word.romanization_casual[0]}</p>
  {#if Body && dictionary}
    {#key word.id}
      <Body {dictionary} {word} {onopen} />
    {/key}
  {/if}
{:else if phase === 'not-found'}
  <h1 tabindex="-1" bind:this={heading}>Word not found</h1>
  <p>This word is not in the dictionary.</p>
  <p>
    <a class="button" href={DICTIONARY_PATH} onclick={plainClick(onback)}> Back to search </a>
  </p>
{:else}
  <h1 tabindex="-1" bind:this={heading}>Dictionary</h1>
  {#if phase === 'no-pack'}
    <p>{NO_PACK} Connect to the internet, then try again.</p>
  {:else}
    <p role="alert">The word did not load. Try again.</p>
  {/if}
  <button type="button" class="button primary" onclick={onretry}>Try again</button>
{/if}
