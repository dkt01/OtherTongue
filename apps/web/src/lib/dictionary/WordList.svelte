<!--
  The word list of the landing page (spec dictionary.md section 16). It is a lazy chunk of its own:
  the screens load it with `import()`.
-->
<script module lang="ts">
  import { HISTORY_KEY, wordRow, words } from './view';

  /** The message of the status line (spec section 16.4). */
  export function listStatus(
    { count, learnedDigit }: { count: number; learnedDigit: boolean },
    onlyLearned: boolean,
    unread = false,
  ): string {
    if (count) return `${words(count, onlyLearned ? 'learned ' : '')}, A to Z.`;
    if (!onlyLearned) return '';
    if (unread) return 'Your learned words could not be read.';
    const none = learnedDigit
      ? 'No learned words to show here yet.'
      : 'You have no learned words yet.';
    return `${none} Words that you learn in a lesson come here.`;
  }

  /** Marks a history entry whose list was on screen: its entrance does not play again. */
  const SHOWN = 'otListShown';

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

  /**
   * The entrance plays at the first show of a visit (spec section 16.4, rule 9): not after "Back",
   * a change of the check box, a search or a cleared field. Each of these has a mark or a saved
   * state in the history entry. Not when the first word comes to an empty list during the visit.
   */
  const arrival =
    untrack(() => groups.length > 0) && !history.state?.[SHOWN] && !history.state?.[HISTORY_KEY];
  if (!history.state?.[SHOWN]) history.replaceState({ ...history.state, [SHOWN]: true }, '');

  /**
   * Motion 16: the first 8 parts of the list rise, one after the other. The class goes away with
   * the end of the motion or with a press, so that a list that comes back into view does not move.
   */
  function entrance(list: HTMLElement) {
    // A list beside no screen (the entry page of a phone) is not in view.
    if (!arrival || list.closest('[hidden]')) return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    // Not a part below the window or below `main`, which ends at the bar of a pinned page. Firefox
    // does not run the motion of a part below the window, so it would have no end.
    const bottom = Math.min(
      innerHeight,
      list.closest('main')?.getBoundingClientRect().bottom ?? innerHeight,
    );
    const first = [...list.querySelectorAll<HTMLElement>('h2, li')]
      .slice(0, 8)
      .filter((part) => part.getBoundingClientRect().top < bottom);
    const end = () => first.forEach((part) => part.classList.remove('enter'));
    first.forEach((part, index) => {
      part.style.setProperty('--_i', `${index}`);
      part.classList.add('enter');
    });
    first.at(-1)?.addEventListener('animationend', end, { once: true });
    list.addEventListener('click', end, { once: true });
  }

  let root = $state<HTMLElement>();
  let rendered = $state(STEP);
  /** All rows are in the DOM. They stay there, also when a new word comes (spec 16.3, rule 1). */
  let done = $state(false);
  const total = $derived(groups.reduce((sum, group) => sum + group.words.length, 0));

  /** Each step is a task of its own, so the browser can paint and take input between two steps. */
  $effect(() => {
    // A list with no word yet is not done: its words also come in steps.
    if (done || !total) return;
    if (rendered >= total) {
      done = true;
      return;
    }
    const timer = setTimeout(() => (rendered += STEP));
    return () => clearTimeout(timer);
  });

  const parts = $derived.by(() => {
    let left = rendered;
    return groups.map(({ letter, words: all }) => {
      const shown = done ? all : all.slice(0, Math.max(0, left));
      left -= all.length;
      return { letter, count: all.length, shown };
    });
  });

  const name = (letter: string, count: number) =>
    `${letter === 'Other' ? letter : `Letter ${letter}`}, ${words(count)}`;

  const links = () => [...(root?.querySelectorAll<HTMLElement>('a.result') ?? [])];

  /**
   * After a lesson or a sync changes the words (spec section 16.4, rule 6), the row in view and
   * the focus stay at the same place in the window. Not each browser does this, so the list moves
   * the scroll position itself. It does not scroll while the field or the check box has the focus
   * and is in view.
   */
  function hold() {
    const active = document.activeElement as HTMLElement | null;
    // A word arrived in the empty list: its button goes away, and the check box takes the focus.
    if (active?.dataset.focus === 'show-all-empty') {
      void tick().then(() => {
        if (!active.isConnected) {
          document.querySelector<HTMLElement>('[data-focus="only-learned"]')?.focus();
        }
      });
    }
    if (!root) return;
    const main = root.closest('main')!;
    const edge = Math.max(0, main.getBoundingClientRect().top);
    const inView = (element: HTMLElement) => {
      const { top, bottom } = element.getBoundingClientRect();
      return bottom > edge && top < innerHeight;
    };
    if (active?.matches('input') && inView(active)) return;
    const scroller = main.scrollHeight > main.clientHeight ? main : document.documentElement;
    const before = links();
    const held = before.indexOf(active!);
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
  <div class="word-list" class:loading={!done} bind:this={root} {@attach entrance}>
    <a class="button skip" href="#content" onclick={plainClick(skip)}>Skip the word list</a>
    {#each parts as { letter, count, shown } (letter)}
      <div class="letter-part" style:--_words={count}>
        <h2>
          <!-- A screen reader does not say one capital letter clearly, so the name has "Letter". -->
          <span class="visually-hidden">{name(letter, count)}</span>
          <span class="letter" aria-hidden="true">{letter}</span>
          <span class="count" aria-hidden="true">{words(count)}</span>
        </h2>
        <!-- WebKit drops the role of a list with no marker, so the role is written. -->
        <ul class="results" role="list">
          {#each shown as { word, learned } (word.id)}
            <li>
              <ResultRow
                word={wordRow(word, learned)}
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
{:else if onlyLearned}
  <!-- No heading, no zero and no empty box: the status line says why (spec section 16.4). -->
  <button type="button" class="button" data-focus="show-all-empty" onclick={onshowall}>
    Show all words
  </button>
{/if}
