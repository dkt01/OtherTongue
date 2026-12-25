<!--
  The field of the retype after a miss (docs/specs/lessons.md section 9; docs/design-standard,
  chapter 7, "Retype after a miss"). It is in the result bar, directly below the right answer: the
  label, the field, a status region and the hint. It needs no lesson, so a review session can use
  it.
-->
<script lang="ts">
  import { tick, untrack } from 'svelte';
  import type { Retype } from '../lesson/types';
  import AnswerInput from './AnswerInput.svelte';
  import Difference from './Difference.svelte';
  import Icon from './Icon.svelte';
  import { RETYPE } from './messages';
  import { diffOf, RECALL_HINT, typedLang } from './recall';
  import { freeSpan, RING_PX, showInFree, watchCovered } from './reveal';
  import { TYPING_HINT, TYPING_SCRIPT_REASON, typingLang } from './typing';

  let {
    typing,
    retype,
    value,
    ontext,
    onsubmit,
  }: {
    /** True on a typing step: Telugu letters only, with the on-screen keys. */
    typing: boolean;
    retype: Retype;
    value: string;
    ontext: (text: string) => void;
    /** The same as "Check". */
    onsubmit: () => void;
  } = $props();

  /** The status text comes after the focus moved, so that a screen reader says the control first. */
  const SAY_AFTER_MS = 150;

  const id = $props.id();
  const open = $derived(retype.status === 'open');
  const result = $derived(retype.lastResult);
  const diff = $derived(result ? diffOf(result) : []);
  /** Each check gives a new key, so the region writes the text again, also the same text. */
  const check = $derived(`${retype.status} ${retype.misses}`);
  const checked = $derived(retype.status === 'right' || retype.misses > 0);
  // A field that comes back after "Back" has its text at once: it is not a new check.
  let said = $state(untrack(() => check));

  let box = $state<HTMLElement>();

  /**
   * Keeps the control that has the focus in view after a check. With the focus in the field, the
   * field and the text show above each keyboard, and the right answer too where it fits.
   */
  function reveal() {
    const active = document.activeElement;
    if (!box || !(active instanceof HTMLElement)) return;
    if (!box.contains(active)) {
      if (active.closest('.abar')) active.scrollIntoView({ block: 'nearest' });
      return;
    }
    const { top, bottom } = box.getBoundingClientRect();
    const answer = box.closest('.feedback')?.querySelector('ul.items')?.getBoundingClientRect().top;
    const free = freeSpan();
    const withAnswer = answer !== undefined && bottom - answer <= free.bottom - free.top;
    showInFree({ top: withAnswer ? answer : top - RING_PX, bottom });
  }

  $effect(() => {
    const now = check;
    if (now === untrack(() => said)) return;
    said = '';
    const timer = setTimeout(async () => {
      said = now;
      await tick();
      reveal();
    }, SAY_AFTER_MS);
    return () => clearTimeout(timer);
  });

  // A keyboard opens some time after the field has the focus. So the page shows the field again
  // each time that a keyboard covers more of the window, also before the first check.
  $effect(() =>
    watchCovered(() => {
      if (checked || box?.contains(document.activeElement)) reveal();
    }),
  );

  function submit(event: SubmitEvent) {
    event.preventDefault();
    if (open) onsubmit();
  }
</script>

<form onsubmit={submit}>
  <label for={id}>{RETYPE.label}</label>
  <div bind:this={box}>
    <AnswerInput
      {id}
      {value}
      lang={typing ? typingLang(value) : typedLang(value)}
      readOnly={!open}
      keyboard={typing}
      wraps
      describedBy="{id}-hint"
      mark={open ? undefined : 'off'}
      ondraft={ontext}
      {onsubmit}
    />
    <div class="status" role="status" aria-atomic="true">
      {#if checked && said === check}
        <p>
          <Icon name={retype.status === 'right' ? 'check' : 'info'} />
          <span>
            {#if retype.status === 'right'}
              {RETYPE.right}
            {:else}
              {#if result?.kind === 'near' || result?.kind === 'wrong'}
                {RETYPE.noMatch}
                {#if diff.length === 0}
                  {RETYPE.compare}
                {:else}
                  {#each diff as difference, i (i)}
                    <span><Difference {difference} /> </span>
                  {/each}
                {/if}
              {:else if result?.kind === 'ambiguous'}
                {RETYPE.otherWord}
              {:else if result?.kind === 'wrong-script'}
                {TYPING_SCRIPT_REASON}
              {:else if open}
                {RETYPE.empty}
              {/if}
              {#if !open}{RETYPE.canContinue}{/if}
            {/if}
          </span>
        </p>
      {/if}
    </div>
  </div>
  <p id="{id}-hint">{typing ? TYPING_HINT : RECALL_HINT}</p>
</form>

<style>
  label {
    display: block;
    font-weight: 600;
    margin-bottom: 0.25rem;
  }

  .status {
    min-height: 1.5rem;
  }

  .status p {
    display: flex;
    gap: 0.375rem;
    overflow-wrap: anywhere;
  }

  p {
    font-size: 0.875rem;
  }
</style>
