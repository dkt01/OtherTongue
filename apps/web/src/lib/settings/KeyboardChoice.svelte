<!--
  "Telugu keyboard" of Settings (keyboard spec section 5.1): Automatic or System. Automatic shows
  the on-screen Telugu keyboard. System leaves the keyboard to the device. Native radio buttons.
-->
<script lang="ts">
  import { KEYBOARD_MODES, type KeyboardMode } from './definitions';
  import { getSettings } from './settings.svelte';

  const settings = getSettings();
  const LABELS: Record<KeyboardMode, string> = { auto: 'Automatic', system: 'System' };
</script>

<fieldset aria-describedby="keyboard-hint">
  <legend><strong>Telugu keyboard</strong></legend>
  <span class="hint" id="keyboard-hint">
    Automatic shows the Telugu keys on the screen. System uses the keyboard of your device. Saved on
    this device.
  </span>
  <div class="options">
    {#each KEYBOARD_MODES as value (value)}
      <label>
        <input
          type="radio"
          name="keyboard-mode"
          {value}
          checked={settings.get('keyboardMode') === value}
          onchange={() => void settings.set('keyboardMode', value)}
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
