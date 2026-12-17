<!--
  Items with script, romanization and meaning: note items and the reading version. "English" hides
  the meaning of a word, not the name of a letter ("long a"). `named` adds the letter names while
  that setting is on.
-->
<script lang="ts">
  import { fitWord } from './fit-word';
  import type { ItemView } from './items';
  import { getLetterNaming } from './letter-names';

  let {
    items,
    large = false,
    english = true,
    named = false,
  }: { items: ItemView[]; large?: boolean; english?: boolean; named?: boolean } = $props();

  const naming = getLetterNaming();
</script>

<ul class="items" class:large>
  {#each items as item (item.ref)}
    <li>
      {#if large && items.length === 1}
        <span class="script huge" lang="te" use:fitWord>{item.script}</span>
      {:else}
        <span class="script" lang="te">{item.script}</span>
      {/if}
      {#if named && naming(item.script)}
        <span class="names" lang="en">{naming(item.script)}</span>
      {/if}
      <span lang="te-Latn">{item.romanization}</span>
      {#if english || item.akshara}<span>{item.meaning}</span>{/if}
    </li>
  {/each}
</ul>
