<!--
  The body of the feedback of a recall step with a result (design option C, screens 14, 15 and 17):
  the typed answer, the word, its other spellings and, for a Telugu answer, the akshara diff.
  A right answer can still count as a hint, and then the text says that it was right.
  Feedback.svelte adds the title.
-->
<script lang="ts">
  import type { StepState } from '../lesson/types';
  import type { Items } from './items';
  import ItemList from './ItemList.svelte';
  import { acceptedNote, diffOf, diffSegments, typedLang } from './recall';

  let {
    step,
    items,
    typed,
  }: { step: Extract<StepState, { kind: 'recall' }>; items: Items; typed: string } = $props();

  /**
   * A typing step takes no romanized answer, so it lists none. With the letter names setting on,
   * the result also gives the names of the target (ADR-0010 section 5, rules 13 and 14).
   */
  const named = $derived(step.quiz.type === 'typing');
  const result = $derived(step.lastResult);
  const hint = $derived(step.outcome === 'hint');
  const right = $derived(result?.kind === 'exact' || result?.kind === 'variant');
  const target = $derived(items.item(step.quiz.target));
  /** "Show answer" clears the result, so a text that the learner did not check is not quoted. */
  const checked = $derived(result ? typed : '');
  const note = $derived(result ? acceptedNote(result, typed) : null);
  const diff = $derived(result ? diffOf(result) : []);
  /** A space would not be heard or seen, so the text says the word "space". */
  const isSpace = (text: string) => text.trim() === '';
</script>

{#snippet part(text: string)}
  {#if isSpace(text)}space{:else}<span lang="te">{text}</span>{/if}
{/snippet}

{#snippet quoted(text: string)}
  You typed <strong class="typed" lang={typedLang(text)}>{text}</strong>.
{/snippet}

{#if right}
  <ItemList items={[target]} {named} />
  {#if note || hint}
    <p>
      {@render quoted(typed)}
      {#if hint}
        That is right.
      {:else if note?.kind === 'spelling'}
        That spelling is accepted.
      {:else}
        That answer is also accepted.
      {/if}
      {#if note?.kind === 'spelling'}
        Main spelling: <strong lang="te-Latn">{note.main}</strong>.
      {:else if note?.main}
        The main word here is <strong lang="te-Latn">{note.main}</strong>.
      {/if}
    </p>
    {#if note?.kind === 'spelling' && note.others.length > 0}
      <p>Also accepted: <span lang="te-Latn">{note.others.join(', ')}</span></p>
    {/if}
  {/if}
{:else}
  {#if checked}
    <p>
      {@render quoted(checked)}
      {#if result?.kind === 'ambiguous'}
        {result.inTarget
          ? 'That spelling also fits another word.'
          : 'That spelling is another word.'}
      {/if}
    </p>
  {:else}
    <p>The answer is:</p>
  {/if}
  {#if diff.length > 0}
    <!-- For the eyes only. The sentences below say the same to a screen reader. -->
    <p class="diff" lang="te" aria-hidden="true">
      {#each diffSegments(checked, diff) as segment, i (i)}
        <span class={segment.mark}>{segment.text}</span>
      {/each}
    </p>
    <ul class="differences">
      {#each diff as d, i (i)}
        <li>
          {#if d.op === 'wrong'}
            Akshara {d.index}: you typed {@render part(d.typed)}, expected {@render part(
              d.expected,
            )}.
          {:else if d.op === 'missing'}
            Akshara {d.index}: you typed nothing, expected {@render part(d.expected)}.
          {:else}
            Akshara {d.index}: you typed {@render part(d.typed)}, expected nothing.
          {/if}
        </li>
      {/each}
    </ul>
  {/if}
  <ItemList items={[target]} {named} />
  {#if !named && target.otherRomanizations.length > 0}
    <p>Also accepted: <span lang="te-Latn">{target.otherRomanizations.join(', ')}</span></p>
  {/if}
{/if}

<style>
  /* A long typed text with no space must not make the page wider. */
  .typed {
    overflow-wrap: anywhere;
  }

  .diff {
    display: flex;
    flex-wrap: wrap;
    gap: 0.125rem;
  }

  /* Keeps an akshara that is only a space visible. */
  .diff span {
    white-space: pre;
  }

  /* A shape for each difference, so that it does not need color (WCAG 1.4.1). */
  .diff .wrong,
  .diff .extra {
    text-decoration: line-through;
    text-decoration-thickness: 2px;
    border: 2px solid currentColor;
    padding-inline: 0.25rem;
  }

  .diff .missing {
    border: 2px dashed currentColor;
    padding-inline: 0.25rem;
  }

  .differences {
    font-size: 0.875rem;
    padding-left: 1.25rem;
  }
</style>
