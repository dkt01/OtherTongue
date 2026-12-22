<!-- One word in each real-world font that its "New words" step lists (ADR-0010 section 11). -->
<script lang="ts">
  import { fitWord } from './fit-word';
  import { fontStack, LESSON_FONTS, loadLessonFont, PRIMARY_STACK } from './lesson-fonts';

  let { script, fonts }: { script: string; fonts: readonly string[] } = $props();

  // A newer pack can name a font that this app does not know.
  const known = $derived(fonts.filter((id) => Object.hasOwn(LESSON_FONTS, id)));
</script>

<!-- A new element when the font arrives, so that `fitWord` measures it with that font. -->
{#snippet example(stack: string)}
  <p class="example" lang="te" style:font-family={stack} use:fitWord>{script}</p>
{/snippet}

{#if known.length > 0}
  <ul class="examples" aria-label="In other lettering">
    {#each known as id (id)}
      <li>
        <p class="muted">{LESSON_FONTS[id]!.label}</p>
        {#await loadLessonFont(id)}
          {@render example(PRIMARY_STACK)}
        {:then loaded}
          {@render example(loaded ? fontStack(id) : PRIMARY_STACK)}
        {/await}
      </li>
    {/each}
  </ul>
{/if}
