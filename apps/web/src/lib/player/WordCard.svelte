<!--
  One word of a "New words" step, as the large word card of the design standard (chapter 7, "Word
  card"): large script, then the helpers, then audio. The word is text, not a control: the Tab key
  does not stop on it (`tabindex="-1"`). Only the step screen gives it the focus, after "Next word"
  or "Back" when no bar is pinned.
-->
<script lang="ts">
  import { tick } from 'svelte';
  import type { RomanizationDisplay } from '../lesson/types';
  import { fitWord } from './fit-word';
  import type { ItemView } from './items';
  import LessonExamples from './LessonExamples.svelte';
  import { getLetterNaming } from './letter-names';
  import { AUDIO_FAILED, NO_AUDIO } from './messages';
  import PlayControl from './PlayControl.svelte';
  import type { Sound } from './session';
  import VoiceNote from './VoiceNote.svelte';
  import { showsMeaning, showsRomanization } from './word-pager';

  let {
    item,
    display,
    romanization,
    english,
    sayAloud,
    sound,
    fonts = [],
  }: {
    item: ItemView;
    /** The `romanization` field of the step (ADR-0010 section 3, rule 9). */
    display: RomanizationDisplay;
    /** The "Romanization" switch. */
    romanization: boolean;
    english: boolean;
    sayAloud: boolean;
    sound: Sound;
    /** The `fonts` of the step: real-world fonts for more examples of the word. */
    fonts?: readonly string[];
  } = $props();

  const naming = getLetterNaming();
  const names = $derived(naming(item.script));
  let revealed = $state(false);
  /** The number of failed presses. Each one is announced. */
  let failures = $state(0);
  let romanizationLine = $state<HTMLElement>();
  const shown = $derived(revealed || showsRomanization(display, romanization));
  const showMeaning = $derived(showsMeaning(item, english));
  const hint = $derived(shown ? item.romanization : showMeaning ? item.meaning : '');

  /** The pressed button goes away, so the focus moves to the text that it showed. */
  async function reveal() {
    revealed = true;
    await tick();
    romanizationLine?.focus();
  }
</script>

<div class="word">
  <p class="huge" lang="te" tabindex="-1" data-word use:fitWord>{item.script}</p>
  {#if names}<p><span class="names" lang="en">{names}</span></p>{/if}
  {#if shown}
    <p class="rom" tabindex="-1" bind:this={romanizationLine}>
      <span lang="te-Latn">{item.romanization}</span>
      {#if item.akshara && item.iso !== item.romanization}
        <span class="muted">(ISO 15919: <span lang="te-Latn">{item.iso}</span>)</span>
      {/if}
    </p>
  {:else if display === 'hide'}
    <!-- `hide` has no inline control: the reveal is in the step menu. -->
    <details class="menu">
      <summary>More</summary>
      <button type="button" class="btn link" onclick={reveal}>Show romanization</button>
    </details>
  {:else}
    <button type="button" class="btn link" onclick={reveal}>Show romanization</button>
  {/if}
  {#if showMeaning}<p class="meaning">{item.meaning}</p>{/if}
  {#if sound.on}
    {#if sound.voice || item.clip}
      <PlayControl {item} {hint} onplayed={() => (failures = 0)} onfail={() => (failures += 1)} />
      <VoiceNote items={[item]} />
    {:else}
      <p class="muted">{NO_AUDIO}</p>
    {/if}
    <p role="status">
      {#if failures > 0}
        {#key failures}<span>{AUDIO_FAILED}</span>{/key}
      {/if}
    </p>
  {/if}
  <LessonExamples script={item.script} {fonts} />
</div>
{#if sayAloud}<p class="muted">Say it aloud.</p>{/if}
