<!--
  The feedback of a matching step: how many pairs were right on the first try, then the right pair
  for each row that the learner did not get (design option C, screen 12).
-->
<script lang="ts">
  import Icon from './Icon.svelte';
  import type { Items } from './items';
  import { getLetterNaming, isScriptQuiz } from './letter-names';
  import { answerSentence, pickedFor, type MatchingState } from './matching';
  import { OUTCOME_TITLE } from './messages';
  import { isSkipped, type AnswerValue } from './session';

  let {
    step,
    items,
    draft = [],
  }: { step: MatchingState; items: Items; draft?: AnswerValue[] } = $props();

  const naming = getLetterNaming();
  const namesOf = (script: string) => (isScriptQuiz(step.quiz) ? naming(script) : null);
  const outcomes = $derived(step.left.map((ref) => step.outcomes[ref]));
  const right = $derived(outcomes.filter((o) => o === 'correct').length);
  const hinted = $derived(outcomes.includes('hint'));
  const allRight = $derived(right === step.left.length);
  const missed = $derived(step.left.filter((ref) => pickedFor(draft, ref) !== ref));
  /** The number of the audio tile of this pair, in its column. None if the step has no audio. */
  const soundOf = (ref: string) => {
    const { left, right } = step.quiz;
    if (left !== 'audio' && right !== 'audio') return undefined;
    return (left === 'audio' ? step.left : step.right).indexOf(ref) + 1;
  };
</script>

{#if isSkipped(step)}
  <div class="feedback plain">
    <p class="fb-title"><Icon name="info" /> <strong>{OUTCOME_TITLE.skipped}</strong></p>
  </div>
{:else}
  <div class="feedback {allRight ? 'ok' : 'plain'}">
    <p class="fb-title">
      <Icon name={allRight ? 'check' : 'info'} />
      <strong>
        {hinted
          ? OUTCOME_TITLE.hint
          : `${right} of ${step.left.length} pairs right on the first try`}
      </strong>
    </p>
    {#each missed as ref (ref)}
      {@const item = items.item(ref)}
      {@const parts = answerSentence(step.quiz, item, soundOf(ref), namesOf(item.script))}
      <!-- One line, so that the sentence gets no extra space between its parts. -->
      <!-- prettier-ignore -->
      <p>{#each parts as part, i (i)}<span lang={part.lang}>{part.text}</span>{/each}</p>
    {/each}
  </div>
{/if}
