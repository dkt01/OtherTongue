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
    margin-bottom: var(--c-space-2);
    font-size: var(--c-type-size-small);
  }
  h3 {
    font-size: var(--c-type-size-lead);
    font-weight: var(--c-type-weight-strong);
    line-height: var(--c-type-leading-body);
    margin: var(--c-space-1) 0 var(--c-space-2);
  }
</style>
