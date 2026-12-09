<!-- Asks before the learner leaves. A native modal dialog traps focus and returns it on close. -->
<script lang="ts">
  let {
    open,
    unsaved,
    onstay,
    onleave,
  }: {
    open: boolean;
    /** Some progress is not saved yet. */
    unsaved: boolean;
    onstay: () => void;
    onleave: () => void;
  } = $props();

  let dialog: HTMLDialogElement;

  $effect(() => {
    if (open && !dialog.open) dialog.showModal();
    else if (!open && dialog.open) dialog.close();
  });
</script>

<dialog
  bind:this={dialog}
  aria-labelledby="leave-title"
  aria-describedby="leave-text"
  oncancel={(event) => {
    event.preventDefault();
    onstay();
  }}
  onclose={() => {
    // A browser can close the dialog on a second Escape without a `cancel` event.
    if (open) onstay();
  }}
>
  <h2 id="leave-title">Leave this lesson?</h2>
  <div id="leave-text">
    <p>Your place in the lesson is not saved. Next time, the lesson starts again at step 1.</p>
    {#if unsaved}
      <p><strong>Some of your progress is not saved. If you leave, it can be lost.</strong></p>
    {/if}
  </div>
  <button type="button" class="btn primary wide" onclick={onstay}>Keep learning</button>
  <button type="button" class="btn wide" onclick={onleave}>Leave lesson</button>
</dialog>
