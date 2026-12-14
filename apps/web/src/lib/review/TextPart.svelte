<!-- A part with no choices (section 6): a text field. -->
<script lang="ts">
  import type { ReviewItem } from '../api/client';
  import type { Given } from './cards';
  import Prompt from './Prompt.svelte';
  import TextField from './TextField.svelte';

  let {
    item,
    answer,
    refused,
    disabled,
    ontext,
  }: {
    item: ReviewItem;
    answer: Given | null;
    /** The text that the server did not take. */
    refused: string | null;
    disabled: boolean;
    ontext: (text: string) => void;
  } = $props();

  const saved = $derived(refused ?? (answer?.kind === 'text' ? (answer.text ?? '') : ''));
</script>

<fieldset {disabled}>
  <Prompt {item} />
  <div class="field-row">
    <TextField
      id="text-{item.item_id}"
      label="Your answer"
      initial={saved}
      refused={refused !== null}
      readonly={disabled}
      onsend={ontext}
    />
  </div>
</fieldset>

<style>
  fieldset {
    border: 0;
    margin: 0;
    padding: 0;
    min-width: 0;
  }
  .field-row {
    clear: both;
  }
</style>
