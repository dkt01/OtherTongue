<!--
  The answer pane of a tracing step: the guide letter as text, with a canvas over it. The step is
  not scored, so no stroke goes to the player. An earlier step shows the guide only.
-->
<script lang="ts">
  import { fitWord } from './fit-word';
  import type { QuizItemProps } from './quiz-items';
  import { tracePad } from './tracing';

  let { step, items, earlier }: QuizItemProps = $props();
</script>

{#if step.kind === 'tracing'}
  <div class="trace">
    <span class="guide" lang="te" use:fitWord>{items.item(step.quiz.target).script}</span>
    <!-- The test is `earlier`, not `readOnly`: `readOnly` is also true on the current tracing step,
      because the step takes no answer. -->
    {#if !earlier}<canvas aria-hidden="true" use:tracePad></canvas>{/if}
  </div>
{/if}
