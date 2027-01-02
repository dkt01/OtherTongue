<!--
  The page of one culture note (docs/specs/festivals.md section 8, rules 4, 5 and 10;
  docs/design-standard/components/content.md, "Culture note"). Each part from "What it is" to
  "Read it again" has an `h2`. The page does not follow the helper switches: as the dictionary
  entry, it always shows the romanization and the English (dictionary.md, decision H13).
-->
<script lang="ts">
  import { onMount } from 'svelte';
  import type { Playable } from '../dictionary/entry';
  import { entryPath, notePath } from '../dictionary/view';
  import { draw } from '../festival/drawing';
  import { loadSkin } from '../festival/skins';
  import { LANGUAGE } from '../packs/id';
  import PathIcon from '../path/PathIcon.svelte';
  import { plainClick } from '../path/plain-click';
  import { CULTURE_PATH, SETTINGS_PATH } from '../path/routes';
  import Icon from '../player/Icon.svelte';
  import {
    aboutOther,
    AUDIO_FAILED,
    NO_AUDIO,
    READ_AGAIN,
    TURN_OFF,
    TURN_ON,
    WORDS_HINT,
    type NoteView,
  } from './view';

  let {
    note,
    back,
    onback,
    onlist,
    onword,
    onnote,
    onsettings,
  }: {
    note: NoteView;
    /** The text of the way back. */
    back: string;
    onback: () => void;
    /** "All culture notes". */
    onlist: () => void;
    /** A word for the festival opens its page in the dictionary. */
    onword: (lexemeId: string) => void;
    /** The culture note of the festival of the day. */
    onnote: (festivalId: string) => void;
    onsettings: () => void;
  } = $props();

  /** The tag of a romanization. No component holds a fixed language (spec section 11, rule 7). */
  const LATIN = `${LANGUAGE}-Latn`;

  // The audio code loads on demand, only for a note that has a clip. It is in the precache.
  let audio = $state.raw<{
    Clip: typeof import('../dictionary/ClipButton.svelte').default;
    Slow: typeof import('../dictionary/SlowSwitch.svelte').default;
  } | null>(null);
  /** True if the audio code did not load: each greeting then says that it has no audio here. */
  let audioLost = $state(false);
  /**
   * The drawing file of the skin of this festival. Its slot is in the page from the start, so no
   * part moves when the file comes. If the file does not load, the slot stays empty.
   */
  let drawing = $state<string>();

  onMount(() => {
    if (note.drawing)
      loadSkin(LANGUAGE, note.drawing).then(
        (file) => (drawing = file),
        (error: unknown) => console.warn('culture: cannot load the drawing', error),
      );
    if (!note.hasClip) return;
    Promise.all([
      import('../dictionary/ClipButton.svelte'),
      import('../dictionary/SlowSwitch.svelte'),
    ]).then(
      ([clip, slow]) => (audio = { Clip: clip.default, Slow: slow.default }),
      (error: unknown) => {
        console.warn('audio', error);
        audioLost = true;
      },
    );
  });
</script>

{#snippet unverifiedTag()}
  <span class="tag"><Icon name="alert" /> Unverified</span>
{/snippet}

<!-- The audio of a greeting has the rules of an example of an entry (dictionary.md 11.2). -->
{#snippet play(item: Playable)}
  {#if item.clip && audio}
    <audio.Clip {item} />
  {:else if !item.clip || audioLost}
    <p class="muted legend noclip">{item.clip ? AUDIO_FAILED : NO_AUDIO}</p>
  {/if}
{/snippet}

<div class="entry-page note">
  <button type="button" class="button quiet" onclick={onback}>
    <PathIcon name="back" />{back}
  </button>
  <div class="note-head">
    {#if note.drawing}
      <!-- The slot of the drawing `f-motif-tile`. A festival skin gives the drawing and its colors
           to this box (spec section 10). It is a decoration: it has no name and takes no input. -->
      <span class="drawing" data-festival={note.drawing} aria-hidden="true">
        {#if drawing}<svg focusable="false" {@attach draw(drawing, 'tile')}></svg>{/if}
      </span>
    {/if}
    <div class="note-name">
      <p class="kicker">Culture note · Festival · {note.when}</p>
      <h1 tabindex="-1">{note.nameEn}</h1>
      {#if note.script}
        <p class="script" lang={LANGUAGE}>{note.script}</p>
        <p class="roman" lang={LATIN}>{note.romanization}</p>
      {/if}
    </div>
  </div>
  {#if note.unverified}
    <p>{@render unverifiedTag()}</p>
    <p class="muted">{note.unverified}</p>
  {/if}

  <section>
    <h2>What it is</h2>
    <!-- Two paragraphs can have the same text, so the position is the key. -->
    {#each note.paragraphs as paragraph, at (at)}
      <p class="text">{paragraph}</p>
    {/each}
  </section>

  {#if note.greetings.length > 0}
    <section>
      <h2>What people say</h2>
      <ul class="sayings">
        {#each note.greetings as greeting (greeting.id)}
          <li class="saying">
            <p class="mid" lang={LANGUAGE}>{greeting.script}</p>
            <p class="roman" lang={LATIN}>{greeting.romanization}</p>
            <p class="muted">{greeting.translation}</p>
            {#if greeting.unverified}
              <p>{@render unverifiedTag()}</p>
            {/if}
            {@render play(greeting)}
          </li>
        {/each}
      </ul>
      {#if note.hasClip && audio}
        <p><audio.Slow /></p>
      {/if}
    </section>
  {/if}

  {#if note.words.length > 0}
    <section>
      <h2>Words for the festival</h2>
      <ul class="results">
        {#each note.words as word (word.id)}
          <li>
            <a
              class="result"
              data-focus="word-{word.id}"
              href={entryPath(word.id)}
              onclick={plainClick(() => onword(word.id))}
            >
              <span class="grow">
                <span class="mid" lang={LANGUAGE}>{word.script}</span>
                <span class="line">
                  <span class="roman" lang={LATIN}>{word.romanization}</span>
                  <span class="muted">{word.gloss}</span>
                </span>
                {#if word.unverified}
                  <span>{@render unverifiedTag()}</span>
                {/if}
              </span>
              <Icon name="next" />
            </a>
          </li>
        {/each}
      </ul>
      <p class="muted legend">{WORDS_HINT}</p>
    </section>
  {/if}

  {#if note.why}
    <section>
      <h2>Why the app looks different</h2>
      <p class="text">{note.why.text}</p>
      {#if note.why.other}
        {@const other = note.why.other}
        <p>
          <a
            class="button link"
            href={notePath(other.id)}
            data-focus="other-{other.id}"
            onclick={plainClick(() => onnote(other.id))}
          >
            {aboutOther(other.nameEn)}
          </a>
        </p>
      {/if}
      <p>
        <a
          class="button link"
          href={SETTINGS_PATH}
          data-focus="settings"
          onclick={plainClick(onsettings)}
        >
          {note.why.off ? TURN_ON : TURN_OFF}
        </a>
      </p>
    </section>
  {/if}

  <section>
    <h2>Read it again</h2>
    <p class="text">{READ_AGAIN}</p>
    <p>
      <a class="button" href={CULTURE_PATH} onclick={plainClick(onlist)}> All culture notes </a>
    </p>
  </section>
</div>
