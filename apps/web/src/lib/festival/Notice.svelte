<!--
  The festival notice (docs/design-standard/festivals.md, "The notice"; docs/specs/festivals.md
  sections 7 and 11): the one box of a festival day. It names the festival and says why the app
  looks different. It is on a Home page only, above the next-lesson card. It is a region with a
  heading. It is not a dialog and not a live region. "Close" hides it on this device until the date
  row of the festival ends. It reads the store, so it takes no property.
-->
<script lang="ts">
  import { tick } from 'svelte';
  import { notePath } from './note-link';
  import { LANGUAGE } from '../packs/id';
  import { plainClick } from '../path/plain-click';
  import { getSettings } from '../settings/settings.svelte';
  import { motifId } from './drawing';
  import { noticeName, tallLabel } from './notice-name';
  import { festival, focusAfterNotice, openNote } from './store.svelte';

  const settings = getSettings();
  const shown = $derived(festival.shown);
  const closed = $derived(!!shown && settings.get('festivalClosed').includes(shown.key));
  /** The name with its break points, for the heading and the button. */
  const name = $derived(shown ? noticeName(shown.id, shown.nameEn) : '');

  /**
   * "Close" hides the notice, and the item after the notice takes the focus. Safari gives a
   * pressed button no focus, so the focus moves for each press.
   */
  async function close(event: MouseEvent) {
    if (!shown) return;
    const page = (event.currentTarget as HTMLElement).closest('main') ?? document;
    void settings.set('festivalClosed', [...settings.get('festivalClosed'), shown.key]);
    await tick();
    focusAfterNotice(page);
  }
</script>

{#if shown && !closed}
  <section class="fnotice" aria-labelledby="festival-notice-name">
    <svg class="f-drawing" aria-hidden="true" focusable="false">
      <use href="#{motifId('tile')}" />
    </svg>
    <div class="fhead">
      <p class="kicker">{shown.expected ? 'Festival about now' : 'Festival today'}</p>
      <h2 id="festival-notice-name">{name}</h2>
      {#if shown.script}
        <p class="fscript">
          <span lang={LANGUAGE}>{shown.script}</span>
          {#if settings.get('showRomanization') && shown.romanization}
            <span class="roman" lang="{LANGUAGE}-Latn">{shown.romanization}</span>
          {/if}
        </p>
      {/if}
    </div>
    <p class="why">{shown.sentence}</p>
    <div class="actions">
      <a
        class="button"
        href={notePath(shown.id)}
        data-focus="festival-read"
        onclick={plainClick(() => openNote('festival-read'))}
        {@attach tallLabel}
      >
        Read about {name}
      </a>
      <button
        type="button"
        class="button quiet"
        aria-label="Close the {shown.nameEn} notice"
        onclick={close}
      >
        Close
      </button>
    </div>
  </section>
{/if}

<style>
  /*
   * A tile. The drawing is at the upper right. In a narrow notice it has the first row alone, at
   * the right, and the kicker and the name start below it (rule 7): the row breaks when the
   * kicker, the English name or one word of the name in the script does not fit beside the
   * drawing. So no text crosses the drawing.
   */
  .fnotice {
    display: flex;
    flex-flow: row-reverse wrap;
    justify-content: space-between;
    align-items: flex-start;
    gap: var(--c-space-1) var(--c-space-3);
    padding: var(--c-space-3);
    border: var(--c-shape-line) solid var(--s-color-line);
    border-radius: var(--c-shape-radius-card);
    background: var(--s-color-card);
  }

  .fnotice :is(p, h2) {
    margin: 0;
  }

  /* The slot `f-motif-tile`. The drawing is a decoration: it takes no pointer input. */
  .f-drawing {
    flex: none;
    width: 4.5rem;
    height: 4.5rem;
    pointer-events: none;
    user-select: none;
  }

  .fhead {
    flex: 1 1 auto;
    min-width: 0;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: var(--c-space-1);
  }

  /*
   * A name of 2 words in the script can use 2 lines beside the drawing. A word stays whole: the
   * row asks for the width of its longest word, and it is never wider than the notice.
   */
  .fscript {
    width: min-content;
    min-width: 100%;
    max-width: 100%;
  }

  /*
   * The romanization stays in one piece: if it does not fit beside the name in the script, all of
   * it goes to the next line. One word that is wider than the notice breaks, so the page does not
   * scroll to the side. Its width depends on the font of the device.
   */
  .roman {
    display: inline-block;
    max-width: 100%;
    overflow-wrap: break-word;
    color: var(--s-color-text-muted);
  }

  .why,
  .actions {
    flex: 0 0 100%;
    min-width: 0;
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: var(--c-space-2);
  }

  /* A long English name can break inside the word in the heading and in the button (rule 8). */
  h2 {
    font-size: var(--c-type-size-heading);
    font-weight: var(--c-type-weight-title);
    line-height: var(--c-type-leading-heading);
    overflow-wrap: anywhere;
  }

  .actions .button {
    min-width: 0;
    overflow-wrap: anywhere;
  }

  /* A label of more than 2 lines: the corners of a card (actions.md, "Button", rule 3). */
  .actions .button:global([data-tall]) {
    border-radius: var(--c-shape-radius-card);
  }

  /* Each festival drawing is hidden. The notice stays, with its edge (festivals.md, rule 10). */
  @media (forced-colors: active) {
    .f-drawing {
      display: none;
    }
  }
</style>
