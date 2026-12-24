<!--
  The new words or letters of a lesson (docs/design-standard/components/learning.md, "Word list"):
  the word, then its helpers, which go below the word when the row has no room. "Romanization"
  hides the romanization and "English" hides the meaning of a word. The name of a letter ("long a")
  is not a meaning: it always shows, because without it a learner cannot tell a long vowel from a
  short one.
-->
<script lang="ts">
  import type { ItemView } from '../player/items';
  import type { Visible } from './visible';

  let { words, visible }: { words: ItemView[]; visible: Visible } = $props();
</script>

{#if words.length > 0}
  <ul class="words">
    {#each words as word (word.ref)}
      <li>
        <span lang="te" class="mid">{word.script}</span>
        <span class="word-help">
          {#if word.akshara}<span class="name">{word.meaning}</span>{/if}
          {#if visible.romanization}<span lang="te-Latn" class="rom">{word.romanization}</span>{/if}
          {#if !word.akshara && visible.english}<span class="muted">{word.meaning}</span>{/if}
        </span>
      </li>
    {/each}
  </ul>
{/if}
