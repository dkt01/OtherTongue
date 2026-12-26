<!--
  Part 1 of the reviewer notice, with the tick box and the agree button. Before the box is ticked,
  the button can still take the focus (aria-disabled, not disabled), and a line says what to do.
  A press then puts the focus on the box.
-->
<script lang="ts">
  import { plainClick } from '../path/plain-click';
  import Icon from '../player/Icon.svelte';
  import Blocks from './Blocks.svelte';
  import {
    AGREE_BUTTON,
    AGREE_LABEL,
    NEW_TERMS,
    NOTICE,
    PRIVACY_LINK,
    SAVE_FAILED,
    TICK_FIRST,
  } from './notice';

  let {
    changed,
    agreed = $bindable(),
    saving,
    failed,
    privacyHref,
    onprivacy,
    onagree,
    link = $bindable(),
  }: {
    /** True for a reviewer who accepted an earlier version. */
    changed: boolean;
    agreed: boolean;
    saving: boolean;
    failed: boolean;
    privacyHref: string;
    onprivacy: () => void;
    onagree: () => void;
    /** The link to Part 2. ReviewPage focuses it when the person comes back from Part 2. */
    link?: HTMLAnchorElement;
  } = $props();

  let box: HTMLInputElement;

  function press() {
    if (agreed) onagree();
    else box.focus();
  }
</script>

{#if changed}
  <p class="notice">{NEW_TERMS}</p>
{/if}
<Blocks blocks={NOTICE} />
<p>
  <a class="button link" href={privacyHref} bind:this={link} onclick={plainClick(onprivacy)}>
    {PRIVACY_LINK}
  </a>
</p>
<label class="check">
  <input
    type="checkbox"
    bind:this={box}
    bind:checked={agreed}
    aria-describedby={agreed ? undefined : 'tick-first'}
  />
  <span>{AGREE_LABEL}</span>
</label>
<div role="alert">
  {#if failed}<p class="error-summary"><Icon name="alert" />{SAVE_FAILED}</p>{/if}
</div>
<button
  type="button"
  class="button primary agree"
  class:unready={!agreed}
  aria-disabled={!agreed || saving ? 'true' : undefined}
  aria-describedby={agreed ? undefined : 'tick-first'}
  onclick={press}
>
  {AGREE_BUTTON}
</button>
{#if !agreed}
  <p id="tick-first" class="muted">{TICK_FIRST}</p>
{/if}
<p role="status">{saving ? 'Saving…' : ''}</p>

<style>
  .check {
    min-height: var(--c-size-target-portal);
  }
  .check input {
    flex: none;
    width: var(--c-size-check);
    height: var(--c-size-check);
  }
  .agree {
    min-height: var(--c-size-target-portal);
  }
  /* Not yet possible: no accent fill. Its text keeps the contrast of muted text. `.path` makes
     these rules stronger than the primary button of path.css. */
  :global(.path) .agree.unready {
    background: var(--s-color-surface);
    border-color: var(--s-color-line);
    color: var(--s-color-text-muted);
    cursor: default;
  }
  @media (forced-colors: active) {
    :global(.path) .agree.unready {
      color: GrayText;
      border-color: GrayText;
    }
  }
</style>
