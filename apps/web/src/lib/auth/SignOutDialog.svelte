<!--
  Asks before a sign-out deletes unsynced events (ADR-0002 "Shared devices and sign-out"). A
  native modal dialog traps the focus and returns it. The focus starts on "Cancel".
-->
<script lang="ts">
  import { onMount } from 'svelte';
  import type { signOutQuestion } from './sign-out-text';

  let {
    question,
    oncancel,
    onconfirm,
  }: {
    question: ReturnType<typeof signOutQuestion>;
    oncancel: () => void;
    onconfirm: () => void;
  } = $props();

  let dialog: HTMLDialogElement;
  let cancel: HTMLButtonElement;

  onMount(() => {
    dialog.showModal();
    // Not the text above it, which can take the focus because it scrolls.
    cancel.focus();
  });
</script>

<dialog
  bind:this={dialog}
  aria-labelledby="sign-out-title"
  aria-describedby="sign-out-text"
  onclose={oncancel}
>
  <!-- With large text, only this part scrolls, so the warning starts at its top. -->
  <!-- svelte-ignore a11y_no_noninteractive_tabindex (the keyboard must be able to scroll it) -->
  <div class="dialog-text" role="group" aria-labelledby="sign-out-title" tabindex="0">
    <h2 id="sign-out-title">{question.title}</h2>
    <div id="sign-out-text">
      <p>{question.lose}</p>
      <p>{question.keep}</p>
    </div>
  </div>
  <div class="actions">
    <button type="button" class="button primary" bind:this={cancel} onclick={() => dialog.close()}>
      Cancel
    </button>
    <button type="button" class="button danger" onclick={onconfirm}>{question.confirm}</button>
  </div>
</dialog>
