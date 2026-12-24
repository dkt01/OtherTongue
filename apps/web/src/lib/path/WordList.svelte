<!--
  The new words or letters of a lesson (docs/design-standard/components/learning.md, "Word list"):
  the word, then its helpers, which go below the word when the row has no room. "Romanization"
  hides the romanization and "English" hides the meaning of a word. The name of a letter ("long a")
  is not a meaning: it always shows, because without it a learner cannot tell a long vowel from a
  short one. A word that is wider than the list scrolls in its own box, and that box takes the
  focus (docs/design-standard/type.md, "The wrap rule", rule 4).
-->
<script lang="ts">
  import type { ItemView } from '../player/items';
  import { fitCardWord } from './card-word';
  import type { Visible } from './visible';
  import { longestWordClusters } from './word-fit';

  let { words, visible }: { words: ItemView[]; visible: Visible } = $props();

  /** The style sheet of the list uses only the mark of a word that is too wide, not the count. */
  const markWide = (script: string) => fitCardWord(longestWordClusters(script));
</script>

{#if words.length > 0}
  <ul class="words">
    {#each words as word (word.ref)}
      <li>
        <span lang="te" class="mid" {@attach markWide(word.script)}>{word.script}</span>
        <span class="word-help">
          {#if word.akshara}<span class="name">{word.meaning}</span>{/if}
          {#if visible.romanization}<span lang="te-Latn" class="rom">{word.romanization}</span>{/if}
          {#if !word.akshara && visible.english}<span class="muted">{word.meaning}</span>{/if}
        </span>
      </li>
    {/each}
  </ul>
{/if}
