<!--
  Part 1 of the reviewer notice, with the tick box and the agree tap. The button stays reachable
  before the box is ticked (aria-disabled), and a line says what is missing.
-->
<script lang="ts">
  import { plainClick } from '../path/plain-click';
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
    /** The link to Part 2: the page before focuses it on the way back. */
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
  <a
    class="button link privacy"
    href={privacyHref}
    bind:this={link}
    onclick={plainClick(onprivacy)}
  >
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
<p role="alert">{failed ? SAVE_FAILED : ''}</p>
<button
  type="button"
  class="button primary agree"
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
  /* It starts at the edge of the text. */
  .privacy {
    padding-inline: 0;
  }
  .check {
    min-height: 48px;
  }
  .check input {
    flex: none;
  }
  .agree {
    min-height: 48px;
  }
  /* Not yet possible: no accent fill. Its text keeps the contrast of muted text. */
  .agree[aria-disabled='true'] {
    background: var(--surface) !important;
    border-color: var(--line) !important;
    color: var(--muted) !important;
    cursor: default;
  }
  @media (forced-colors: active) {
    .agree[aria-disabled='true'] {
      color: GrayText !important;
      border-color: GrayText !important;
    }
  }
</style>
