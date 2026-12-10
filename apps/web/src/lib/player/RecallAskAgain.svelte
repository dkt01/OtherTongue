<!--
  A typed spelling that fits the word of another step too, or only that word. It has no score, and
  the learner types again. It shows the Telugu word of this step (keyboard.md 6.4, rule 8).
  `inTarget` can also mean a word that the step accepts, so the text does not name which.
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
      {#if other.meaning}({other.meaning}){/if}
    {/each}
  </p>
{/if}
<p>The word here is <span lang="te">{items.item(target).script}</span>.</p>
<p>Type it again, or use Telugu letters.</p>
