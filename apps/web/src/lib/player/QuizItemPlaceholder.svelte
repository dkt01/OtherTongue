<!-- Stands in until the bead for this quiz type adds its component to quiz-items.ts. -->
<script lang="ts">
  import type { QuizItemProps } from './quiz-items';

  let { step, readOnly }: QuizItemProps = $props();
</script>

{#if !readOnly}
  <p class="placeholder">
    {#if step.kind === 'tracing'}
      Tracing is not ready yet. Choose "Done" to go on.
    {:else}
      The answer controls for this quiz are not ready yet. Choose "Show answer" to go on.
    {/if}
  </p>
{/if}
