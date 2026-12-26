<!--
  A free text with its send button. The text rules run before the send (section 8, rule 8): a text
  that fails shows the reason at the field, and the button stays off. It can still take the focus
  (aria-disabled, not disabled), and a press says what is wrong. The field has no `lang`: it takes
  Telugu and English letters.
-->
<script lang="ts">
  import { untrack } from 'svelte';
  import Icon from '../player/Icon.svelte';
  import { checkText, TEXT_PROBLEMS } from './text-rules';

  let {
    id,
    label,
    initial,
    refused,
    readonly,
    optional = false,
    action = 'Send this answer',
    clears = false,
    onsend,
  }: {
    id: string;
    label: string;
    /** The text that the field starts with. */
    initial: string;
    /** The server did not take `initial`. */
    refused: boolean;
    /** The part takes no more answers, so there is no send button. */
    readonly: boolean;
    /** An empty field is fine: it sends an empty text. */
    optional?: boolean;
    /** The words of the send button. */
    action?: string;
    /** The field empties after a send. */
    clears?: boolean;
    onsend: (text: string) => void;
  } = $props();

  let value = $state(untrack(() => initial));
  let pressed = $state(false);
  let field: HTMLTextAreaElement;

  const checked = $derived(checkText(value));
  const empty = $derived(optional && !value.trim());
  const problem = $derived.by(() => {
    if (empty) return null;
    if (!checked.ok) return pressed || value ? TEXT_PROBLEMS[checked.problem] : null;
    return refused && value === initial
      ? 'This text was not saved. Change it and send it again.'
      : null;
  });
  const ready = $derived(empty || (checked.ok && !(refused && value === initial)));

  function send() {
    pressed = true;
    if (!ready) return field.focus();
    onsend(value);
    if (!clears) return;
    value = '';
    pressed = false;
  }
</script>

<label for={id}>{label}</label>
<textarea
  {id}
  bind:this={field}
  bind:value
  rows="2"
  autocapitalize="none"
  autocorrect="off"
  spellcheck="false"
  aria-invalid={problem ? 'true' : undefined}
  aria-describedby="{id}-hint{problem ? ` ${id}-problem` : ''}"></textarea>
<p id="{id}-hint" class="muted hint">Telugu letters or English letters are both fine.</p>
<!-- Always in the page, so that a screen reader says the reason when it comes. -->
<div role="status">
  {#if problem}<p id="{id}-problem" class="problem"><Icon name="alert" /> {problem}</p>{/if}
</div>
{#if !readonly}
  <button
    type="button"
    class="button primary"
    class:unready={!ready}
    aria-disabled={ready ? undefined : 'true'}
    onclick={send}
  >
    {action}
  </button>
{/if}

<style>
  /* A text field (docs/design-standard/components/input.md). */
  label {
    display: block;
    font-weight: var(--c-type-weight-strong);
    margin: var(--c-space-2) 0 var(--c-space-1);
  }
  textarea {
    display: block;
    width: 100%;
    min-height: 6rem;
    padding: var(--c-space-2) var(--c-space-3);
    font: inherit;
    /* The Telugu size, also for typed Telugu: the field has no `lang`. */
    font-size: var(--s-script-size-min);
    line-height: 1.8;
    color: var(--s-color-text);
    background: var(--s-color-card);
    border: var(--c-shape-line) solid var(--s-color-line);
    border-radius: var(--c-shape-radius-small);
  }
  textarea[aria-invalid='true'] {
    border-color: var(--c-color-wrong-text);
  }
  /* A part that takes no more answers: the off look (components/README.md, "Off"). */
  textarea:disabled {
    color: var(--s-color-text-muted);
    background: var(--s-color-surface);
    border-color: var(--s-color-line-soft);
  }
  textarea:focus-visible {
    outline: var(--c-shape-focus-width) solid var(--s-color-accent);
    outline-offset: var(--c-shape-focus-gap);
  }
  .hint {
    font-size: var(--c-type-size-meta);
  }
  .problem {
    color: var(--c-color-wrong-text);
    font-weight: var(--c-type-weight-emphasis);
  }
  /* Not yet possible: no accent fill. */
  :global(.path) .button.unready {
    background: var(--s-color-surface);
    border-color: var(--s-color-line);
    color: var(--s-color-text-muted);
  }
  @media (forced-colors: active) {
    textarea:disabled,
    :global(.path) .button.unready {
      color: GrayText;
      border-color: GrayText;
    }
  }
</style>
