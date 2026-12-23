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
    border-bottom: 1px solid var(--s-color-line-soft);
    margin: 0;
    padding: 0.5rem 0;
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
    font-size: 0.875rem;
    color: var(--s-color-text-muted);
  }
  .options {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    margin-top: 0.375rem;
  }
  label {
    display: flex;
    flex: 1 0 auto;
    gap: 0.5rem;
    align-items: center;
    min-height: 44px;
    min-width: 44px;
    padding: 0.375rem 0.75rem;
    border: 1px solid var(--s-color-line);
    border-radius: var(--c-shape-radius-small);
    cursor: pointer;
  }
  label:has(:checked) {
    background: var(--s-color-accent-soft);
    font-weight: 700;
  }
  input {
    flex: none;
    width: 20px;
    height: 20px;
    margin: 0;
    accent-color: var(--s-color-accent);
  }
  input:focus-visible {
    outline: 3px solid var(--s-color-accent);
    outline-offset: 2px;
  }
</style>
