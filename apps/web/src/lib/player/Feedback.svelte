<!--
  The feedback of a quiz step. Right and wrong use words, an icon and a border style, not only color.
  A result is in the action bar, and the player moves the focus to its heading: it is in no live
  region, so a screen reader says it one time. The 2 texts that ask again have no heading. The
  player puts them in a status region that is already in the page.
-->
<script lang="ts">
  import type { Outcome } from '../lesson/types';
  import AlsoAccepted from './AlsoAccepted.svelte';
  import { facetText } from './choices';
  import Icon from './Icon.svelte';
  import type { Items } from './items';
  import ItemList from './ItemList.svelte';
  import { splitLastWord } from './last-word';
  import { getLetterNaming, isScriptQuiz, namesForQuiz } from './letter-names';
  import MatchingResult from './MatchingResult.svelte';
  import { OUTCOME_TITLE, RESULT_ALSO_ID, RESULT_TEXT_ID, RETYPE } from './messages';
  import { ignoreKeyRepeat } from './press';
  import type { QuizStepState, RetypeControls } from './quiz-items';
  import RecallAskAgain from './RecallAskAgain.svelte';
  import { typedText } from './recall';
  import RecallResult from './RecallResult.svelte';
  import ResultFlower from './ResultFlower.svelte';
  import RetypeField from './RetypeField.svelte';
  import type { AnswerValue } from './session';
  import { TYPING_SCRIPT_ONLY } from './typing';

  let {
    step,
    items,
    draft,
    retypeControls,
  }: {
    step: QuizStepState;
    items: Items;
    draft?: AnswerValue[];
    /** Given for the current step only: an earlier step shows no retype. */
    retypeControls?: RetypeControls;
  } = $props();

  const naming = getLetterNaming();
  const typed = $derived(typedText(draft));

  const outcome = $derived<Outcome | null>(
    step.kind === 'choice' || step.kind === 'recall' ? step.outcome : null,
  );
  const retyping = $derived(
    step.kind === 'recall' && step.retype && retypeControls
      ? { step, retype: step.retype, controls: retypeControls }
      : null,
  );

  const tone = (value: Outcome) =>
    value === 'correct' ? 'ok' : value === 'wrong' ? 'bad' : 'plain';
</script>

{#snippet title(value: Outcome)}
  <h2
    class="fb-title"
    tabindex="-1"
    aria-describedby={retyping ? `${RESULT_TEXT_ID} ${RESULT_ALSO_ID}` : RESULT_TEXT_ID}
  >
    {#if value === 'correct'}<Icon name="check" />{:else if value === 'wrong'}<Icon
        name="cross"
      />{:else}<Icon name="info" />{/if}
    <span>
      {#if value === 'correct'}
        {@const [start, last] = splitLastWord(OUTCOME_TITLE[value])}
        <!-- `.fb-last` does not wrap: the flower stays in the line of the last word. -->
        {start}<span class="fb-last">{last}<ResultFlower /></span>
      {:else}
        {OUTCOME_TITLE[value]}
      {/if}
    </span>
  </h2>
{/snippet}

{#if (step.kind === 'choice' || step.kind === 'recall') && outcome}
  <div class="feedback {tone(outcome)}">
    {@render title(outcome)}
    <div id={RESULT_TEXT_ID}>
      {#if step.kind === 'recall' && outcome !== 'skipped'}
        <RecallResult {step} {items} {typed} also={!retyping} />
      {:else if outcome !== 'skipped'}
        {#if step.kind === 'choice' && step.chosen === step.quiz.target}
          <p>You chose the right answer:</p>
        {:else if step.kind === 'choice' && step.chosen}
          {#if step.quiz.answer === 'audio'}
            <p>You chose choice {step.options.indexOf(step.chosen) + 1}. The answer is:</p>
          {:else}
            {@const chosen = facetText(items.item(step.chosen), step.quiz.answer)}
            {@const names =
              step.quiz.answer === 'script' ? namesForQuiz(naming, step.quiz, chosen.text) : null}
            <!-- prettier-ignore -->
            <p>You chose “<span lang={chosen.lang}>{chosen.text}</span>{names ? ' (letters: ' : ''}{#if names}<span lang="en">{names}</span>){/if}”. The answer is:</p>
          {/if}
        {:else}
          <p>The answer is:</p>
        {/if}
        <ItemList items={[items.item(step.quiz.target)]} named={isScriptQuiz(step.quiz)} />
      {/if}
    </div>
    {#if retyping}
      <RetypeField
        typing={retyping.step.quiz.type === 'typing'}
        retype={retyping.retype}
        value={retyping.controls.value}
        ontext={retyping.controls.ontext}
        onsubmit={retyping.controls.onsubmit}
      />
      <div id={RESULT_ALSO_ID}><AlsoAccepted step={retyping.step} {items} /></div>
      {#if retyping.retype.status === 'open' && retyping.retype.misses > 0}
        <p>
          <button
            type="button"
            class="btn link"
            onkeydown={ignoreKeyRepeat}
            onclick={retyping.controls.onwithout}
          >
            {RETYPE.without}
          </button>
        </p>
      {/if}
    {/if}
  </div>
{:else if step.kind === 'recall' && step.lastResult?.kind === 'ambiguous'}
  <!-- The id also describes the answer field. -->
  <div class="feedback plain" id="recall-ask-again">
    <RecallAskAgain
      {items}
      target={step.quiz.target}
      siblings={step.lastResult.siblings}
      inTarget={step.lastResult.inTarget}
    />
  </div>
{:else if step.kind === 'recall' && step.lastResult?.kind === 'wrong-script'}
  <div class="feedback plain" id="recall-ask-again">
    <p>
      {step.quiz.type === 'typing'
        ? TYPING_SCRIPT_ONLY
        : 'Type the word in Telugu letters or English letters.'}
    </p>
  </div>
{:else if step.kind === 'matching' && step.closed}
  <MatchingResult {step} {items} {draft} />
{/if}
