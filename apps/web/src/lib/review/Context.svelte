<!--
  The facts about the word, marked as context (section 6). The reviewer can hide the
  romanization and the English, and the device keeps that choice. `hidden` names the fields that
  the card asks about (section 6, rule 2).
-->
<script lang="ts">
  import type { ContextRecord } from '../api/client';
  import Icon from '../player/Icon.svelte';
  import { getSettings } from '../settings/settings.svelte';
  import { canShowEnglish, REGISTER_LABELS, type HiddenField } from './cards';

  let {
    records,
    hidden,
    list,
  }: {
    records: ContextRecord[];
    hidden: ReadonlySet<HiddenField>;
    /** The card is a list: its words are smaller, so the questions stay near. */
    list: boolean;
  } = $props();

  // The same two settings as the lessons.
  const settings = getSettings();
  const show = $derived({
    romanization: settings.get('showRomanization'),
    english: settings.get('showEnglish'),
  });
</script>

<section aria-label="Context" class="context" class:many={list && records.length > 1}>
  <p class="kicker">Context. It is not part of the question.</p>
  <div class="switches">
    {#if !hidden.has('romanizations')}
      <button
        type="button"
        class="chip"
        aria-pressed={show.romanization}
        onclick={() => void settings.set('showRomanization', !show.romanization)}
      >
        {#if show.romanization}<Icon name="check" />{/if}
        Show romanization
      </button>
    {/if}
    {#if canShowEnglish(records, hidden)}
      <button
        type="button"
        class="chip"
        aria-pressed={show.english}
        onclick={() => void settings.set('showEnglish', !show.english)}
      >
        {#if show.english}<Icon name="check" />{/if}
        Show English
      </button>
    {/if}
  </div>
  {#each records as record, at (at)}
    <div class="record">
      {#if !hidden.has('script')}
        <p class="word" class:sentence={record.type === 'example'} lang="te">{record.script}</p>
      {/if}
      {#if show.romanization && !hidden.has('romanizations') && record.romanizations.length > 0}
        <p lang="te-Latn">{record.romanizations.join(', ')}</p>
      {/if}
      {#if show.english && !hidden.has('meanings_en')}
        <p>{record.meanings_en.join(', ')}</p>
      {/if}
      {#if !hidden.has('register')}
        <p class="small">How formal it is now: <b>{REGISTER_LABELS[record.register]}</b></p>
      {/if}
      {#if record.example && !hidden.has('example')}
        <p class="example">
          <span class="muted">Example:</span>
          <span lang="te">{record.example.script}</span>
          {#if show.english}<span class="english">{record.example.translation_en}</span>{/if}
        </p>
      {/if}
    </div>
  {/each}
</section>

<style>
  .context {
    border: var(--c-shape-line-thin) solid var(--s-color-line-soft);
    border-radius: var(--c-shape-radius-small);
    background: var(--s-color-surface);
    padding: 0.375rem var(--c-space-3);
    margin: var(--c-space-2) 0 var(--c-space-3);
  }
  .context p {
    margin: var(--c-space-1) 0;
  }
  /* A switch of the portal is a target of the portal. Its label can use 2 lines. */
  .switches .chip {
    min-height: var(--c-size-target-portal);
  }
  .record + .record {
    border-top: var(--c-shape-line-thin) solid var(--s-color-line-soft);
  }
  /* 12% of the width of the open card (QuestionSet.svelte), so that a word stays whole. */
  .word:lang(te) {
    font-size: min(var(--c-script-size-grid), 12cqi);
    font-weight: var(--c-type-weight-emphasis);
  }
  .word.sentence:lang(te) {
    font-size: var(--c-script-size-list);
    font-weight: 400;
  }
  .english {
    display: block;
  }
  /* Each record takes a line or two, not a screen of its own. */
  .many .record {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    column-gap: var(--c-space-3);
  }
  .many .word:lang(te) {
    font-size: var(--c-script-size-list);
  }
  .many .example {
    flex-basis: 100%;
  }
</style>
