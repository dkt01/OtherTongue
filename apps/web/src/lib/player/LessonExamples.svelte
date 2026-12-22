<!-- One word in each real-world font that its "New words" step lists (ADR-0010 section 11). -->
<script lang="ts">
  import { fitWord } from './fit-word';
  import { fontStack, LESSON_FONTS, loadLessonFont, PRIMARY_STACK } from './lesson-fonts';

  let { script, fonts }: { script: string; fonts: readonly string[] } = $props();

  const headingId = $props.id();
  // A record can be a phrase or a sentence.
  const noun = $derived(/\s/.test(script.trim()) ? 'words' : 'word');

  // A newer pack can name a font that this app does not know.
  const known = $derived(fonts.filter((id) => Object.hasOwn(LESSON_FONTS, id)));
</script>

<!-- A new element when the font arrives, so that `fitWord` measures it with that font. -->
{#snippet example(label: string, stack: string)}
  <p class="muted">{label}</p>
  <p class="example" lang="te" style:font-family={stack} use:fitWord>{script}</p>
{/snippet}

{#if known.length > 0}
  <h2 class="examples-heading" id={headingId}>The same {noun} in other lettering</h2>
  <!-- With `list-style: none`, Safari drops the list role. -->
  <ul class="examples" role="list" aria-labelledby={headingId}>
    {#each known as id (id)}
      {@const label = LESSON_FONTS[id]!.label}
      <li>
        {#await loadLessonFont(id)}
          {@render example(label, PRIMARY_STACK)}
        {:then loaded}
          {#if loaded}
            {@render example(label, fontStack(id))}
          {:else}
            {@render example(`${label} (font not available)`, PRIMARY_STACK)}
          {/if}
        {/await}
      </li>
    {/each}
  </ul>
{/if}
