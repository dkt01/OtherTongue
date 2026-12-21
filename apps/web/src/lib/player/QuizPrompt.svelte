<!--
  The question of a quiz step. It shows only the prompt facet of the target, so that the
  "Romanization" switch never adds a facet before the answer (docs/specs/progress.md section 3.2).
  The "English" switch never hides the question. With letter names on, a script prompt also shows
  the names, and before the result only the names are in the accessibility tree.
-->
<script lang="ts">
  import type { Facet } from '../lesson/types';
  import { fitWord } from './fit-word';
  import type { Items } from './items';
  import { getLetterNaming, hasResult, isScriptQuiz } from './letter-names';
  import { instruction } from './matching';
  import PlayControl from './PlayControl.svelte';
  import type { QuizStepState } from './quiz-items';
  import VoiceNote from './VoiceNote.svelte';

  let {
    step,
    items,
    number,
    onplayed,
    onfail,
  }: {
    step: QuizStepState;
    items: Items;
    number: number;
    onplayed: () => void;
    onfail: () => void;
  } = $props();

  const naming = getLetterNaming();
  const quiz = $derived(step.quiz);
  const prompt = $derived.by((): Facet | null => {
    if (quiz.type === 'listening') return 'audio';
    if (quiz.type === 'recognition' || quiz.type === 'recall' || quiz.type === 'typing')
      return quiz.prompt;
    return quiz.type === 'tracing' ? 'script' : null;
  });
</script>

{#if quiz.type === 'matching'}
  <p>{instruction(quiz, quiz.pairs.map(items.item))}</p>
{:else}
  {@const target = items.item(quiz.target)}
  {#if prompt === 'audio'}
    <PlayControl quiz={{ number, item: target }} {onplayed} {onfail} />
    <VoiceNote items={[target]} />
  {:else if prompt === 'script'}
    {@const names = isScriptQuiz(quiz) ? naming(target.script) : null}
    <p
      class="huge"
      lang="te"
      aria-hidden={names && !hasResult(step) ? 'true' : undefined}
      use:fitWord
    >
      {target.script}
    </p>
    <!-- A tracing step is not scored and has no names. With the setting on, it says what to do. -->
    {#if names}
      <p>
        {Array.from(target.script).length === 1 ? 'Letter name' : 'The letters, in order'}:
        <strong lang="en">{names}</strong>
      </p>
    {:else if quiz.type === 'tracing' && naming(target.script) !== null}
      <p>Tracing step. Press Done.</p>
    {/if}
  {:else if prompt === 'gloss'}
    <!-- The ids describe the answer field of a recall step. -->
    <p class="question" id="quiz-question">{target.meaning}</p>
    {#if target.about}<p class="muted" id="quiz-about">{target.about}</p>{/if}
  {:else}
    <p class="question" lang="te-Latn">{target.romanization}</p>
  {/if}
{/if}
