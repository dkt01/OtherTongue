<!--
  The body of the feedback of a recall step with a result (design option C, screens 14, 15 and 17):
  the typed answer, the word, its other spellings and, for a Telugu answer, the akshara diff.
  Feedback.svelte adds the title.
-->
<script lang="ts">
  import type { Items } from './items';
  import ItemList from './ItemList.svelte';
  import type { QuizStepState } from './quiz-items';
  import { acceptedNote, diffOf, diffSegments, typedLang } from './recall';

  let { step, items, typed }: { step: QuizStepState; items: Items; typed: string } = $props();

  const result = $derived(step.kind === 'recall' ? step.lastResult : null);
  const outcome = $derived(step.kind === 'recall' ? step.outcome : null);
  const target = $derived(step.quiz.type === 'recall' ? items.item(step.quiz.target) : null);
  /** "Show answer" clears the result, so a text that the learner did not check is not quoted. */
  const checked = $derived(result ? typed : '');
  const note = $derived(result ? acceptedNote(result, typed) : null);
  const diff = $derived(result ? diffOf(result) : []);
  /** An akshara, or the word "space": a space would not be heard or seen. */
  const named = (text: string) => (text.trim() === '' ? null : text);
</script>

{#snippet part(text: string)}
  {#if named(text)}<span lang="te">{text}</span>{:else}space{/if}
{/snippet}

{#if target}
  {#if outcome === 'correct'}
    <ItemList items={[target]} />
    {#if note?.kind === 'spelling'}
      <p>
        You typed <strong lang={typedLang(typed)}>{typed}</strong>. That spelling is accepted. Main
        spelling: <strong lang="te-Latn">{note.main}</strong>.
      </p>
      {#if note.others.length > 0}
        <p>Also accepted: <span lang="te-Latn">{note.others.join(', ')}</span></p>
      {/if}
    {:else if note}
      <p>
        You typed <strong lang={typedLang(typed)}>{typed}</strong>. That answer is also accepted.
        {#if note.main}Main spelling: <strong lang="te-Latn">{note.main}</strong>.{/if}
      </p>
    {/if}
  {:else}
    {#if checked}
      <p>You typed <strong lang={typedLang(checked)}>{checked}</strong>.</p>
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
              Akshara {d.index}: missing, expected {@render part(d.expected)}.
            {:else}
              Your akshara {d.index} is extra: {@render part(d.typed)}.
            {/if}
          </li>
        {/each}
      </ul>
    {/if}
    <ItemList items={[target]} />
    {#if target.otherRomanizations.length > 0}
      <p>Also accepted: <span lang="te-Latn">{target.otherRomanizations.join(', ')}</span></p>
    {/if}
  {/if}
{/if}

<style>
  .diff {
    display: flex;
    flex-wrap: wrap;
    gap: 0.125rem;
  }

  /* A shape for each difference, so that it does not need color (WCAG 1.4.1). */
  .diff .wrong,
  .diff .extra {
    text-decoration: line-through;
    text-decoration-thickness: 2px;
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
