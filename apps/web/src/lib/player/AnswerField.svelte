<!--
  The answer field of a recall step and of a typing step (design option C, screens 16 and 17). The
  learner types the word. Enter does the same as "Check". An earlier step has no field: its feedback
  shows the typed answer. A typing step (`keyboard`) also gets the on-screen keyboard (ADR-0010
  section 5, rule 14); its code is in the lesson route chunk, not in the app shell.
-->
<script lang="ts">
  import { untrack } from 'svelte';
  import { KEYBOARD_PANEL_ID } from '../keyboard/controller.svelte';
  import KeyboardToggle from '../keyboard/KeyboardToggle.svelte';
  import { keyboardTarget } from '../keyboard/keyboardTarget';
  import type { QuizItemProps } from './quiz-items';
  import { blocksSubmit, typedText } from './recall';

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

{#if step.kind === 'recall' && !earlier}
  <form onsubmit={submit}>
    <label for={id}>{label}</label>
    <!-- One box for the field and the text that asks again: the player keeps the 2 in view. -->
    <div>
      <div class="row">
        <input
          bind:this={input}
          {id}
          type="text"
          class:ok={outcome === 'correct'}
          class:bad={outcome === 'wrong'}
          lang={langOf(value)}
          {value}
          readonly={readOnly}
          maxlength="200"
          autocomplete="off"
          autocapitalize="off"
          autocorrect="off"
          spellcheck="false"
          enterkeyhint="done"
          aria-describedby={describedBy}
          oninput={(event) => ondraft([event.currentTarget.value])}
          onkeydown={(event) => {
            if (blocksSubmit(event)) event.preventDefault();
          }}
          {@attach readOnly || !keyboard
            ? null
            : keyboardTarget({ lang: 'te', onsubmit: () => onsubmit() })}
        />
        {#if keyboard && !readOnly}<KeyboardToggle />{/if}
      </div>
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

  .row {
    display: flex;
    align-items: center;
    gap: 0.5rem;
  }

  input {
    box-sizing: border-box;
    flex: 1;
    min-width: 0;
    min-height: 52px;
    padding: 0.375rem 0.875rem;
    font: inherit;
    color: inherit;
    background: var(--s-color-card);
    border: 1px solid var(--s-color-line);
    border-radius: var(--c-shape-radius-small);
  }

  /* `:lang(te)` also matches romanized text, so it is stronger than the `te-Latn` rule of lesson.css. */
  input:lang(te) {
    font-size: 1.25rem;
    line-height: 1.5;
  }

  /* Telugu script. `font: inherit` above also replaces the Telugu font of app.css. */
  input:lang(te):not(:lang(te-Latn)) {
    font-family: var(--s-script-font);
    line-height: 1.8;
  }

  input:focus-visible {
    outline: 3px solid var(--s-color-accent);
    outline-offset: 2px;
  }

  input.ok {
    border: 3px solid var(--c-color-ok);
  }

  input.bad {
    border: 3px dashed var(--c-color-wrong);
  }

  p {
    font-size: 0.875rem;
  }
</style>
