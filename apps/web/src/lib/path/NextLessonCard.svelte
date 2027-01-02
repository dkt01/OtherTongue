<!--
  The next-lesson card: the first item of Learn and of Script
  (docs/design-standard/components/learning.md, "Next-lesson card"). It names the next lesson and
  opens it. The card is not a link: the button is the one control. The large letter behind the text
  is the letter of the language skin (docs/design-standard/motifs.md, "Slots"). It is a
  decoration. On a festival day, the card drawing of the festival takes its place: the root element
  then has `data-festival`, and the page has the symbol `f-motif-card`
  (../festival/store.svelte.ts).
-->
<script lang="ts">
  import { fitCardWord } from './card-word';
  import type { CourseLesson } from './course';
  import PathIcon from './PathIcon.svelte';
  import { plainClick } from './plain-click';
  import { lessonPath } from './routes';
  import { DRAFT_LESSON, type CardWord } from './view';

  let {
    lesson,
    lead,
    openLabel,
    word,
    second = false,
    lang,
    letter,
    onopen,
  }: {
    lesson: CourseLesson;
    /** The small line at the top: "Next lesson · Unit 3 · Lesson 8 · Speech". */
    lead: string;
    openLabel: string;
    /** A lesson with no new word has no word on its card. */
    word: CardWord | undefined;
    /** The card of the place Script has the second color. */
    second?: boolean;
    /** The language of the word. The romanization has the same language with `-Latn`. */
    lang: string;
    /** The letter of the language skin, for the drawing. */
    letter: string;
    onopen: (id: string) => void;
  } = $props();
</script>

<div class={['ncard', { second }]}>
  <span class="ncard-art" aria-hidden="true">
    <span {lang}>{letter}</span><svg><use href="#f-motif-card" /></svg>
  </span>
  <p class="ncard-kicker">{lead}</p>
  {#if word}
    <!-- A new element for a new word, so that the fit measures the word that shows. -->
    {#key word.script}
      <p class="ncard-word" {lang} {@attach fitCardWord(word.clusters)}>{word.script}</p>
    {/key}
    {#if word.romanization || word.meaning}
      <p class="ncard-help">
        {#if word.romanization}
          <span class="ncard-rom" lang="{lang}-Latn">{word.romanization}</span>
        {/if}
        {#if word.meaning}
          <span class="ncard-meaning">{word.romanization ? '· ' : ''}{word.meaning}</span>
        {/if}
      </p>
    {/if}
  {/if}
  <h2 class="ncard-title" tabindex="-1" data-focus="next-heading">{lesson.title}</h2>
  {#if lesson.draft}
    <p class="ncard-draft"><PathIcon name="alert" /><span>{DRAFT_LESSON}</span></p>
  {/if}
  <a
    class="ncard-open"
    data-focus="next-open"
    href={lessonPath(lesson.id)}
    onclick={plainClick(() => onopen(lesson.id))}
  >
    {openLabel}
  </a>
</div>

<style>
  .ncard {
    --_fill: var(--s-color-accent);
    --_text: var(--s-color-on-accent);
    --_art: var(--s-color-accent-faint);
    --_action: var(--s-color-accent-text);
    /* The side padding does not grow with the text, so the word has the same room at 200% text. */
    --_side: min(var(--c-space-4), 16px);
    /* The size and the place of the drawing are measures of this component only. */
    --_art-size: 11rem;
    --_art-out-side: -0.75rem;
    --_art-out-end: -3.5rem;
    position: relative;
    /* The word reads the width of the card, less its side paddings, as 100cqi. */
    container-type: inline-size;
    box-sizing: border-box;
    display: grid;
    gap: var(--c-space-2);
    justify-items: start;
    margin: 0;
    padding: var(--c-space-4) var(--_side) var(--c-space-5);
    /* No edge. With forced colors, the edge shows. */
    border: var(--c-shape-line) solid transparent;
    border-radius: var(--c-shape-radius-card);
    background: var(--_fill);
    color: var(--_text);
    box-shadow: var(--c-elev-card);
    font-family: var(--c-type-font);
    font-size: var(--c-type-size-body);
    line-height: var(--c-type-leading-body);
  }

  .ncard.second {
    --_fill: var(--s-color-second);
    --_text: var(--s-color-bg);
    --_art: var(--s-color-second-faint);
    --_action: var(--s-color-second);
  }

  /* The drawing is in a layer that cuts it at the edge of the card. The card cuts no text. */
  .ncard-art {
    position: absolute;
    inset: 0;
    overflow: hidden;
    border-radius: inherit;
    pointer-events: none;
  }

  .ncard-art > span {
    position: absolute;
    inset-inline-end: var(--_art-out-side);
    inset-block-end: var(--_art-out-end);
    color: var(--_art);
    font-family: var(--s-script-font);
    font-size: var(--_art-size);
    font-weight: var(--c-type-weight-strong);
    line-height: 1;
  }

  /*
   * The slot `f-motif-card`, 9.5rem. The drawing has the one color of the letter, so a festival
   * adds no color pair (docs/design-standard/festivals.md, "The declared case").
   */
  .ncard-art > svg {
    display: none;
    position: absolute;
    inset-inline-end: -0.25rem;
    inset-block-end: -0.75rem;
    width: 9.5rem;
    height: 9.5rem;
    fill: var(--_art);
    stroke: var(--_art);
  }

  :global(:root[data-festival]) .ncard-art > svg {
    display: block;
  }

  :global(:root[data-festival]) .ncard-art > span {
    display: none;
  }

  /* Each other part is on top of the drawing. */
  .ncard > :not(.ncard-art) {
    position: relative;
    min-width: 0;
    max-width: 100%;
    margin: 0;
  }

  .ncard .ncard-kicker {
    color: inherit;
    font-size: var(--c-type-size-label);
    font-weight: var(--c-type-weight-control);
    letter-spacing: 0.02em;
    line-height: var(--c-type-leading-dense);
    text-transform: uppercase;
  }

  /*
   * The word is `--c-script-size-card`, or 13% of the card width in a narrow card. The fit rule
   * makes a long word smaller, but not smaller than `--s-script-size-min`. card-word.ts gives
   * --_clusters, and it lets a word that is still too wide scroll in its box.
   */
  .ncard .ncard-word {
    --_top: min(
      calc(var(--c-script-size-card) * var(--s-script-scale)),
      calc(13cqi + 0.26 * var(--_side))
    );
    justify-self: stretch;
    font-size: clamp(
      var(--s-script-size-min),
      calc(100cqi / (var(--_clusters, 1) * var(--s-script-cluster))),
      var(--_top)
    );
    font-weight: var(--c-type-weight-emphasis);
    line-height: var(--s-script-leading);
    /* A line breaks only between words. A word is never split. */
    overflow-wrap: normal;
    word-break: normal;
  }

  /* card-word.ts sets the mark. */
  .ncard .ncard-word:global([data-scrolls]) {
    overflow-x: auto;
  }

  .ncard .ncard-help {
    font-size: var(--c-type-size-lead);
    font-weight: var(--c-type-weight-control);
    line-height: var(--c-type-leading-dense);
    overflow-wrap: anywhere;
  }

  /* `:lang(te)` in app.css also matches romanized text. Only script text is larger. */
  .ncard .ncard-rom {
    font-family: var(--c-type-font);
    font-size: inherit;
    line-height: inherit;
  }

  .ncard-meaning {
    font-weight: var(--c-type-weight-meta);
  }

  .ncard .ncard-title {
    font-size: var(--c-type-size-strong);
    font-weight: var(--c-type-weight-control);
    line-height: var(--c-type-leading-heading);
    overflow-wrap: anywhere;
  }

  /* The draft banner (docs/design-standard/components/feedback.md, "Draft banner"). */
  .ncard .ncard-draft {
    box-sizing: border-box;
    display: flex;
    align-items: flex-start;
    gap: var(--c-space-2);
    justify-self: stretch;
    padding: var(--c-space-2) var(--c-space-3);
    border: var(--c-shape-line) dashed var(--c-color-draft);
    border-radius: var(--c-shape-radius-small);
    background: var(--c-color-draft-fill);
    color: var(--c-color-draft);
    font-weight: var(--c-type-weight-emphasis);
    line-height: var(--c-type-leading-dense);
  }

  /* The button "On the next-lesson card", large (docs/design-standard/components/actions.md). */
  .ncard .ncard-open {
    box-sizing: border-box;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-height: var(--c-size-control-large);
    padding: var(--c-space-2) var(--c-space-6);
    border: var(--c-shape-line) solid var(--s-color-card);
    border-radius: var(--c-shape-radius-control);
    background: var(--s-color-card);
    color: var(--_action);
    font-size: var(--c-type-size-lead);
    font-weight: var(--c-type-weight-control);
    line-height: var(--c-type-leading-heading);
    text-align: center;
    text-decoration: none;
    overflow-wrap: anywhere;
    transition: transform var(--c-motion-press) var(--c-ease-enter);
  }

  @media (hover: hover) {
    .ncard .ncard-open:hover {
      border-color: var(--s-color-text);
    }
  }

  .ncard .ncard-open:active {
    transform: scale(var(--c-motion-press-scale));
  }

  /* On the fill of the card, the focus ring is the text color of the card. */
  .ncard .ncard-open:focus-visible,
  .ncard .ncard-title:focus-visible,
  .ncard .ncard-word:focus-visible {
    outline: var(--c-shape-focus-width) solid var(--_text);
    outline-offset: var(--c-shape-focus-gap);
  }

  /* Nothing changes size. The pressed button has the hover look. */
  @media (prefers-reduced-motion: reduce) {
    .ncard .ncard-open {
      transition: none;
    }

    .ncard .ncard-open:active {
      transform: none;
      border-color: var(--s-color-text);
    }
  }

  @media (forced-colors: active) {
    .ncard {
      --_fill: Canvas;
      --_text: CanvasText;
      border-color: CanvasText;
    }

    .ncard-art {
      display: none;
    }

    /* A button is a system button, as the main button of each page is (app.css). */
    .ncard .ncard-open {
      border-color: ButtonBorder;
      background: ButtonFace;
      color: ButtonText;
    }
  }
</style>
