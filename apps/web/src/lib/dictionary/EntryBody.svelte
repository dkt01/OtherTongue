<!--
  The body of the entry page after the headword (spec dictionary.md section 11 and design option A,
  screens 5 to 7): the romanizations, audio, meanings, forms, examples and synonyms. It shows no
  link to a reference tool, because no tool exists yet (spec section 11.4, rule 4). It shows no
  sources (spec section 11.5).
-->
<script lang="ts">
  import { onMount } from 'svelte';
  import { plainClick } from '../path/plain-click';
  import Icon from '../player/Icon.svelte';
  import type { Dictionary, Word } from './data';
  import {
    AUDIO_FAILED,
    entryView,
    NO_AUDIO,
    unverified as isUnverified,
    type Playable,
  } from './entry';
  import { entryPath, FROM_ENTRY, NOTE_FROM, notePath, OPENED_NOTE } from './view';

  let {
    dictionary,
    word,
    onopen,
  }: {
    dictionary: Dictionary;
    word: Word;
    /** To another dictionary page. `state` marks its history entry with this page. */
    onopen: (path: string, state: object) => void;
  } = $props();

  /** A synonym link. "Back" returns to the word that the learner came from. */
  const openSynonym = (id: string) => onopen(entryPath(id), { [FROM_ENTRY]: true });

  /**
   * The link to the culture note of the festival that has this word as its name. "Back" returns
   * to the word and to that link: the history entry of the word keeps a mark for it.
   */
  function openNote(festivalId: string) {
    history.replaceState({ ...history.state, [OPENED_NOTE]: true }, '');
    onopen(notePath(festivalId), { [NOTE_FROM]: 'word' });
  }

  const view = $derived(entryView(dictionary, word));
  const unverified = $derived(isUnverified(word));

  // The audio code loads on demand, only for a page that has a clip. It is in the precache.
  let audio = $state.raw<{
    Clip: typeof import('./ClipButton.svelte').default;
    Slow: typeof import('./SlowSwitch.svelte').default;
  } | null>(null);
  /** True if the audio code did not load: each item then says that it has no audio here. */
  let audioLost = $state(false);
  let showIso = $state(false);

  onMount(() => {
    // The mark of `openNote` is for one return to this page. DictionaryEntry reads it in this
    // task, after this mount, to put the focus on the link. Then the mark goes, so that a later
    // return from another page puts the focus on the heading.
    if (history.state?.[OPENED_NOTE])
      setTimeout(() => history.replaceState({ ...history.state, [OPENED_NOTE]: false }, ''));
    if (!view.hasClip) return;
    Promise.all([import('./ClipButton.svelte'), import('./SlowSwitch.svelte')]).then(
      ([clip, slow]) => (audio = { Clip: clip.default, Slow: slow.default }),
      (error: unknown) => {
        console.warn('dictionary: the audio code did not load', error);
        audioLost = true;
      },
    );
  });
</script>

{#snippet play(item: Playable)}
  {#if !item.clip}
    <p class="muted legend noclip">{NO_AUDIO}</p>
  {:else if audio}
    <audio.Clip {item} />
  {:else if audioLost}
    <p class="muted legend noclip">{AUDIO_FAILED}</p>
  {/if}
{/snippet}

{#snippet telugu(script: string)}
  <span lang="te">{script}</span>
{/snippet}

{#if unverified}
  <p><span class="tag"><Icon name="alert" /> Unverified</span></p>
  <p class="muted">A native speaker has not checked this yet.</p>
{/if}
{#if view.also.length > 0}
  <p class="muted legend">
    Also written:
    {#each view.also as spelling, at (at)}
      {at > 0 ? ', ' : ''}<span lang={spelling.script ? 'te' : 'te-Latn'}>{spelling.text}</span>
    {/each}
  </p>
{/if}
{@render play(view)}
{#if view.hasClip && audio}
  <p><audio.Slow /></p>
{/if}
{#if view.facts}<p class="muted legend facts">{view.facts}</p>{/if}
{#if view.regions}<p class="muted legend">Used in: {view.regions}</p>{/if}
{#if view.regionNotes}<p class="muted legend">{view.regionNotes}</p>{/if}
<button
  type="button"
  class="button link iso"
  aria-expanded={showIso}
  aria-controls="entry-iso"
  onclick={() => (showIso = !showIso)}
>
  {showIso ? 'Hide' : 'Show'} ISO 15919
</button>
<p id="entry-iso" lang="te-Latn" hidden={!showIso}>{view.iso}</p>

<section>
  <h2>Meaning</h2>
  <ol class="meanings">
    <!-- Two meanings can have the same text, so the position is the key. -->
    {#each view.meanings as meaning, at (at)}
      <li>{meaning}</li>
    {/each}
  </ol>
</section>

{#if view.festival}
  {@const festival = view.festival}
  <!-- A learner who searches for the name of a festival finds its note (festivals.md 8.8). -->
  <section>
    <h2>Culture note</h2>
    <p>
      <a
        class="button"
        data-focus="culture-note"
        href={notePath(festival.id)}
        onclick={plainClick(() => openNote(festival.id))}
      >
        Read about {festival.nameEn}
      </a>
    </p>
  </section>
{/if}

{#if view.forms.length > 0}
  <section>
    <h2>Forms</h2>
    <ul class="entry-list">
      {#each view.forms as form (form.id)}
        <li>
          <span class="kind">{form.kind}</span>
          <span lang="te" class="mid">{form.script}</span>
          <span class="line">
            <span lang="te-Latn" class="roman">{form.romanization}</span>
            {#if form.meaning}<span class="muted">{form.meaning}</span>{/if}
            {#if form.register}<span class="muted">{form.register}</span>{/if}
          </span>
          {@render play(form)}
        </li>
      {/each}
    </ul>
  </section>
{/if}

{#if view.examples.length > 0}
  <section>
    <h2>Examples</h2>
    <ul class="entry-list">
      {#each view.examples as example (example.id)}
        <li>
          {@render telugu(example.script)}
          <span class="line"><span lang="te-Latn" class="roman">{example.romanization}</span></span>
          <span>{example.translation}</span>
          {#if example.literal}<span class="muted">Literally: {example.literal}</span>{/if}
          {#if example.unverified}
            <span><span class="tag"><Icon name="alert" /> Unverified</span></span>
          {/if}
          {@render play(example)}
        </li>
      {/each}
    </ul>
  </section>
{/if}

{#if view.synonyms.length > 0}
  <section>
    <h2>Synonyms</h2>
    <ul class="results">
      {#each view.synonyms as synonym (synonym.id)}
        <li>
          <a
            class="result"
            href={entryPath(synonym.id)}
            onclick={plainClick(() => openSynonym(synonym.id))}
          >
            <span class="grow">
              <span lang="te" class="mid">{synonym.script}</span>
              <span class="line">
                <span lang="te-Latn" class="roman">{synonym.romanization}</span>
                <span class="muted">{synonym.gloss}</span>
              </span>
            </span>
            <Icon name="next" />
          </a>
        </li>
      {/each}
    </ul>
  </section>
{/if}
