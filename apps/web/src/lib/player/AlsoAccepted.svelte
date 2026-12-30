<!--
  The casual romanizations of the target after the first one, in the result of a recall step with no
  right answer. A typing step takes no romanized answer, so it lists none.
-->
<script lang="ts">
  import type { StepState } from '../lesson/types';
  import type { Items } from './items';

  let { step, items }: { step: Extract<StepState, { kind: 'recall' }>; items: Items } = $props();

  const others = $derived(
    step.quiz.type === 'typing' ? [] : items.item(step.quiz.target).otherRomanizations,
  );
</script>

{#if others.length > 0}
  <p>Also accepted: <span lang="te-Latn">{others.join(', ')}</span>.</p>
{/if}
