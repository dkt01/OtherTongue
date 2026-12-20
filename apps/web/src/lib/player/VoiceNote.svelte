<!--
  The "Slow" switch and the audio labels for one group of play buttons (ADR-0012 section 5, rules 5
  and 6; ADR-0006 D10 rule 6; design option C). "Draft audio" is for the device voice only. Only
  approved lesson clips ship, so a clip label says only who speaks. The `aria-describedby` of a play
  button can name the label of its kind.
-->
<script lang="ts">
  import { getDeviceVoice } from './device-voice.svelte';
  import Icon from './Icon.svelte';
  import type { ItemView } from './items';
  import {
    DRAFT_AUDIO,
    DRAFT_AUDIO_ID,
    RECORDED_VOICE,
    RECORDED_VOICE_ID,
    SILENT_MODE_ADVICE,
    SILENT_MODE_ID,
    SYNTHETIC_VOICE,
    SYNTHETIC_VOICE_ID,
    VOICE_KIND,
  } from './messages';
  import { isIosDevice } from './voice';

  /** The items of the play buttons of this step. */
  let { items }: { items: ItemView[] } = $props();

  const voice = getDeviceVoice();
  const ios = isIosDevice(navigator);
  const shown = $derived(items.filter((item) => voice.canPlay(item)));
</script>

{#if shown.length > 0}
  <div class="voice-note">
    <button type="button" class="chip" aria-pressed={voice.slow} onclick={voice.toggleSlow}>
      <Icon name={voice.slow ? 'check' : 'cross'} />
      Slow, 0.75×
    </button>
    {#if shown.some((item) => item.clip?.synthetic === true)}
      <p id={SYNTHETIC_VOICE_ID} class="muted">{SYNTHETIC_VOICE}</p>
    {/if}
    {#if shown.some((item) => item.clip?.synthetic === false)}
      <p id={RECORDED_VOICE_ID} class="muted">{RECORDED_VOICE}</p>
    {/if}
    {#if shown.some((item) => !item.clip)}
      <p id={DRAFT_AUDIO_ID}><span class="tag">{DRAFT_AUDIO}</span> {VOICE_KIND}</p>
      {#if ios}
        <p id={SILENT_MODE_ID} class="silent-mode">{SILENT_MODE_ADVICE}</p>
      {/if}
    {/if}
  </div>
{/if}
