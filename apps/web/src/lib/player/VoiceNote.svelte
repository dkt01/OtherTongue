<!--
  The "Slow" switch and the "Draft audio" label, once for each step that has play buttons
  (ADR-0012 section 5, rules 5 and 6; design option C). The label describes each play button.
-->
<script lang="ts">
  import { getDeviceVoice } from './device-voice.svelte';
  import Icon from './Icon.svelte';
  import {
    DRAFT_AUDIO,
    DRAFT_AUDIO_ID,
    SILENT_MODE_ADVICE,
    SILENT_MODE_ID,
    VOICE_KIND,
  } from './messages';
  import { isIosDevice } from './voice';

  const voice = getDeviceVoice();
  const ios = isIosDevice(navigator);
</script>

{#if voice.available}
  <div class="voice-note">
    <button type="button" class="chip" aria-pressed={voice.slow} onclick={voice.toggleSlow}>
      <Icon name={voice.slow ? 'check' : 'cross'} />
      Slow, 0.75×
    </button>
    <p id={DRAFT_AUDIO_ID}><span class="tag">{DRAFT_AUDIO}</span> {VOICE_KIND}</p>
    {#if ios}
      <p id={SILENT_MODE_ID} class="silent-mode">{SILENT_MODE_ADVICE}</p>
    {/if}
  </div>
{/if}
