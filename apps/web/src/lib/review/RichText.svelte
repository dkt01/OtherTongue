<!-- A text of a review set, with its bold, italic and Telugu runs (markup.ts). -->
<script lang="ts">
  import { runs } from './markup';

  let { text, plain = false }: { text: string; plain?: boolean } = $props();
</script>

{#each runs(text, plain) as run, at (at)}<span
    class:bold={run.bold}
    class:italic={run.italic}
    lang={run.te ? 'te' : undefined}
  >
    {run.text}
  </span>{/each}

<style>
  .bold {
    font-weight: 700;
  }
  .italic {
    font-style: italic;
  }
</style>
