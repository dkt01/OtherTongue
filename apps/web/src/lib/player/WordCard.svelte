<!-- One word of a "New words" step: large script, then the helpers, then audio. -->
<script lang="ts">
  import type { RomanizationDisplay } from '../lesson/types';
  import type { ItemView } from './items';
  import { AUDIO_FAILED, NO_AUDIO } from './messages';
  import PlayControl from './PlayControl.svelte';
  import type { Sound } from './session';

  let {
    item,
    display,
    romanization,
    english,
    sayAloud,
    sound,
  }: {
    item: ItemView;
    /** The `romanization` field of the step (ADR-0010 section 3, rule 9). */
    display: RomanizationDisplay;
    /** The "Romanization" switch. */
    romanization: boolean;
    english: boolean;
    sayAloud: boolean;
    sound: Sound;
  } = $props();

  let revealed = $state(false);
  let failed = $state(false);
  const shown = $derived(revealed || (romanization && display === 'show'));
  const hint = $derived(shown ? item.romanization : english ? item.meaning : '');
</script>

<div class="word">
  <p class="huge" lang="te">{item.script}</p>
  {#if shown}
    <p class="rom">
      <span lang="te-Latn">{item.romanization}</span>
      {#if item.akshara && item.iso !== item.romanization}
        <span class="muted">(ISO 15919: <span lang="te-Latn">{item.iso}</span>)</span>
      {/if}
    </p>
  {:else if display === 'hide'}
    <!-- `hide` has no inline control: the reveal is in the step menu. -->
    <details class="menu">
      <summary>More</summary>
      <button type="button" class="btn link" onclick={() => (revealed = true)}>
        Show romanization
      </button>
    </details>
  {:else}
    <button type="button" class="btn link" onclick={() => (revealed = true)}>
      Show romanization
    </button>
  {/if}
  {#if english}<p>{item.meaning}</p>{/if}
  {#if sound.on}
    {#if sound.voice}
      <PlayControl {item} {hint} onfail={() => (failed = true)} />
    {:else}
      <p class="muted">{NO_AUDIO}</p>
    {/if}
    <p role="status">{failed ? AUDIO_FAILED : ''}</p>
  {/if}
  {#if sayAloud}<p class="muted">Say it aloud.</p>{/if}
</div>
