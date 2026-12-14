<!--
  A part with choices (section 6): radio buttons in a random order with none selected at the start,
  then "Other" with a text field. A tap or a click saves at once. A key only selects: then "Save
  answer", or Enter, saves. So the arrow keys never send an answer.
-->
<script lang="ts">
  import { untrack } from 'svelte';
  import type { ReviewItem } from '../api/client';
  import Icon from '../player/Icon.svelte';
  import { teluguLang } from '../telugu';
  import { shuffled, type Given } from './cards';
  import Prompt from './Prompt.svelte';
  import TextField from './TextField.svelte';

  let {
    item,
    answer,
    refused,
    disabled,
    onchoice,
    onother,
  }: {
    item: ReviewItem;
    answer: Given | null;
    /** The text of "Other" that the server did not take. */
    refused: string | null;
    disabled: boolean;
    onchoice: (choice: string) => void;
    onother: (text: string) => void;
  } = $props();

  // One order for each show of the card.
  const order = untrack(() => shuffled(item.choices));
  const OTHER = -1;

  let byPointer = false;

  const saved = $derived.by(() => {
    if (refused !== null || answer?.kind === 'other') return OTHER;
    return answer?.kind === 'choice' ? order.indexOf(answer.choice ?? '') : null;
  });
  /** What the reviewer selected. It goes when the saved answer changes, also after a refusal. */
  let picked = $derived.by<number | undefined>(() => {
    void saved;
    return undefined;
  });
  const selected = $derived(picked ?? saved);
  const unsaved = $derived(picked !== undefined && picked !== OTHER && picked !== saved);

  function save() {
    if (unsaved) onchoice(order[picked!]!);
  }

  function press(at: number) {
    picked = at;
    if (byPointer && at !== OTHER) save();
    byPointer = false;
  }

  function key(event: KeyboardEvent) {
    byPointer = false;
    if (event.key !== 'Enter') return;
    event.preventDefault();
    save();
  }
</script>

<fieldset {disabled}>
  <Prompt {item} />
  <div class="choices">
    {#each [...order.keys(), OTHER] as at (at)}
      {@const text = at === OTHER ? 'Other. I will write it.' : order[at]!}
      <label class="choice" class:on={selected === at} onpointerdown={() => (byPointer = true)}>
        <input
          type="radio"
          name={item.item_id}
          checked={selected === at}
          onclick={() => press(at)}
          onkeydown={key}
        />
        <span class="text" lang={teluguLang(text)}>{text}</span>
        {#if selected === at}<Icon name="check" />{/if}
      </label>
    {/each}
  </div>
  {#if selected === OTHER}
    <TextField
      id="other-{item.item_id}"
      label="Other: write it here"
      initial={refused ?? (answer?.kind === 'other' ? (answer.text ?? '') : '')}
      refused={refused !== null}
      onsend={onother}
    />
  {:else if unsaved}
    <button type="button" class="button primary" onclick={save}>Save answer</button>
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
  .choice {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    min-height: 56px;
    margin: 0 0 0.5rem;
    padding: 0.375rem 0.75rem;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    cursor: pointer;
    /* The border gets wider when chosen: the padding keeps the text in place. */
    border-width: 3px;
    border-color: var(--line);
  }
  .choice.on {
    border-color: var(--accent);
    background: var(--selected);
    font-weight: 600;
  }
  .choice:has(input:focus-visible) {
    outline: 3px solid var(--accent);
    outline-offset: 2px;
  }
  input {
    flex: none;
    width: 1.25rem;
    height: 1.25rem;
    accent-color: var(--accent);
    scroll-margin-top: 6rem;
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
