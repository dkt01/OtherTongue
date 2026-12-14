<!--
  The headings, paragraphs and list entries of a review set: the intro of a set and the
  instructions of a row. A heading is a bold line, so the page keeps its own heading levels.
-->
<script lang="ts">
  import type { ReviewBlock } from '../api/client';
  import RichText from './RichText.svelte';

  let { blocks }: { blocks: readonly ReviewBlock[] } = $props();
</script>

{#each blocks as block, at (at)}
  <p class:heading={block.kind === 'h'} class:entry={block.kind === 'li'}>
    <RichText text={block.text} />
  </p>
{/each}

<style>
  .heading {
    font-weight: 700;
  }
  .entry {
    display: list-item;
    margin-left: 1.25rem;
  }
</style>
