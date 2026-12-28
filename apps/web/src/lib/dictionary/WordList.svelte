<!--
  The word list of the landing page (spec dictionary.md section 16). It is a lazy chunk of its own:
  the screens load it with `import()`.
-->
<script module lang="ts">
  /** The message of the status line. A list with no word has none here (spec section 16.4). */
  export function listStatus(count: number, onlyLearned: boolean): string {
    if (!count) return '';
    const learned = onlyLearned ? 'learned ' : '';
    return `${count} ${learned}${count === 1 ? 'word' : 'words'}, A to Z.`;
  }

  /** The rows of one step (spec section 16.3, rule 2). */
  const STEP = 20;
</script>

<script lang="ts">
  import { tick, untrack } from 'svelte';
  import { plainClick } from '../path/plain-click';
  import type { Word } from './data';
  import ResultRow from './ResultRow.svelte';
  import type { LetterGroup } from './word-list';

  let {
    groups,
    onlyLearned,
    current,
    onopen,
    onshowall,
  }: {
    groups: LetterGroup<Word>[];
    onlyLearned: boolean;
    /** The word of the entry beside the list. */
    current: string | null;
    onopen: (lexemeId: string) => void;
    onshowall: () => void;
  } = $props();

  let root = $state<HTMLElement>();
  let rendered = $state(STEP);
  /** All rows are in the DOM. They stay there, also when a new word comes (spec 16.3, rule 1). */
  let done = $state(false);
  const total = $derived(groups.reduce((sum, group) => sum + group.words.length, 0));

  /** Each step is a task of its own, so the browser can paint and take input between two steps. */
  $effect(() => {
    if (done) return;
    if (rendered >= total) {
      done = true;
      return;
    }
    const timer = setTimeout(() => (rendered += STEP));
    return () => clearTimeout(timer);
  });

  const parts = $derived.by(() => {
    let left = rendered;
    return groups.map(({ letter, words }) => {
      const shown = done ? words : words.slice(0, Math.max(0, left));
      left -= words.length;
      return { letter, count: words.length, shown };
    });
  });

  const name = (letter: string, count: number) =>
    `${letter === 'Other' ? letter : `Letter ${letter}`}, ${count} ${count === 1 ? 'word' : 'words'}`;

  const links = () => [...(root?.querySelectorAll<HTMLElement>('a.result') ?? [])];

  /**
   * A lesson or a sync changed the words (spec section 16.4, rule 6). The row in view and the focus
   * stay at the same place in the window. Not each browser does this, so the list moves the scroll
   * position itself. It does not scroll while the focus is in the field or on the check box.
   */
  function hold() {
    const active = document.activeElement as HTMLElement | null;
    if (!root || active?.matches('input')) return;
    const main = root.closest('main')!;
    const scroller = main.scrollHeight > main.clientHeight ? main : document.documentElement;
    const edge = Math.max(0, main.getBoundingClientRect().top);
    const before = links();
    const held = before.indexOf(active!);
    const inView = (link: HTMLElement) => {
      const { top, bottom } = link.getBoundingClientRect();
      return bottom > edge && top < innerHeight;
    };
    const anchor = held >= 0 && inView(before[held]!) ? before[held]! : before.find(inView);
    const top = anchor?.getBoundingClientRect().top;
    // Without this, a browser with scroll anchoring can move the page a second time.
    scroller.style.overflowAnchor = 'none';
    void tick().then(() => {
      if (anchor?.isConnected) {
        scroller.scrollTop += anchor.getBoundingClientRect().top - top!;
      }
      scroller.style.overflowAnchor = '';
      // The row with the focus went away: the next row takes it, or else the row before it.
      if (held >= 0 && !before[held]!.isConnected) {
        const near = [...before.slice(held + 1), ...before.slice(0, held).reverse()];
        near.find((link) => link.isConnected)?.focus();
      }
    });
  }

  let first = true;
  $effect.pre(() => {
    void groups;
    if (first) first = false;
    else untrack(hold);
  });

  /** "Skip the word list": to the first control after the last word (spec 16.6, rule 6). */
  function skip() {
    const last = links().at(-1)!;
    [...document.querySelectorAll<HTMLElement>('a[href], button, input')]
      .find(
        (control) =>
          last.compareDocumentPosition(control) & Node.DOCUMENT_POSITION_FOLLOWING &&
          !last.contains(control) &&
          control.checkVisibility?.() !== false,
      )
      ?.focus();
  }
</script>

{#if total > 0}
  <div class="word-list" class:loading={!done} bind:this={root}>
    <a class="button skip" href="#content" onclick={plainClick(skip)}>Skip the word list</a>
    {#each parts as { letter, count, shown } (letter)}
      <div class="letter-part" style:--_words={count}>
        <h2>
          <!-- A screen reader does not say one capital letter clearly, so the name has "Letter". -->
          <span class="visually-hidden">{name(letter, count)}</span>
          <span class="letter" aria-hidden="true">{letter}</span>
          <span class="count" aria-hidden="true">{count} {count === 1 ? 'word' : 'words'}</span>
        </h2>
        <!-- WebKit drops the role of a list with no marker, so the role is written. -->
        <ul class="results" role="list">
          {#each shown as { word, learned } (word.id)}
            <li>
              <ResultRow
                word={{
                  id: word.id,
                  script: word.script,
                  romanization: word.romanization_casual[0] ?? '',
                  gloss: word.gloss_en?.[0] ?? '',
                  unverified: word.verification === 'agent-checked',
                  ...(learned ? { learned } : {}),
                }}
                current={current === word.id}
                learnedTag={!onlyLearned}
                {onopen}
              />
            </li>
          {/each}
        </ul>
      </div>
    {/each}
    {#if onlyLearned}
      <p class="muted list-end">Words that you learn in a lesson come here.</p>
      <button type="button" class="button" data-focus="show-all-end" onclick={onshowall}>
        Show all words
      </button>
    {/if}
  </div>
{/if}
