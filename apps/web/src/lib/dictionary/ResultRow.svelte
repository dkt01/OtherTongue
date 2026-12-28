<!--
  One word as one link (docs/design-standard/components/content.md, "Dictionary result"): a search
  result and a row of the word list. The tags come after the meaning. CSS shows them at the
  end of line 1, after the word.
-->
<script lang="ts">
  import { plainClick } from '../path/plain-click';
  import Icon from '../player/Icon.svelte';
  import { entryPath, type Row } from './view';

  let {
    word,
    current,
    learnedTag,
    mark,
    onopen,
  }: {
    word: Row;
    /** The entry of this word is beside the list. */
    current: boolean;
    /** A learned word shows the tag "Learned": the list also has words that are not learned. */
    learnedTag: boolean;
    /** The typed start of a Telugu word, and the rest. A row of the word list has no mark. */
    mark?: (text: string) => [string, string] | null;
    onopen: (lexemeId: string) => void;
  } = $props();
</script>

{#snippet telugu(text: string, size: 'mid' | 'small')}
  {@const parts = mark?.(text)}
  <span class={size} lang="te">
    {#if parts}
      <!-- The name of the link holds the whole word, not its parts. -->
      <span aria-hidden="true"><mark>{parts[0]}</mark>{parts[1]}</span>
      <span class="visually-hidden">{text}</span>
    {:else}
      {text}
    {/if}
  </span>
{/snippet}

<a
  class="result"
  data-focus="row-{word.id}"
  href={entryPath(word.id)}
  aria-current={current ? 'true' : undefined}
  onclick={plainClick(() => onopen(word.id))}
>
  <span class="grow">
    {@render telugu(word.script, 'mid')}
    <span class="line">
      <span class="roman" lang="te-Latn">{word.romanization}</span>
      <span class="muted">{word.gloss}</span>
    </span>
    {#if word.meaning}
      <span class="matched">Matched: {word.meaning}</span>
    {/if}
    {#if word.form}
      <span class="matched">
        Matched {word.form.label}:
        {@render telugu(word.form.script, 'small')}
        <span lang="te-Latn">{word.form.romanization}</span>
      </span>
    {/if}
    {#if word.unverified || (word.learned && learnedTag)}
      <span class="tags">
        {#if word.learned && learnedTag}
          <span class="tag learned"><Icon name="check" /> Learned</span>
        {/if}
        {#if word.unverified}
          <span class="tag"><Icon name="alert" /> Unverified</span>
        {/if}
      </span>
    {/if}
  </span>
  <Icon name="next" />
</a>
