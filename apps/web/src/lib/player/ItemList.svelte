<!--
  Items with script, romanization and meaning: note items and the reading version. "English" hides
  the meaning of a word, not the name of a letter ("long a").
-->
<script lang="ts">
  import { fitWord } from './fit-word';
  import type { ItemView } from './items';

  let {
    items,
    large = false,
    english = true,
  }: { items: ItemView[]; large?: boolean; english?: boolean } = $props();
</script>

<ul class="items" class:large>
  {#each items as item (item.ref)}
    <li>
      {#if large && items.length === 1}
        <span class="script huge" lang="te" use:fitWord={item.script}>{item.script}</span>
      {:else}
        <span class="script" lang="te">{item.script}</span>
      {/if}
      <span lang="te-Latn">{item.romanization}</span>
      {#if english || item.akshara}<span>{item.meaning}</span>{/if}
    </li>
  {/each}
</ul>
