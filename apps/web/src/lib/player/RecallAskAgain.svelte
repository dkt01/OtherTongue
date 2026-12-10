<!--
  The feedback for an ambiguous answer. The typed spelling belongs to another word of this lesson
  (`siblings`). With `inTarget`, it also belongs to the target or to a word that the step accepts,
  so the text does not say which. The answer has no score, and the learner types again. The text
  shows the Telugu word of this step (keyboard.md 6.4, rule 8).
-->
<script lang="ts">
  import type { Items } from './items';

  let {
    items,
    target,
    siblings,
    inTarget,
  }: { items: Items; target: string; siblings: string[]; inTarget: boolean } = $props();
</script>

{#if inTarget}
  <p>That spelling fits more than one word.</p>
{:else}
  <p>
    That spelling is another word:
    {#each siblings as ref, i (ref)}
      {@const other = items.item(ref)}
      {#if i > 0},
      {/if}<span lang="te">{other.script}</span>
      {#if other.meaning}({other.meaning}){/if}{/each}.
  </p>
{/if}
<p>The word for this step is <span lang="te">{items.item(target).script}</span>.</p>
<p>Type a different spelling, or use Telugu letters. A second answer like this counts as a hint.</p>
