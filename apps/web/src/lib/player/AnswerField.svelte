<!--
  The answer field of a recall step and of a typing step (design option C, screens 16 and 17). The
  learner types the word. Enter does the same as "Check". An earlier step has no field: its feedback
  shows the typed answer. A step that asks for a retype has no field here: the result has its own
  (RetypeField.svelte). A typing step (`keyboard`) also gets the on-screen keyboard (ADR-0010
  section 5, rule 14).
-->
<script lang="ts">
  import { untrack } from 'svelte';
  import { KEYBOARD_PANEL_ID } from '../keyboard/controller.svelte';
  import AnswerInput from './AnswerInput.svelte';
  import type { QuizItemProps } from './quiz-items';
  import { typedText } from './recall';

  let {
    step,
    readOnly,
    earlier,
    draft,
    ondraft,
    onsubmit,
    focusMain,
    ask,
    label,
    hint,
    langOf,
    askAgain,
    keyboard = false,
  }: QuizItemProps & {
    label: string;
    hint: string;
    langOf: (text: string) => 'te' | 'te-Latn';
    /** The kinds of result that ask again. */
    askAgain: readonly string[];
    keyboard?: boolean;
  } = $props();

  const id = $props.id();
  const value = $derived(typedText(draft));
  const outcome = $derived(step.kind === 'recall' ? step.outcome : null);
  const attempts = $derived(step.kind === 'recall' ? step.attempts : 0);
  const askingAgain = $derived(
    step.kind === 'recall' &&
      !step.outcome &&
      !!step.lastResult &&
      askAgain.includes(step.lastResult.kind),
  );
  const describedBy = $derived(
    `quiz-question quiz-about ${askingAgain ? 'recall-ask-again ' : ''}${id}-hint`,
  );
  let input = $state<HTMLInputElement>();
  let seen = untrack(() => attempts);

  /**
   * True when the focus is in the field, in the keyboard panel, on the toggle or on the page. The
   * result removes the keyboard, so the focus would be lost there.
   */
  function focusWillBeLost(): boolean {
    const active = document.activeElement;
    return (
      !active ||
      active === document.body ||
      active === input ||
      !!active.closest(`#${KEYBOARD_PANEL_ID}, [data-keyboard-toggle]`)
    );
  }

  // After a checked answer: "ask again" keeps the focus in the field. A result moves it to
  // the heading of the result, which also closes the on-screen keyboard of a phone.
  $effect(() => {
    if (attempts === seen) return;
    seen = attempts;
    untrack(() => {
      if (!outcome) input?.focus();
      else if (focusWillBeLost()) focusMain();
    });
  });

  function submit(event: SubmitEvent) {
    event.preventDefault();
    if (!readOnly) onsubmit();
  }
</script>

{#if step.kind === 'recall' && !earlier && !step.retype}
  <form onsubmit={submit}>
    <label for={id}>{label}</label>
    <!-- One box for the field and the text that asks again: the player keeps the 2 in view. -->
    <div class="box">
      <AnswerInput
        {id}
        {value}
        lang={langOf(value)}
        {readOnly}
        {keyboard}
        {describedBy}
        mark={outcome === 'correct' ? 'ok' : outcome === 'wrong' ? 'bad' : undefined}
        ondraft={(text) => ondraft([text])}
        onsubmit={() => onsubmit()}
        bind:input
      />
      {@render ask?.()}
    </div>
    <p class="muted" id="{id}-hint">{hint}</p>
  </form>
{/if}

<style>
  label {
    display: block;
    font-weight: 600;
    margin-bottom: 0.25rem;
  }

  p {
    font-size: 0.875rem;
  }

  form {
    container-type: inline-size;
  }

  /*
   * In a narrow form, the hint of the key switch goes below the field. There it would push the text
   * that asks again under the keyboard panel. So while that text shows, it comes first, and then the
   * hint. In a wider form the hint is beside the switch and nothing moves. The limit is more than the
   * width that the row needs for the longer hint ("Option+Down", about 24rem).
   * `display: contents` on `.row` makes the field, the switch, the hint and the text items of one
   * flex box, so that `order` can put the hint after the text. The DOM order stays.
   */
  @container (max-width: 26rem) {
    .box:has(:global(.ask > *)) {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      column-gap: 0.5rem;
    }

    .box:has(:global(.ask > *)) > :global(.row) {
      display: contents;
    }

    .box:has(:global(.ask > *)) > :global(.ask) {
      flex-basis: 100%;
    }

    .box:has(:global(.ask > *)) :global([data-keyboard-hint]) {
      order: 1;
    }
  }
</style>
