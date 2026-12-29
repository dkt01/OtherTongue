<!-- The 3 questions of one clip: the two scales and the wrong sound. -->
<script lang="ts">
  import AudioChoices from './AudioChoices.svelte';
  import type { Scores } from './audio';

  let {
    number,
    scores,
    wrongSound,
    asked,
    onchange,
  }: {
    number: number;
    scores: Scores;
    /** The order of "No" and "Yes" for this show of the card. */
    wrongSound: readonly boolean[];
    /** The reviewer tried to save: each empty question says so. */
    asked: boolean;
    onchange: (scores: Scores) => void;
  } = $props();

  const scale = (first: string, last: string) =>
    [1, 2, 3, 4, 5].map((value) => ({
      value,
      label: String(value),
      more: value === 1 ? ` (${first})` : value === 5 ? ` (${last})` : '',
    }));
  const CORRECT = scale('wrong', 'perfect');
  const NATURAL = scale('robot', 'real person');
  const clip = $derived(`, clip ${number}`);
</script>

<AudioChoices
  legend="Correct sounds"
  legendMore="{clip}, 1 to 5"
  name="correct-{number}"
  options={CORRECT}
  value={scores.correct_sounds}
  row="scale"
  low="1 = wrong"
  high="5 = perfect"
  onpick={(correct_sounds) => onchange({ ...scores, correct_sounds })}
/>
{#if asked && scores.correct_sounds === null}<p class="need">Choose a number.</p>{/if}
<AudioChoices
  legend="Natural"
  legendMore="{clip}, 1 to 5"
  name="natural-{number}"
  options={NATURAL}
  value={scores.natural}
  row="scale"
  low="1 = robot"
  high="5 = real person"
  onpick={(natural) => onchange({ ...scores, natural })}
/>
{#if asked && scores.natural === null}<p class="need">Choose a number.</p>{/if}
<AudioChoices
  legend="Wrong sound?"
  legendMore={clip}
  name="wrong-{number}"
  options={wrongSound.map((value) => ({ value, label: value ? 'Yes' : 'No' }))}
  value={scores.wrong_sound}
  onpick={(wrong_sound) => onchange({ ...scores, wrong_sound })}
/>
{#if asked && scores.wrong_sound === null}<p class="need">Choose one.</p>{/if}

<style>
  .need {
    margin: var(--c-space-1) 0 0;
    font-size: var(--c-type-size-small);
    color: var(--c-color-wrong-text);
  }
</style>
