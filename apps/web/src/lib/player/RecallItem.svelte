<!--
  The answer field of a recall step (design option C, screens 13 to 15). The learner types the word
  in English letters or with the Telugu keyboard of the device. Enter does the same as "Check". An
  earlier step has no field: its feedback shows the typed answer.
-->
<script lang="ts">
  import { untrack } from 'svelte';
  import type { QuizItemProps } from './quiz-items';
  import { blocksSubmit, typedLang } from './recall';

  let { step, readOnly, earlier, draft, ondraft, onsubmit }: QuizItemProps = $props();

  const id = $props.id();
  const value = $derived(typeof draft[0] === 'string' ? draft[0] : '');
  const outcome = $derived(step.kind === 'recall' ? step.outcome : null);
  const attempts = $derived(step.kind === 'recall' ? step.attempts : 0);
  let input = $state<HTMLInputElement>();
  let seen = untrack(() => attempts);

  // After a checked answer: "ask again" keeps the focus in the field. A result moves it from the
  // field to "Continue", which also closes the on-screen keyboard of a phone.
  $effect(() => {
    if (attempts === seen) return;
    seen = attempts;
    untrack(() => {
      if (!outcome) input?.focus();
      else if (document.activeElement === input) {
        input?.closest('.resp')?.querySelector<HTMLElement>('[data-main]')?.focus();
      }
    });
  });

  function submit(event: SubmitEvent) {
    event.preventDefault();
    if (!readOnly) onsubmit();
  }
</script>

{#if step.kind === 'recall' && !earlier}
  <form onsubmit={submit}>
    <label for={id}>Type the Telugu word</label>
    <input
      bind:this={input}
      {id}
      type="text"
      class:ok={outcome === 'correct'}
      class:bad={outcome === 'wrong'}
      lang={typedLang(value)}
      {value}
      readonly={readOnly}
      maxlength="200"
      autocomplete="off"
      autocapitalize="off"
      autocorrect="off"
      spellcheck="false"
      enterkeyhint="done"
      aria-describedby="quiz-question quiz-about {id}-hint"
      oninput={(event) => ondraft([event.currentTarget.value])}
      onkeydown={(event) => {
        if (blocksSubmit(event)) event.preventDefault();
      }}
    />
    <p class="muted" id="{id}-hint">English letters, or your phone’s Telugu keyboard.</p>
  </form>
{/if}

<style>
  label {
    display: block;
    font-weight: 600;
    margin-bottom: 0.25rem;
  }

  input {
    box-sizing: border-box;
    width: 100%;
    min-height: 52px;
    padding: 0.375rem 0.875rem;
    font: inherit;
    font-size: 1.25rem;
    color: inherit;
    background: var(--bg);
    border: 1px solid var(--line);
    border-radius: 10px;
  }

  /* `font: inherit` above also replaces the Telugu font of app.css. */
  input:lang(te):not(:lang(te-Latn)) {
    font-family: 'Noto Sans Telugu', 'Nirmala UI', 'Gautami', sans-serif;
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
