<!-- One akshara difference as a sentence, for the result and for the retype. -->
<script lang="ts">
  import type { AksharaDiff } from '@othertongue/lang-te/text';

  let { difference: d }: { difference: AksharaDiff } = $props();

  /** A space would not be heard or seen, so the text says the word "space". */
  const isSpace = (text: string) => text.trim() === '';
</script>

{#snippet part(text: string)}
  {#if isSpace(text)}space{:else}<span lang="te">{text}</span>{/if}
{/snippet}

{#if d.op === 'wrong'}
  Akshara {d.index}: you typed {@render part(d.typed)}, expected {@render part(d.expected)}.
{:else if d.op === 'missing'}
  Akshara {d.index}: you typed nothing, expected {@render part(d.expected)}.
{:else}
  Akshara {d.index}: you typed {@render part(d.typed)}, expected nothing.
{/if}
