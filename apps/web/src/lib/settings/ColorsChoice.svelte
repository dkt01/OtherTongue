<!--
  "Colors" of Settings (design/OtherTongue-uei.42, screen 11): System, Light or Dark. Native
  radio buttons, so that the keyboard, screen readers and forced colors work with no extra code.
-->
<script lang="ts">
  import { THEMES, type Theme } from './definitions';
  import { getThemeChoice } from './theme.svelte';

  const theme = getThemeChoice();
  const LABELS: Record<Theme, string> = { system: 'System', light: 'Light', dark: 'Dark' };
</script>

<fieldset aria-describedby="colors-hint">
  <legend><strong>Colors</strong></legend>
  <span class="hint" id="colors-hint">System follows your device. Saved on this device.</span>
  <div class="options">
    {#each THEMES as value (value)}
      <label>
        <input
          type="radio"
          name="colors"
          {value}
          checked={theme.choice === value}
          onchange={() => void theme.choose(value)}
        />
        {LABELS[value]}
      </label>
    {/each}
  </div>
</fieldset>

<style>
  fieldset {
    border: 0;
    margin: 0;
    padding: 0;
    min-width: 0;
  }
  /* A floated legend takes part in the padding of the fieldset. */
  legend {
    float: left;
    width: 100%;
    padding: 0;
  }
  .hint {
    clear: left;
    display: block;
    font-size: var(--c-type-size-small);
    color: var(--s-color-text-muted);
  }
  /* A radio group of short choices: one row that wraps (docs/design-standard/components/
     input.md, "Check box and radio group"). The row of a choice is the target. */
  .options {
    display: flex;
    flex-wrap: wrap;
    gap: 0 var(--c-space-6);
    margin-top: var(--c-space-1);
  }
  label {
    display: flex;
    gap: var(--c-space-2);
    align-items: center;
    min-height: var(--c-size-target);
    min-width: var(--c-size-target);
    cursor: pointer;
  }
  /* The chosen row has the mark of its control and bold text. */
  label:has(:checked) {
    font-weight: var(--c-type-weight-strong);
  }
  input {
    flex: none;
    width: var(--c-size-check);
    height: var(--c-size-check);
    margin: 0;
    accent-color: var(--s-color-accent);
  }
  input:focus-visible {
    outline: 3px solid var(--s-color-accent);
    outline-offset: 2px;
  }
</style>
