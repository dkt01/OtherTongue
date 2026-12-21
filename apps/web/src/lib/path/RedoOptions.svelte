<!--
  The two redo actions of a done lesson (design/OtherTongue-6l7.32, option B, screens 6 and 7).
  "Start again from scratch" asks first, in a native modal dialog. The focus starts on "Cancel".
  Cancel and Escape return the focus to the button that opened the dialog.
-->
<script lang="ts">
  import '../auth/auth.css';
  import Icon from '../player/Icon.svelte';
  import type { CourseLesson } from './course';
  import { plainClick } from './plain-click';
  import { lessonPath } from './routes';

  let {
    lesson,
    onopen,
    onreset,
    ondone,
  }: {
    lesson: CourseLesson;
    onopen: (id: string) => void;
    /** Saves the reset. It rejects if the device cannot save it. */
    onreset: (lesson: CourseLesson) => Promise<void>;
    /** Called after the dialog closed on a saved reset. The page shows the result and the focus. */
    ondone: (lesson: CourseLesson) => void;
  } = $props();

  let dialog = $state<HTMLDialogElement>();
  let cancel = $state<HTMLButtonElement>();
  let again = $state<HTMLButtonElement>();
  let busy = $state(false);
  let failed = $state(false);
  let saved = false;

  function ask() {
    failed = false;
    saved = false;
    dialog!.showModal();
    // Not the text above it, which can take the focus because it scrolls.
    cancel!.focus();
  }

  async function confirm() {
    if (busy) return;
    busy = true;
    failed = false;
    try {
      await onreset(lesson);
      saved = true;
      dialog!.close();
      ondone(lesson);
    } catch (error) {
      console.warn('redo: cannot save the reset', error);
      failed = true;
    }
    busy = false;
  }
</script>

<div class="redo">
  <a
    class="button primary"
    data-focus="open"
    href={lessonPath(lesson.id)}
    aria-describedby="practice-note-{lesson.id}"
    onclick={plainClick(() => onopen(lesson.id))}
  >
    Practice again
  </a>
  <p class="sm muted" id="practice-note-{lesson.id}">
    Runs it again. <strong>Keeps</strong> your done mark, answers and review schedule.
  </p>
  <button
    type="button"
    class="button"
    data-focus="redo-reset"
    bind:this={again}
    aria-describedby="reset-note-{lesson.id}"
    onclick={ask}
  >
    Start again from scratch
  </button>
  <p class="sm muted" id="reset-note-{lesson.id}">
    Marks it not done. <strong>Keeps</strong> your answers and review schedule.
  </p>
</div>

<dialog
  bind:this={dialog}
  aria-labelledby="reset-title-{lesson.id}"
  aria-describedby="reset-text-{lesson.id}"
  oncancel={(event) => {
    if (busy) event.preventDefault();
  }}
  onclose={() => {
    if (!saved) again?.focus();
  }}
>
  <!-- svelte-ignore a11y_no_noninteractive_tabindex (the keyboard must be able to scroll it) -->
  <div class="dialog-text" role="group" tabindex="0">
    <h2 id="reset-title-{lesson.id}">Start this lesson again from scratch?</h2>
    <div id="reset-text-{lesson.id}">
      <p>
        "{lesson.title}" will show as <strong>not done</strong>, and its count of times done goes
        back to 0.
      </p>
      <p>
        <strong>You keep</strong> your answer history, your review schedule, your skill counts and all
        other lessons. Items from this lesson still come back for review.
      </p>
    </div>
    {#if failed}
      <p class="error" role="alert">
        <Icon name="alert" />Could not save this on your device. Try again.
      </p>
    {/if}
  </div>
  <div class="actions">
    <button
      type="button"
      class="button primary"
      bind:this={cancel}
      onclick={() => !busy && dialog!.close()}
    >
      Cancel
    </button>
    <button type="button" class="button danger" aria-disabled={busy} onclick={() => void confirm()}>
      Start again from scratch
    </button>
  </div>
</dialog>
