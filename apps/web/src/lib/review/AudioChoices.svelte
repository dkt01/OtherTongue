<!--
  One group of native radio buttons of the audio card: a verdict, a score, the wrong sound or the
  clip of a group. A choice that is not ready keeps its radio button, with a dashed edge and
  `aria-disabled`: a click or an arrow key does not select it, and the description says why.
-->
<script lang="ts" generics="T">
  import Icon from '../player/Icon.svelte';

  interface Option<V> {
    value: V;
    label: string;
    /** Hidden text that goes after the label in the name, for example "(wrong)". */
    more?: string;
    /** This one choice cannot be taken. */
    off?: boolean;
  }

  let {
    legend,
    legendMore = '',
    name,
    options,
    value,
    ready = true,
    describedBy,
    low = '',
    high = '',
    row = 'fit',
    onpick,
  }: {
    legend: string;
    /** Hidden text of the name of the group, for example ", clip 3, 1 to 5". */
    legendMore?: string;
    /** The name of the radio buttons, one for each group of the page. */
    name: string;
    options: readonly Option<T>[];
    value: T | null;
    ready?: boolean;
    describedBy?: string;
    /** The words under the ends of a scale. */
    low?: string;
    high?: string;
    /** `fit`: side by side, and wrapped with large text. `scale`: the 5 scores in one row. */
    row?: 'fit' | 'scale';
    onpick: (value: T) => void;
  } = $props();

  function press(event: MouseEvent, option: Option<T>) {
    if (!ready || option.off) event.preventDefault();
    else onpick(option.value);
  }
</script>

<!-- The label is one string: hidden text in the legend would put a space before its comma. -->
<fieldset aria-label="{legend}{legendMore}" aria-describedby={describedBy}>
  <legend>{legend}</legend>
  <div class="options {row}">
    {#each options as option (option.label)}
      {@const off = !ready || option.off}
      <label class:on={value === option.value} class:off>
        <input
          type="radio"
          {name}
          checked={value === option.value}
          aria-disabled={off ? 'true' : undefined}
          aria-describedby={off ? describedBy : undefined}
          onclick={(event) => press(event, option)}
        />
        {#if value === option.value}<Icon name="check" />{/if}
        <span>{option.label}<span class="visually-hidden">{option.more}</span></span>
      </label>
    {/each}
  </div>
  {#if low}
    <p class="ends" aria-hidden="true"><span>{low}</span><span>{high}</span></p>
  {/if}
</fieldset>

<style>
  fieldset {
    border: 0;
    margin: var(--c-space-3) 0 0;
    padding: 0;
    min-width: 0;
  }
  legend {
    padding: 0;
    margin-bottom: var(--c-space-1);
    font-weight: var(--c-type-weight-strong);
  }
  .options {
    display: grid;
    gap: var(--c-space-1);
  }
  .fit {
    grid-template-columns: repeat(auto-fit, minmax(min(8rem, 100%), 1fr));
  }
  /* 5 in a row while each is 48 px wide, else they wrap. */
  .scale {
    grid-template-columns: repeat(auto-fit, minmax(48px, 1fr));
  }
  label {
    position: relative;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-wrap: wrap;
    gap: var(--c-space-1);
    min-height: var(--c-size-control-large);
    min-width: 0;
    padding: var(--c-space-1);
    border: var(--c-shape-line-strong) solid var(--s-color-line);
    border-radius: var(--c-shape-radius-control);
    background: var(--s-color-card);
    text-align: center;
    overflow-wrap: anywhere;
    cursor: pointer;
  }
  /* The whole box is the radio button. */
  input {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    margin: 0;
    opacity: 0;
    cursor: inherit;
  }
  label.on {
    border-color: var(--s-color-accent);
    background: var(--s-color-accent-soft);
    font-weight: var(--c-type-weight-control);
  }
  label.off {
    border-style: dashed;
    color: var(--s-color-text-muted);
    cursor: default;
  }
  label:has(input:focus-visible) {
    outline: var(--c-shape-focus-width) solid var(--s-color-accent);
    outline-offset: var(--c-shape-focus-gap);
  }
  .ends {
    display: flex;
    justify-content: space-between;
    gap: var(--c-space-2);
    margin: var(--c-space-1) 0 0;
    font-size: var(--c-type-size-meta);
    color: var(--s-color-text-muted);
  }
  @media (forced-colors: active) {
    label.on {
      border-color: Highlight;
    }
    label.off {
      border-color: GrayText;
    }
  }
</style>
