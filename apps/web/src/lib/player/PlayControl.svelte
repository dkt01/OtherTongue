<!--
  One play button. It speaks with the device voice (playback.ts). It shows only when the device
  voice can speak; the step that holds it shows `VoiceNote` once, with the "Draft audio" label.
  While it speaks, the icon is a stop sign and a press stops it. The name does not change.

  The name follows ADR-0006 D12 rule 5: in a quiz, "Play audio, item N", which gives no answer away.
  An audio choice is "Play audio, choice N". An audio tile of a matching step is "Play audio, sound N".
  In a lesson step with both helpers off, the name is the Telugu word, and the meaning is the
  accessible description.
-->
<script lang="ts">
  import { onDestroy } from 'svelte';
  import { getDeviceVoice } from './device-voice.svelte';
  import Icon from './Icon.svelte';
  import type { ItemView } from './items';
  import { getLetterNaming } from './letter-names';
  import { createPlayPress } from './play-press';
  import { playItem } from './playback';
  import { createPressGuard, ignoreKeyRepeat } from './press';
  import { DRAFT_AUDIO_ID, SILENT_MODE_ID } from './messages';
  import { SLOW_RATE } from './speech';
  import { isIosDevice } from './voice';

  let {
    item,
    hint = '',
    quiz,
    choice,
    named,
    describedBy,
    onplayed,
    onfail,
  }: {
    /** In a lesson step: the word in the name, with `hint` (romanization or meaning) after it. */
    item?: ItemView;
    hint?: string;
    /** In a quiz: the step number and the item to speak. */
    quiz?: { number: number; item: ItemView };
    /** An audio choice, or an audio tile of a matching step: its item and its number in the list. */
    choice?: { number: number; item: ItemView; noun?: 'sound' };
    /** In the list of letter names: the name is "Play" and the names, with no Telugu text. */
    named?: { item: ItemView; names: string };
    /** Replaces the IDs of the "Draft audio" label, for a button outside a `VoiceNote`. */
    describedBy?: string;
    /** The audio played to its end. */
    onplayed?: () => void;
    onfail: () => void;
  } = $props();

  const voice = getDeviceVoice();
  const naming = getLetterNaming();
  /** A control that shows the glyph also shows its names (WCAG 2.5.3). */
  const names = $derived(item ? naming(item.script) : null);
  const describe = $derived(!!item && !hint && !!item.meaning);
  const descriptionId = $props.id();
  const labels = isIosDevice(navigator) ? `${DRAFT_AUDIO_ID} ${SILENT_MODE_ID}` : DRAFT_AUDIO_ID;

  /** A double tap or a held key must not start the audio and stop it at once. */
  const accept = createPressGuard();
  let playing = $state(false);
  const player = createPlayPress(
    () =>
      playItem((item ?? choice?.item ?? named?.item ?? quiz?.item)!, voice.slow ? SLOW_RATE : 1),
    {
      played: () => onplayed?.(),
      failed: () => onfail(),
      playing: (value) => (playing = value),
    },
  );
  onDestroy(() => player.destroy());

  function press(event: MouseEvent) {
    if (!accept('play', event.detail)) return;
    if (!voice.ask(event.currentTarget as HTMLElement)) player.press();
  }
</script>

{#if voice.available}
  <button
    type="button"
    class="btn play"
    aria-describedby={describedBy ?? (describe ? `${descriptionId} ${labels}` : labels)}
    data-playing={playing || undefined}
    onkeydown={ignoreKeyRepeat}
    onclick={press}
  >
    <Icon name={playing ? 'stop' : 'speaker'} />
    {#if item}
      <span>
        Play <span lang="te">{item.script}</span>
        {#if names}<span lang="en">{names}</span>{/if}
        {hint ? `(${hint})` : ''}
      </span>
    {:else if named}
      <span>Play <span lang="en">{named.names}</span></span>
    {:else if choice}
      <!-- The short text fits beside the choice. The name still starts with it (WCAG 2.5.3). -->
      <span>
        Play<span class="visually-hidden">
          audio, {choice.noun ?? 'choice'}
          {choice.number}
        </span>
      </span>
    {:else}
      Play audio, item {quiz?.number}
    {/if}
  </button>
  {#if item && describe}
    <!-- `hidden`: only the description reads it, not the page. -->
    <span id={descriptionId} hidden>{item.meaning}</span>
  {/if}
{/if}
