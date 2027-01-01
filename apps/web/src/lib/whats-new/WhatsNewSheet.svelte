<!--
  The popup "What's new" (docs/design-standard/components/feedback.md, "What's new";
  design/OtherTongue-6l7.271.3, option A). It is a sheet: at the bottom of a phone, a side panel on
  desktop. A native modal dialog keeps the focus in it. It is a lazy chunk with all release texts
  of the build. It opens by itself on home (visit.svelte.ts), or from the row in Settings.
-->
<script lang="ts">
  /* global __RELEASE_TEXTS__ -- a constant of the build (vite.config.ts) */
  import { onMount, untrack } from 'svelte';
  import { textsToShow } from './decide';
  import { barStays, latePressGuard } from './sheet';
  import type { PopupProps } from './visit.svelte';

  let { seen = null, all = false, onclose }: PopupProps = $props();

  const { texts, more } = untrack(() =>
    all ? { texts: __RELEASE_TEXTS__, more: false } : textsToShow(__RELEASE_TEXTS__, seen),
  );
  const press = latePressGuard(() => performance.now());

  let dialog: HTMLDialogElement;
  let title: HTMLElement;
  let height = $state(0);
  let barHeight = $state(0);
  const pinned = $derived(barStays(barHeight, height));

  onMount(() => {
    dialog.showModal();
    title.focus();
    // The time of a late press starts at the first frame that shows the popup: the second
    // callback runs after that frame is painted.
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => press.shown());
    });
    return () => cancelAnimationFrame(frame);
  });

  /** A control of the popup: only there does a late press do nothing. A scroll works. */
  const onControl = (event: Event) => !!(event.target as Element).closest('button');
</script>

<!--
  The work of a close is in the handler of `close`, not of `cancel`: a page cannot stop the
  `cancel` of a dialog that opened with no action of the user.
-->
<dialog
  bind:this={dialog}
  bind:clientHeight={height}
  class="whats-new"
  class:unpinned={!pinned}
  style:--bar="{pinned ? barHeight : 0}px"
  aria-labelledby="whats-new-title"
  {onclose}
  onpointerdowncapture={(event) => {
    if (press.down(onControl(event))) event.preventDefault();
  }}
  onpointercancelcapture={() => press.cancel()}
  onkeydowncapture={() => press.key()}
  onclickcapture={(event) => {
    if (!press.click()) return;
    event.preventDefault();
    event.stopPropagation();
  }}
>
  <div class="bar" bind:offsetHeight={barHeight}>
    <h2 id="whats-new-title" tabindex="-1" bind:this={title}>What's new</h2>
    <button type="button" onclick={() => dialog.close()}>Close</button>
  </div>
  <div class="body">
    {#each texts as release (release.version)}
      <section>
        <h3>Version {release.version}</h3>
        <!-- A list with no marker can lose its role in a browser, so the role is written. -->
        <ul role="list">
          {#each release.items as item, i (i)}
            <li>{item}</li>
          {/each}
        </ul>
      </section>
    {/each}
    {#if more}
      <p class="older">You can read older changes in Settings, under “What's new”.</p>
    {/if}
    <button type="button" class="primary" onclick={() => dialog.close()}>Close</button>
  </div>
</dialog>

<style>
  /*
   * The sheet (docs/design-standard/components/feedback.md, "Sheet and side panel"), with the
   * values of "Report a problem" (../report/ReportSheet.svelte). Each rule names the class, so
   * that it has more weight than the rules of a dialog in path.css.
   */
  dialog.whats-new {
    box-sizing: border-box;
    color: var(--s-color-text);
    background: var(--s-color-bg);
    border: 0;
    border-top: var(--c-shape-line) solid var(--s-color-line);
    border-radius: var(--c-shape-radius-card) var(--c-shape-radius-card) 0 0;
    padding: 0;
    overflow: hidden auto;
    overscroll-behavior: contain;
    scroll-padding-top: var(--bar, 0px);
    width: 100%;
    max-width: 100%;
    max-height: 94dvh;
    text-align: start;
    font-size: var(--c-type-size-body);
    font-weight: var(--c-type-weight-body);
    line-height: var(--c-type-leading-body);
    overflow-wrap: anywhere;
  }
  /*
   * The margins put the sheet at its edge. With `[open]`, they also have more weight than the
   * rule of a card for its children, because Settings has the sheet in a card.
   */
  dialog.whats-new[open] {
    display: block;
    margin: auto 0 0;
  }
  dialog.whats-new::backdrop {
    background: var(--c-color-scrim, #0000008c);
  }
  @media (min-width: 48rem) {
    dialog.whats-new {
      width: min(var(--c-layout-width-sheet), 100%);
      height: 100dvh;
      max-height: none;
      border-top: 0;
      border-left: var(--c-shape-line) solid var(--s-color-line);
      border-radius: 0;
    }
    dialog.whats-new[open] {
      margin: 0 0 0 auto;
    }
  }
  .whats-new .bar {
    position: sticky;
    top: 0;
    z-index: 1;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--c-space-2);
    padding: var(--c-space-1) min(var(--c-space-3), 12px) var(--c-space-1)
      min(var(--c-space-4), 16px);
    background: var(--s-color-bg);
    border-bottom: var(--c-shape-line-thin) solid var(--s-color-line-soft);
  }
  /* A bar of more than 25% of the sheet scrolls with the body (rule 6 of the sheet). */
  .whats-new.unpinned .bar {
    position: static;
  }
  .whats-new h2,
  .whats-new h3 {
    min-width: 0;
    margin: var(--c-space-2) 0;
    font-size: var(--c-type-size-section);
    line-height: var(--c-type-leading-section);
  }
  .whats-new h2 {
    font-weight: var(--c-type-weight-strong);
  }
  .whats-new h3 {
    margin: 0 0 var(--c-space-1);
    font-weight: var(--c-type-weight-control);
  }
  /* The sides do not grow with the text (rule 9 of the sheet). */
  .whats-new .body {
    padding: var(--c-space-2) min(var(--c-space-4), 16px) var(--c-space-5);
  }
  .whats-new section + section {
    margin-top: var(--c-space-6);
  }
  .whats-new ul {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  .whats-new li {
    display: flex;
    gap: var(--c-space-3);
    padding: var(--c-space-3) 0;
  }
  .whats-new li + li {
    border-top: var(--c-shape-line-thin) solid var(--s-color-line-soft);
  }
  /* The dot, at the height of the first line. */
  .whats-new li::before {
    content: '';
    flex: none;
    width: 0.5rem;
    height: 0.5rem;
    margin-top: calc((1lh - 0.5rem) / 2);
    border-radius: 50%;
    background: var(--s-color-accent);
  }
  .whats-new .older {
    margin: var(--c-space-3) 0 0;
    color: var(--s-color-text-muted);
    font-size: var(--c-type-size-small);
  }
  .whats-new button {
    font: inherit;
    font-weight: var(--c-type-weight-control);
    line-height: var(--c-type-leading-heading);
    color: var(--s-color-text);
    background: var(--s-color-card);
    flex: none;
    min-width: var(--c-size-target);
    min-height: var(--c-size-target);
    max-width: 100%;
    padding: var(--c-space-2) min(var(--c-space-4), 16px);
    border: var(--c-shape-line) solid var(--s-color-line);
    border-radius: var(--c-shape-radius-control);
    cursor: pointer;
  }
  .whats-new .bar button {
    min-height: var(--c-size-control);
  }
  .whats-new button.primary {
    width: 100%;
    min-height: var(--c-size-control-large);
    margin-top: var(--c-space-5);
    font-size: var(--c-type-size-lead);
    background: var(--s-color-accent);
    border-color: var(--s-color-accent);
    color: var(--s-color-on-accent);
    box-shadow: var(--c-elev-action);
  }
  .whats-new :focus-visible {
    outline: var(--c-shape-focus-width) solid var(--s-color-accent);
    outline-offset: var(--c-shape-focus-gap);
  }
  @media (hover: hover) {
    .whats-new button:hover {
      border-color: var(--s-color-text);
    }
  }
  @media (forced-colors: active) {
    dialog.whats-new {
      border: var(--c-shape-line) solid CanvasText;
    }
    dialog.whats-new::backdrop {
      background: var(--c-color-scrim, Canvas);
      opacity: 0.7;
    }
    /* A system button (see app.css). */
    .whats-new button.primary {
      color: ButtonText;
      background: ButtonFace;
      border-color: ButtonBorder;
    }
    /* The dot is a decoration, so it does not take `Highlight`. */
    .whats-new li::before {
      background: CanvasText;
    }
  }
  /* Motion 11 (docs/design-standard/motion.md), as in "Report a problem". */
  @media (prefers-reduced-motion: no-preference) {
    dialog.whats-new[open] {
      --_motion-from: translateY(100%);
      --_motion-o: 1;
      animation: from var(--c-motion-sheet) var(--c-ease-enter) both;
    }
    dialog.whats-new[open]::backdrop {
      animation: fade var(--c-motion-sheet) var(--c-ease-fade) both;
    }
    .whats-new button {
      transition: transform var(--c-motion-press) var(--c-ease-enter);
    }
    .whats-new button:active {
      position: relative;
      transform: scale(var(--c-motion-press-scale));
    }
    .whats-new button:active::after {
      content: '';
      position: absolute;
      inset: -7%;
    }
    @media (min-width: 48rem) {
      dialog.whats-new[open] {
        --_motion-from: translateX(100%);
      }
    }
  }
  @media (prefers-reduced-motion: reduce) {
    dialog.whats-new[open],
    dialog.whats-new[open]::backdrop {
      animation: fade var(--c-motion-fade) var(--c-ease-fade) both;
    }
  }
</style>
