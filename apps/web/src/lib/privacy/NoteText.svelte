<!-- One line of the privacy note: plain words, bold words and the contact address. -->
<script lang="ts">
  import ContactAddress from './ContactAddress.svelte';
  import type { Inline } from './parse';

  let { content }: { content: Inline[] } = $props();
</script>

{#each content as part, i (i)}{#if typeof part === 'string'}{part}{:else if 'strong' in part}<strong>
      {part.strong}
    </strong>{:else}<ContactAddress />{/if}{/each}
