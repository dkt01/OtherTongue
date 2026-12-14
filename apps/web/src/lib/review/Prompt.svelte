<!--
  The question of one part, inside the legend of its answer control: the question cells, and "Why
  we ask" when the row has a reason.
-->
<script lang="ts">
  import type { ReviewItem } from '../api/client';
  import { promptOf } from './cards';
  import RichText from './RichText.svelte';

  let { item }: { item: ReviewItem } = $props();

  const prompt = $derived(promptOf(item.question));
</script>

<legend>
  {#each prompt.others as cell (cell.header)}
    <span class="cell">
      <span class="muted">{cell.header}:</span>
      <RichText text={cell.text} />
    </span>
  {/each}
  <h3><RichText text={prompt.main} /></h3>
  {#if item.reason}
    <span class="cell reason"><strong>Why we ask:</strong> <RichText text={item.reason} /></span>
  {/if}
</legend>

<style>
  legend {
    padding: 0;
    float: left;
    width: 100%;
  }
  .cell {
    display: block;
  }
  .reason {
    margin-bottom: 0.5rem;
    font-size: 0.95rem;
  }
  h3 {
    font-size: 1.05rem;
    line-height: 1.5;
    margin: 0.25rem 0 0.5rem;
  }
</style>
