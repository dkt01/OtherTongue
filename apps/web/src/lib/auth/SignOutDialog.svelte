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

  onMount(() => dialog.showModal());
</script>

<dialog
  bind:this={dialog}
  aria-labelledby="sign-out-title"
  aria-describedby="sign-out-text"
  onclose={oncancel}
>
  <h2 id="sign-out-title">{question.title}</h2>
  <div id="sign-out-text">
    <p>{question.lose}</p>
    <p>{question.keep}</p>
  </div>
  <div class="actions">
    <!-- The first button gets the focus when the dialog opens. -->
    <button type="button" class="button primary" onclick={() => dialog.close()}>Cancel</button>
    <button type="button" class="button danger" onclick={onconfirm}>{question.confirm}</button>
  </div>
</dialog>
