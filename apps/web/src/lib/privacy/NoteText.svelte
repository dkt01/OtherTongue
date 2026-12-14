<!-- One line of the privacy note: plain words and bold words. -->
<script lang="ts">
  import type { Inline } from './parse';

  let { content }: { content: Inline[] } = $props();
</script>

{#each content as part, i (i)}{#if typeof part === 'string'}{part}{:else}<strong>
      {part.strong}
    </strong>{/if}{/each}
