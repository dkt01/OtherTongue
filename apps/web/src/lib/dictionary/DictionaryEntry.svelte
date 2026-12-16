<!--
  A first entry page: the headword, its romanization, its meanings and the "Unverified" label.
  Bead OtherTongue-6l7.73 adds the forms, examples, synonyms and audio.
-->
<script lang="ts">
  import { onMount, tick, untrack } from 'svelte';
  import { plainClick } from '../path/plain-click';
  import { DICTIONARY_PATH } from '../path/routes';
  import Icon from '../player/Icon.svelte';
  import { loadDictionary, type Word } from './data';
  import './dictionary.css';
  import { FROM_RESULTS, LOADING, NO_PACK, type Visit } from './view';

  let {
    visit,
    retries,
    onretry,
    beside,
    onback,
  }: {
    visit: Visit;
    /** How often the learner asked to try again, on this page. */
    retries: number;
    onretry: () => void;
    /** True if the list is beside the entry: then there is no "Back" button. */
    beside: boolean;
    onback: () => void;
  } = $props();

  let phase = $state<'loading' | 'ready' | 'not-found' | 'no-pack' | 'error'>('loading');
  let word = $state.raw<Word | null>(null);
  let heading = $state<HTMLElement>();
  const fromResults = !!history.state?.[FROM_RESULTS];

  async function load(again = false) {
    phase = 'loading';
    try {
      const found = await loadDictionary(again);
      word = found?.words.get(visit.entryId!) ?? null;
      phase = !found ? 'no-pack' : word ? 'ready' : 'not-found';
    } catch (error) {
      console.warn('dictionary: cannot show the word', error);
      phase = 'error';
    }
    const name = word?.romanization_casual[0];
    document.title = `${name ?? (phase === 'not-found' ? 'Word not found' : 'Dictionary')} - Other Tongue`;
    await tick();
    // A new page takes the focus, but never out of the search field. After "Try again", the button
    // is gone, so the heading takes the focus that no control has.
    const focused = document.activeElement;
    const lost = !focused || focused === document.body;
    if (again ? lost : visit.how !== 'load' && focused?.id !== 'dictionary-search') {
      heading?.focus();
    }
  }

  onMount(() => void load());

  const first = untrack(() => retries);
  $effect(() => {
    if (retries === first) return;
    untrack(() => {
      if (phase === 'no-pack' || phase === 'error') void load(true);
    });
  });
</script>

{#if !beside}
  <button type="button" class="button link" data-focus="back" onclick={onback}>
    {fromResults ? 'Back to results' : 'Back to search'}
  </button>
{/if}

{#if phase === 'loading'}
  <h1 tabindex="-1">Dictionary</h1>
  <!-- The status region of the list says this. -->
  <p>{LOADING}</p>
{:else if word}
  <h1 class="headword" tabindex="-1" lang="te" bind:this={heading}>{word.script}</h1>
  <p class="roman" lang="te-Latn">{word.romanization_casual[0]}</p>
  {#if word.verification === 'agent-checked'}
    <p><span class="tag"><Icon name="alert" /> Unverified</span></p>
    <p class="muted">A native speaker has not checked this yet.</p>
  {/if}
  <ul class="meanings">
    <!-- Two meanings can have the same text, so the position is the key. -->
    {#each word.gloss_en ?? [] as meaning, at (at)}
      <li>{meaning}</li>
    {/each}
  </ul>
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
  <button type="button" class="button" onclick={onretry}>Try again</button>
{/if}
