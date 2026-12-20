<!-- A tracing step until it has its own component in quiz-items.ts. The other types have one. -->
<script lang="ts">
  import type { QuizItemProps } from './quiz-items';

  let { step, readOnly }: QuizItemProps = $props();
</script>

{#if !readOnly && step.kind === 'tracing'}
  <p class="placeholder">Tracing is not ready yet. Choose "Done" to go on.</p>
{/if}
