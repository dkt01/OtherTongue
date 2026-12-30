<!--
  The state of one answer or comment: words and an icon, never color alone. "Try again" goes with
  the send, so the line takes the focus first.
-->
<script lang="ts">
  import Icon from '../player/Icon.svelte';
  import type { Note } from './status';

  let { note, name, onretry }: { note: Note; name: string; onretry: () => void } = $props();

  let line: HTMLElement;

  function retry() {
    line.focus();
    onretry();
  }
</script>

<div class="send" class:bad={note.tone === 'bad'}>
  <p tabindex="-1" bind:this={line}>
    {#if note.tone !== 'wait'}<Icon name={note.tone === 'ok' ? 'check' : 'alert'} />{/if}
    {note.text}
  </p>
  {#if note.retry}
    <button type="button" class="button" aria-label="Try again: {name}" onclick={retry}>
      Try again
    </button>
  {/if}
</div>

<style>
  .send {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem;
  }
  p {
    margin: 0.25rem 0;
    font-size: 0.95rem;
  }
  .bad p {
    color: var(--c-color-wrong-text);
    font-weight: 600;
  }
</style>
