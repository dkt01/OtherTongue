<!-- Shown on a tracing step until bead OtherTongue-6l7.163 adds its component to quiz-items.ts. -->
<script lang="ts">
  import type { QuizItemProps } from './quiz-items';

  let { step, readOnly }: QuizItemProps = $props();
</script>

{#if !readOnly && step.kind === 'tracing'}
  <p class="placeholder">Tracing is not ready yet. Choose "Done" to go on.</p>
{/if}
