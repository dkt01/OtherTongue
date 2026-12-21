<!--
  The answer field of a typing step (ADR-0010 section 5, rule 14). The learner types the word in
  Telugu script, with the on-screen keyboard or any other input. The design has no typing screen,
  so the layout is the one of the recall step (design option C, screens 13 to 15). Enter does the
  same as "Check". The keyboard code is in this chunk, not in the app shell. An earlier step has no
  field: its feedback shows the typed answer. After the result, the field takes no keyboard.
-->
<script lang="ts">
  import { untrack } from 'svelte';
  import KeyboardToggle from '../keyboard/KeyboardToggle.svelte';
  import { keyboardTarget } from '../keyboard/keyboardTarget';
  import type { QuizItemProps } from './quiz-items';
  import { blocksSubmit, typedText } from './recall';
  import { TYPING_HINT, TYPING_LABEL, typingLang } from './typing';

  let { step, readOnly, earlier, draft, ondraft, onsubmit, focusMain }: QuizItemProps = $props();

  const id = $props.id();
  const value = $derived(typedText(draft));
  const outcome = $derived(step.kind === 'recall' ? step.outcome : null);
  const attempts = $derived(step.kind === 'recall' ? step.attempts : 0);
  const askingAgain = $derived(
    step.kind === 'recall' && !step.outcome && step.lastResult?.kind === 'wrong-script',
  );
  const describedBy = $derived(
    `quiz-question quiz-about ${askingAgain ? 'recall-ask-again ' : ''}${id}-hint`,
  );
  let input = $state<HTMLInputElement>();
  let seen = untrack(() => attempts);

  // After a checked answer: "ask again" keeps the focus in the field. A result moves it from the
  // field to "Continue", which also closes the keyboard.
  $effect(() => {
    if (attempts === seen) return;
    seen = attempts;
    untrack(() => {
      if (!outcome) input?.focus();
      else if (document.activeElement === input) focusMain();
    });
  });

  function submit(event: SubmitEvent) {
    event.preventDefault();
    if (!readOnly) onsubmit();
  }
</script>

{#if step.kind === 'recall' && !earlier}
  <form onsubmit={submit}>
    <label for={id}>{TYPING_LABEL}</label>
    <div class="row">
      <input
        bind:this={input}
        {id}
        type="text"
        class:ok={outcome === 'correct'}
        class:bad={outcome === 'wrong'}
        lang={typingLang(value)}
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
        {@attach readOnly ? null : keyboardTarget({ lang: 'te', onsubmit: () => onsubmit() })}
      />
      {#if !readOnly}<KeyboardToggle />{/if}
    </div>
    <p class="muted" id="{id}-hint">{TYPING_HINT}</p>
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
    background: var(--bg);
    border: 1px solid var(--line);
    border-radius: var(--radius);
  }

  /* `:lang(te)` also matches romanized text, so it is stronger than the `te-Latn` rule of lesson.css. */
  input:lang(te) {
    font-size: 1.25rem;
    line-height: 1.5;
  }

  /* Telugu script. `font: inherit` above also replaces the Telugu font of app.css. */
  input:lang(te):not(:lang(te-Latn)) {
    font-family: var(--font-te);
    line-height: 1.8;
  }

  input:focus-visible {
    outline: 3px solid var(--accent);
    outline-offset: 2px;
  }

  input.ok {
    border: 3px solid var(--ok);
  }

  input.bad {
    border: 3px dashed var(--bad);
  }

  p {
    font-size: 0.875rem;
  }
</style>
