<!--
  "Did you hear Telugu?" (ADR-0006 D9, rule 3; design option C, screen 2). It opens on the first
  press of a play button. The focus moves to the question. The player moves it back after the
  answer. Escape closes it with no answer, so the next press asks again. If the test word does
  not play, "Close" does the same for a learner with no keyboard.
-->
<script lang="ts">
  import type { VoiceCheck } from '../settings/definitions';
  import Icon from './Icon.svelte';
  import {
    AUDIO_FAILED,
    DRAFT_AUDIO,
    SILENT_MODE_ADVICE,
    SILENT_MODE_DIALOG_ID,
    VOICE_KIND,
  } from './messages';
  import { isIosDevice } from './voice';

  let {
    open,
    failed,
    onplay,
    onanswer,
    onclose,
  }: {
    open: boolean;
    /** The test word did not play. */
    failed: boolean;
    onplay: () => void;
    onanswer: (answer: VoiceCheck['answer']) => void;
    onclose: () => void;
  } = $props();

  const ios = isIosDevice(navigator);
  let dialog: HTMLDialogElement;
  let question: HTMLElement;

  $effect(() => {
    if (open && !dialog.open) {
      dialog.showModal();
      question.focus();
    } else if (!open && dialog.open) dialog.close();
  });
</script>

<dialog
  bind:this={dialog}
  aria-labelledby="voice-check-title"
  oncancel={(event) => {
    event.preventDefault();
    onclose();
  }}
  onclose={() => {
    // A browser can close the dialog on a second Escape without a `cancel` event.
    if (open) onclose();
  }}
>
  <h2 id="voice-check-title">Check the sound</h2>
  <p id="voice-check-label"><span class="tag">{DRAFT_AUDIO}</span> {VOICE_KIND}</p>
  <button
    type="button"
    class="btn play wide"
    aria-describedby={ios ? `voice-check-label ${SILENT_MODE_DIALOG_ID}` : 'voice-check-label'}
    onclick={onplay}
  >
    <Icon name="speaker" />
    Play a test word
  </button>
  {#if ios}
    <p id={SILENT_MODE_DIALOG_ID}>{SILENT_MODE_ADVICE}</p>
  {/if}
  <p role="status">{failed ? AUDIO_FAILED : ''}</p>
  <p tabindex="-1" bind:this={question} aria-describedby="voice-check-replay voice-check-help">
    <strong>Did you hear Telugu?</strong>
  </p>
  <p class="muted" id="voice-check-replay">To hear the word again, press “Play a test word”.</p>
  <button type="button" class="btn primary wide" onclick={() => onanswer('yes')}>
    Yes, continue
  </button>
  <button type="button" class="btn wide" onclick={() => onanswer('no')}>
    No, that was not Telugu
  </button>
  <button type="button" class="btn wide" onclick={() => onanswer('cannot-hear')}>
    I cannot hear audio
  </button>
  {#if failed}
    <button type="button" class="btn wide" onclick={onclose}>Close</button>
  {/if}
  <p class="muted" id="voice-check-help">
    If you press “I cannot hear audio”, the app turns sound steps off. Then each step with sound
    shows as a reading version, and the app does not score it. To turn sound on again, press “Sound”
    at the top of the lesson.
  </p>
</dialog>
