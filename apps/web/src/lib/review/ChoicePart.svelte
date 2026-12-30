<!--
  A part with choices (section 6): radio buttons in a random order with none selected at the start,
  then "Other" with a text field. A tap or a click saves at once. A key only selects: then "Save
  answer", or Enter, saves. So the arrow keys never send an answer. The "no" of a phrase does not
  save at once: it opens a field for what the reviewer says instead, which can stay empty.
-->
<script lang="ts">
  import { tick, untrack } from 'svelte';
  import type { ReviewItem } from '../api/client';
  import Icon from '../player/Icon.svelte';
  import { alternativeOf, isListRow, type Given } from './cards';
  import Prompt from './Prompt.svelte';
  import RichText from './RichText.svelte';
  import TextField from './TextField.svelte';

  let {
    item,
    orderOf,
    answer,
    refused,
    refusedWith,
    disabled,
    onchoice,
    onother,
  }: {
    item: ReviewItem;
    /** The order of the choices for this show of the card. */
    orderOf: (item: ReviewItem) => string[];
    answer: Given | null;
    /** The text that the server did not take. */
    refused: string | null;
    /** The choice that went with the refused text. Null: it was the text of "Other". */
    refusedWith: string | null;
    disabled: boolean;
    onchoice: (choice: string, text?: string) => void;
    onother: (text: string) => void;
  } = $props();

  const order = untrack(() => orderOf(item));
  const OTHER = -1;
  const alternative = $derived(alternativeOf(item));

  let byPointer = false;

  /** Null when the card does not have the choice: -1 is "Other". */
  const placeOf = (choice: string) => {
    const at = order.indexOf(choice);
    return at < 0 ? null : at;
  };
  const saved = $derived.by(() => {
    if (refused !== null) return refusedWith === null ? OTHER : placeOf(refusedWith);
    if (answer?.kind === 'other') return OTHER;
    return answer?.kind === 'choice' ? placeOf(answer.choice ?? '') : null;
  });
  const refusedOther = $derived(refusedWith === null ? refused : null);
  const refusedAlternative = $derived(refusedWith === alternative ? refused : null);
  /** What the reviewer selected. It goes when the saved answer changes, also after a refusal. */
  let picked = $derived.by<number | undefined>(() => {
    void saved;
    return undefined;
  });
  const selected = $derived(picked ?? saved);
  const unsaved = $derived(picked !== undefined && picked !== OTHER && picked !== saved);
  /** The field of the "no" of a phrase shows. */
  const asksAlternative = $derived(
    selected !== null && selected !== OTHER && order[selected] === alternative,
  );

  function save() {
    if (unsaved) onchoice(order[picked!]!);
  }

  /** The button goes with the save, so the chosen radio takes the focus first. */
  function saveByButton(event: MouseEvent) {
    const part = (event.currentTarget as HTMLElement).closest('fieldset');
    part?.querySelector<HTMLInputElement>('input:checked')?.focus();
    save();
  }

  function press(at: number) {
    picked = at;
    if (byPointer && at !== OTHER && order[at] !== alternative) save();
    byPointer = false;
  }

  function key(event: KeyboardEvent) {
    byPointer = false;
    if (event.key !== 'Enter') return;
    event.preventDefault();
    // Enter on "no" of a phrase goes to its field: a save here would drop a typed text.
    if (asksAlternative)
      void tick().then(() => document.getElementById(`instead-${item.item_id}`)?.focus());
    else save();
  }
</script>

<fieldset {disabled} class:listed={isListRow(item)}>
  <Prompt {item} />
  <div class="choices">
    {#each [...order.keys(), OTHER] as at (at)}
      {@const text = at === OTHER ? 'Other. I will write it.' : order[at]!}
      <label
        class="choice"
        class:on={selected === at}
        class:other={at === OTHER}
        onpointerdown={() => (byPointer = true)}
      >
        <input
          type="radio"
          name={item.item_id}
          checked={selected === at}
          onclick={() => press(at)}
          onkeydown={key}
        />
        <span
          class="text"
          lang={at !== OTHER && item.category === 'main-spelling' ? 'te-Latn' : null}
        >
          <RichText {text} />
        </span>
        {#if selected === at}<Icon name="check" />{/if}
      </label>
    {/each}
  </div>
  {#if selected === OTHER}
    <TextField
      id="other-{item.item_id}"
      label="Other: write it here"
      initial={refusedOther ?? (answer?.kind === 'other' ? (answer.text ?? '') : '')}
      refused={refusedOther !== null}
      readonly={disabled}
      onsend={onother}
    />
  {:else if unsaved && !asksAlternative}
    <button type="button" class="button primary" onclick={saveByButton}>Save answer</button>
  {/if}
  {#if alternative !== null}
    <!-- Always in the page, so that a screen reader says the text when it comes. -->
    <div role="status">
      {#if !disabled && asksAlternative && (unsaved || refusedAlternative !== null)}
        <p class="unsaved">
          "{alternative}" is not saved yet.
          {refusedAlternative === null ? 'Press' : 'Change the text, then press'} "Save answer".
        </p>
      {/if}
    </div>
    <!-- Hidden, not removed: what the reviewer typed stays when another choice is selected. -->
    <div hidden={!asksAlternative}>
      <TextField
        id="instead-{item.item_id}"
        label="What do you say instead? You can leave this empty."
        initial={refusedAlternative ?? (answer?.choice === alternative ? (answer.text ?? '') : '')}
        refused={refusedAlternative !== null}
        readonly={disabled}
        optional
        action="Save answer"
        onsend={(text) => onchoice(alternative, text)}
      />
    </div>
  {/if}
</fieldset>

<style>
  fieldset {
    border: 0;
    margin: 0;
    padding: 0;
    min-width: 0;
  }
  .choices {
    clear: both;
  }
  /* The short choices of a list row stand side by side, and "Other" takes its own line. */
  .listed .choices {
    display: flex;
    flex-wrap: wrap;
    column-gap: var(--c-space-2);
  }
  .listed .choice {
    flex: 1 1 6rem;
    min-width: 0;
  }
  .listed .choice.other {
    flex-basis: 100%;
  }
  /* A choice (docs/design-standard/components/content.md, "Review portal card", Question). The
     edge has one width, chosen or not, so the text stays in place. */
  .choice {
    display: flex;
    align-items: center;
    gap: var(--c-space-3);
    min-height: var(--c-size-control-large);
    margin: 0 0 var(--c-space-2);
    padding: 0.375rem var(--c-space-3);
    border: var(--c-shape-line-strong) solid var(--s-color-line);
    border-radius: var(--c-shape-radius-card);
    background: var(--s-color-card);
    font-weight: var(--c-type-weight-emphasis);
    cursor: pointer;
  }
  .choice.on {
    border-color: var(--s-color-accent);
    background: var(--s-color-accent-soft);
    font-weight: var(--c-type-weight-control);
  }
  .choice:has(input:focus-visible) {
    outline: var(--c-shape-focus-width) solid var(--s-color-accent);
    outline-offset: var(--c-shape-focus-gap);
  }
  input {
    flex: none;
    width: var(--c-size-check);
    height: var(--c-size-check);
    margin: 0;
    accent-color: var(--s-color-accent);
  }
  .unsaved {
    margin: var(--c-space-1) 0;
    font-weight: var(--c-type-weight-emphasis);
  }
  .text {
    flex: 1;
    min-width: 0;
  }
  fieldset:disabled .choice {
    cursor: default;
  }
  @media (forced-colors: active) {
    .choice.on {
      border-color: Highlight;
    }
  }
</style>
