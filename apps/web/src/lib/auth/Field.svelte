<!--
  A form field. Only the name is in the label: the hint and the error are its description. The
  `name` and `autocomplete` values let a password manager fill the field.
-->
<script lang="ts">
  import type { HTMLInputAttributes } from 'svelte/elements';
  import Icon from '../player/Icon.svelte';

  let {
    id,
    label,
    value = $bindable(),
    hint,
    error,
    ...input
  }: HTMLInputAttributes & {
    id: string;
    label: string;
    value: string;
    hint?: string;
    error?: string;
  } = $props();

  const described = $derived(
    [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ') || undefined,
  );
  /** A name can be in Telugu. */
  const telugu = $derived(input.type !== 'password' && /\p{Script=Telugu}/u.test(value));
</script>

<div class="field" class:bad={error}>
  <label for={id}>{label}</label>
  <input
    {...input}
    {id}
    name={id}
    lang={telugu ? 'te' : undefined}
    {value}
    oninput={(event) => (value = event.currentTarget.value)}
    aria-invalid={error ? 'true' : undefined}
    aria-describedby={described}
  />
  {#if hint}<span class="hint" id="{id}-hint">{hint}</span>{/if}
  {#if error}
    <span class="error" id="{id}-error"><Icon name="alert" />{error}</span>
  {/if}
</div>
