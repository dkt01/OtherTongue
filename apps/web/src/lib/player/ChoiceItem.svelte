<!--
  The answer choices of a pick step: native radios, or after the result a list that marks "Your
  answer" and "Correct answer" (design option C, screens 6, 7 and 16). Each choice shows only the
  answer facet. An audio choice has a play button, and it counts only after the learner played it.
  With letter names on, a script facet of a choice or of the question has the names.
-->
<script lang="ts">
  import { choiceForKey, choiceMark, facetText, GROUP_NAME } from './choices';
  import Glyph from './Glyph.svelte';
  import Icon from './Icon.svelte';
  import { getLetterNaming, hasResult, namesForQuiz } from './letter-names';
  import { NOUN } from './messages';
  import PlayControl from './PlayControl.svelte';
  import type { QuizItemProps } from './quiz-items';
  import VoiceNote from './VoiceNote.svelte';

  let { step, items, readOnly, draft, ondraft, number, onplayed, onfail }: QuizItemProps = $props();

  const name = $props.id();
  const naming = getLetterNaming();
  /** The names of a text of this step, or null. */
  const namesOf = (script: string) => namesForQuiz(naming, step.quiz, script);
  /** A skipped step has no result, also in the earlier view. */
  const hidden = $derived(!hasResult(step));
  let group = $state<HTMLElement>();

  /** Keys 1 to 9 pick a choice. The listener is on the answer group, so only keys there count. */
  function pickByKey(event: KeyboardEvent) {
    if (step.kind !== 'choice') return;
    const index = choiceForKey(event, step.options.length);
    if (index < 0) return;
    event.preventDefault();
    group?.querySelectorAll('input')[index]?.focus();
    ondraft([step.options[index]!]);
  }
</script>

{#if step.kind === 'choice'}
  {@const { quiz, options, chosen } = step}
  {#if quiz.answer === 'audio'}
    <VoiceNote items={options.map(items.item)} />
  {/if}
  {#if readOnly}
    <ul class="opts" aria-label="Choices">
      {#each options as ref, i (ref)}
        {@const mark = choiceMark(ref, quiz.target, chosen)}
        <li class="opt {mark.tone}">
          <span class="grow">
            {#if quiz.answer === 'audio'}
              <!-- After the result, the word of each sound can show. -->
              {@const script = items.item(ref).script}
              Choice {i + 1}: <Glyph {script} names={namesOf(script)} {hidden} />
            {:else if quiz.answer === 'script'}
              {@const script = items.item(ref).script}
              <Glyph {script} names={namesOf(script)} {hidden} />
            {:else}
              {@const value = facetText(items.item(ref), quiz.answer)}
              <span lang={value.lang}>{value.text}</span>
            {/if}
          </span>
          {#if mark.labels.length > 0}
            <span class="mark">
              <Icon name={mark.tone === 'ok' ? 'check' : 'cross'} />
              {mark.labels.join(', ')}
            </span>
          {/if}
          {#if quiz.answer === 'audio'}
            <PlayControl
              choice={{ number: i + 1, item: items.item(ref) }}
              onplayed={() => onplayed(ref)}
              {onfail}
            />
          {/if}
        </li>
      {/each}
    </ul>
  {:else}
    {@const prompt = quiz.type === 'recognition' ? quiz.prompt : 'audio'}
    <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
    <fieldset class="opts" bind:this={group} onkeydown={pickByKey}>
      <legend class="visually-hidden">
        {#if quiz.type === 'listening'}
          The {NOUN[quiz.answer]} that you hear, item {number}
        {:else}
          {GROUP_NAME[quiz.answer]}
          {#if prompt === 'audio'}
            item {number}
          {:else}
            {@const question = facetText(items.item(quiz.target), prompt)}
            {@const names = prompt === 'script' ? namesOf(question.text) : null}
            {#if names}
              <span lang="en">{names}</span>
            {:else}
              <span lang={question.lang}>{question.text}</span>
            {/if}
          {/if}
        {/if}
      </legend>
      {#each options as ref, i (ref)}
        <div class="opt-row">
          <label class="opt">
            <input
              type="radio"
              {name}
              value={ref}
              checked={draft[0] === ref}
              onchange={() => ondraft([ref])}
            />
            <kbd aria-hidden="true">{i + 1}</kbd>
            <span class="grow">
              {#if quiz.answer === 'audio'}
                Choice {i + 1}
              {:else if quiz.answer === 'script'}
                {@const script = items.item(ref).script}
                <Glyph {script} names={namesOf(script)} {hidden} />
              {:else}
                {@const value = facetText(items.item(ref), quiz.answer)}
                <span lang={value.lang}>{value.text}</span>
              {/if}
            </span>
          </label>
          {#if quiz.answer === 'audio'}
            <PlayControl
              choice={{ number: i + 1, item: items.item(ref) }}
              onplayed={() => onplayed(ref)}
              {onfail}
            />
          {/if}
        </div>
      {/each}
    </fieldset>
  {/if}
{/if}
