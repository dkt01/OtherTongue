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
