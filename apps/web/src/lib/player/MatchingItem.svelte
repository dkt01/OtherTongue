<!--
  The matching item: one native select for each left tile (design option C, screens 11 and 12). No
  drag. After the result, each row shows the pick and "Right" or "Wrong", outside the label.

  An option of a select cannot hold a play button, so the audio tiles of the right side are a list
  of "Sound N" above the rows. An audio tile cannot be picked before the learner played it: its
  option is disabled, or, for a left tile, the select of its row is. A screen reader hears when a
  pick becomes possible. After the result, each sound shows its word.

  With letter names on, a script tile also shows the names, and before the result only the names
  are in the accessibility tree. An option of a select is one text, so it holds only the names.
-->
<script lang="ts">
  import type { Facet } from '../lesson/types';
  import { facetText } from './choices';
  import Glyph from './Glyph.svelte';
  import Icon from './Icon.svelte';
  import { getLetterNaming, hasResult, namesForQuiz } from './letter-names';
  import { pick, pickedFor, sideNouns } from './matching';
  import { unlocked } from './messages';
  import PlayControl from './PlayControl.svelte';
  import type { QuizItemProps } from './quiz-items';
  import VoiceNote from './VoiceNote.svelte';

  let { step, items, readOnly, draft, ondraft, played, onplayed, onfail }: QuizItemProps = $props();

  const id = $props.id();
  const naming = getLetterNaming();
  const namesOf = (script: string) => namesForQuiz(naming, step.quiz, script);
  /** True while names take the place of a script facet. */
  const named = $derived(namesOf('') !== null);

  const text = (ref: string, facet: Exclude<Facet, 'audio'>) => facetText(items.item(ref), facet);

  /** True while a sound of this step has not played. */
  const waiting = $derived(
    step.kind === 'matching' && step.quiz.pairs.some((ref) => !played.includes(ref)),
  );

  let announcement = $state('');

  function heard(ref: string, number: number) {
    if (!readOnly && step.kind === 'matching' && !played.includes(ref)) {
      announcement = unlocked(step.quiz.left === 'audio' ? 'left' : 'right', number);
    }
    onplayed(ref);
  }

  /** The line that describes the select of row `i`: its result, or why it waits for a sound. */
  function describedBy(i: number, locked: boolean): string | undefined {
    if (readOnly) return `${id}-${i}-result`;
    if (locked) return `${id}-${i}-first`;
    const soundOptions = step.kind === 'matching' && step.quiz.right === 'audio';
    return soundOptions && waiting ? `${id}-first` : undefined;
  }
</script>

{#snippet sound(ref: string, number: number)}
  {@const item = items.item(ref)}
  <span>
    Sound {number}{#if readOnly}: <Glyph
        script={item.script}
        names={namesOf(item.script)}
        hidden={!hasResult(step)}
      />
      (<span lang="te-Latn">{item.romanization}</span>){item.meaning
        ? `, ${item.meaning}`
        : ''}{/if}
  </span>
  <PlayControl
    choice={{ number, item, noun: 'sound' }}
    onplayed={() => heard(ref, number)}
    {onfail}
  />
{/snippet}

{#if step.kind === 'matching'}
  {@const { quiz, left, right } = step}
  {@const noun = sideNouns(quiz, left.map(items.item)).right}
  {#if quiz.left === 'audio' || quiz.right === 'audio'}
    <VoiceNote items={quiz.pairs.map(items.item)} />
  {/if}
  {#if quiz.right === 'audio'}
    <ul class="sounds" aria-label="Sounds">
      {#each right as ref, i (ref)}
        <li>{@render sound(ref, i + 1)}</li>
      {/each}
    </ul>
    {#if !readOnly && waiting}
      <p class="muted" id="{id}-first">Play a sound before you can choose it.</p>
    {/if}
  {:else if quiz.left === 'audio' && !readOnly && waiting}
    <p class="muted">Play a sound before you can choose its match.</p>
  {/if}
  <p class="visually-hidden" role="status">{announcement}</p>
  {#each left as ref, i (ref)}
    {@const chosen = pickedFor(draft, ref)}
    {@const locked = quiz.left === 'audio' && !played.includes(ref)}
    <!-- With no pick after the result, for example after "Show answer", the row shows the answer. -->
    {@const shown = chosen ?? (readOnly ? ref : '')}
    <div class="mrow">
      {#if quiz.left === 'audio'}
        <div class="tile">
          <label for="{id}-{i}" class="visually-hidden">
            Match for sound {i + 1}
          </label>
          {@render sound(ref, i + 1)}
        </div>
      {:else if quiz.left === 'script' && namesOf(items.item(ref).script)}
        {@const script = items.item(ref).script}
        <label for="{id}-{i}" class="tile">
          <Glyph {script} names={namesOf(script)} hidden={!hasResult(step)} />
        </label>
      {:else}
        {@const label = text(ref, quiz.left)}
        <label for="{id}-{i}" class="tile" lang={label.lang}>{label.text}</label>
      {/if}
      <div class="pick">
        <select
          id="{id}-{i}"
          class:te={quiz.right === 'script' && !named}
          value={shown}
          disabled={readOnly || locked}
          aria-describedby={describedBy(i, locked)}
          onchange={(event) => ondraft(pick(left, draft, ref, event.currentTarget.value))}
        >
          <option value="">Choose a {noun}</option>
          {#each right as option, n (option)}
            {#if quiz.right === 'audio'}
              {@const unheard = !readOnly && !played.includes(option)}
              <option value={option} disabled={unheard}>
                Sound {n + 1}{unheard ? ' (play it first)' : ''}
              </option>
            {:else}
              {@const value = text(option, quiz.right)}
              {@const names = quiz.right === 'script' ? namesOf(value.text) : null}
              <option value={option} lang={names ? 'en' : value.lang}>{names ?? value.text}</option>
            {/if}
          {/each}
        </select>
        <!-- The select holds the names only, so a result row adds the glyph. Before a result (a
          skipped step) the glyph is hidden from assistive technology. -->
        {#if readOnly && quiz.right === 'script' && shown}
          {@const script = items.item(shown).script}
          {#if namesOf(script)}
            <span lang="te" aria-hidden={hasResult(step) ? undefined : 'true'}>{script}</span>
          {/if}
        {/if}
        {#if readOnly}
          <span
            id="{id}-{i}-result"
            class="res"
            class:ok={chosen === ref}
            class:bad={chosen !== undefined && chosen !== ref}
          >
            {#if chosen === undefined}
              <Icon name="info" /> Correct answer
            {:else if chosen === ref}
              <Icon name="check" /> Right
            {:else}
              <Icon name="cross" /> Wrong
            {/if}
          </span>
        {:else if locked}
          <span id="{id}-{i}-first" class="res muted">Play sound {i + 1} first.</span>
        {/if}
      </div>
    </div>
  {/each}
{/if}
