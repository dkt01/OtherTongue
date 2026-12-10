<!-- Every letter of the script path: letter, name, romanization, state, in that order. -->
<script lang="ts">
  import Icon from '../player/Icon.svelte';
  import type { ItemView } from '../player/items';
  import type { Visible } from './visible';

  let {
    letters,
    inReview,
    visible,
  }: { letters: ItemView[]; inReview: Set<string>; visible: Visible } = $props();
</script>

{#if letters.length > 0}
  <h2>Letters</h2>
  <ul class="letters">
    {#each letters as letter (letter.ref)}
      {@const on = inReview.has(letter.ref)}
      <li class:on>
        <span lang="te" class="big">{letter.script}</span>
        <strong>{letter.meaning}</strong>
        {#if visible.romanization}<span lang="te-Latn">{letter.romanization}</span>{/if}
        <span class="small">
          {#if on}
            <Icon name="check" /> In review
          {:else}
            Not yet<span class="visually-hidden">&#32;in review</span>
          {/if}
        </span>
      </li>
    {/each}
  </ul>
{/if}
