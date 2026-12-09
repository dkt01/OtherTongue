<!-- Items with script, romanization and meaning: note items and the reading version. -->
<script lang="ts">
  import type { ItemView } from './items';

  let { items, large = false }: { items: ItemView[]; large?: boolean } = $props();
</script>

<ul class="items" class:large>
  {#each items as item (item.ref)}
    <li>
      <span class="script" lang="te">{item.script}</span>
      <span lang="te-Latn">{item.romanization}</span>
      <span>{item.meaning}</span>
    </li>
  {/each}
</ul>
