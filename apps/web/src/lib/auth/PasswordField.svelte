<!-- A password field with "Show password", so the learner can check what they typed. -->
<script lang="ts">
  import Field from './Field.svelte';

  let {
    value = $bindable(),
    label = 'Password',
    autocomplete,
    hint = autocomplete === 'new-password'
      ? 'At least 12 characters. A short sentence works well.'
      : undefined,
    error,
  }: {
    value: string;
    label?: string;
    autocomplete: 'current-password' | 'new-password';
    hint?: string;
    error?: string;
  } = $props();

  let shown = $state(false);
</script>

<Field
  id="password"
  {label}
  type={shown ? 'text' : 'password'}
  {autocomplete}
  required
  autocapitalize="none"
  spellcheck="false"
  bind:value
  {hint}
  {error}
/>
<label class="check"><input type="checkbox" bind:checked={shown} />Show password</label>
