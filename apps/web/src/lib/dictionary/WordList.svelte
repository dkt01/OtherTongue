<!--
  The word list of the landing page (spec dictionary.md section 16). It is a lazy chunk of its own:
  the screens load it with `import()`.
-->
<script module lang="ts">
  import { readPlace, rowOf } from './place';
  import { HISTORY_KEY, wordRow, words, type Visit } from './view';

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

  /**
   * The field of the saved position. Not an import of the value: the screen chunk then grows, and it
   * has no room (spec section 9). The type stops the build if the 2 names differ.
   */
  const SCROLL: typeof import('../layout/scroll-memory').SCROLL_KEY = 'otScroll';

  /** The rows of one step (spec section 16.3, rule 2). */
  const STEP = 20;

  /**
   * The focus after "Back" and "Forward" to the word list (spec section 16.5, rule 3). The row of
   * the place gets it. With no place, or with a word that is not in the list any more, the title of
   * the page gets it. The focus does not leave the field, the check box or a button.
   *
   * The list calls this at no time. `focusOpened` of `DictionaryList.svelte` is the only code that
   * gives the focus after a move in the history, for the results and for the list. It calls this
   * one time for each move, after the words loaded, and not if the learner moved the focus in that
   * time. So a list that comes again in the same visit gives the focus to no control: after a
   * cleared field, a change of the check box or "Show all words".
   */
  export function focusPlace() {
    if (document.activeElement?.matches('input, button')) return;
    const saved = readPlace(history.state);
    // Only the rows of the list have the ID of a word, so the page is the place to look.
    const row = saved && rowOf(document.body, saved.id);
    (row || document.querySelector<HTMLElement>('main h1'))?.focus();
  }
</script>

<script lang="ts">
  import { tick, untrack } from 'svelte';
  import { PINNED_SHARE } from '../layout/pinned';
  import type { PlaceBox } from '../layout/scroll-memory';
  import { PANES_MEDIA } from '../path/places';
  import { plainClick } from '../path/plain-click';
  import type { Word } from './data';
  import {
    edgeOf,
    findWord,
    placeNow,
    placeOf,
    positionAfterLayout,
    positionOf,
    writePlace,
    type Place,
  } from './place';
  import ResultRow from './ResultRow.svelte';
  import type { LetterGroup } from './word-list';

  let {
    groups,
    onlyLearned,
    visit,
    onopen,
    onshowall,
  }: {
    groups: LetterGroup<Word>[];
    onlyLearned: boolean;
    /** The page that shows. Its entry is beside the list, or in place of it on a phone. */
    visit: Visit;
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

  /** The list. Not a state: only functions that start from an event or an effect read it. */
  // svelte-ignore non_reactive_update
  let root: HTMLElement | undefined;
  let rendered = $state(STEP);
  /** All rows are in the DOM. They stay there, also when a new word comes (spec 16.3, rule 1). */
  let done = $state(false);
  const total = $derived(groups.reduce((sum, group) => sum + group.words.length, 0));

  /** Each step is a task of its own, so the browser can paint and take input between two steps. */
  $effect(() => {
    // A list with no word yet is not done: its words also come in steps.
    if (done || !total) return;
    if (rendered >= total) {
      // The letter parts lose their estimated height now. After a jump or a return to a place, the
      // parts above get lower, so the list holds the row in view at its place (spec 16.3, rule 4).
      if (near[0] >= 0) hold();
      done = true;
      return;
    }
    const timer = setTimeout(() => (rendered += STEP));
    return () => clearTimeout(timer);
  });

  /**
   * The target of the last jump or of the last return to a place: the place in `groups` of its
   * letter, and a number of rows. That letter part gets these rows in one task, before the steps get
   * to it: from the first word of the letter to 20 rows after the target (spec 16.3, rule 4). The
   * target of a jump is the first word of the letter. The target of a return is the row of the place.
   */
  let near = $state.raw<[part: number, rows: number]>([-1, 0]);

  const parts = $derived.by(() => {
    /** The rows that the steps still give, from the first letter on. */
    let fromSteps = rendered;
    /** The rows that the target still gives, from its letter on. The letters before it get none. */
    let fromTarget = 0;
    return groups.map(({ letter, words: all }, index) => {
      if (index === near[0]) fromTarget = near[1];
      const shown = done ? all : all.slice(0, Math.max(0, fromTarget, fromSteps));
      fromSteps -= all.length;
      fromTarget -= all.length;
      return { letter, count: all.length, shown };
    });
  });

  const links = () => [...(root?.querySelectorAll<HTMLElement>('a.result') ?? [])];

  /**
   * The page shows an entry of the history, or the list comes into the page (spec section 16.5).
   * If that entry has a place, the letter part of its row gets its rows in this task. The scroll
   * memory then asks for the position of the row and moves the page (`keepPlace`). The list gives
   * the focus to no control here: `focusPlace` says who does.
   */
  function arrive() {
    const saved = readPlace(history.state);
    const found = saved && findWord(groups, saved.id, STEP);
    if (found) {
      near = found;
      // A list that comes into the page renders only these rows in its first task.
      if (!root) rendered = 0;
    }
  }

  /**
   * The list and the scroll memory work together (spec section 16.5, rules 2 and 5):
   * - The scroll memory is the only code that moves the page to a goal. It asks the list for the
   *   position of its place (`at`).
   * - The place belongs to the saved position of the page. So the list has no timer and no scroll
   *   listener of its own: the scroll memory calls `write` each time it saved a position, in the
   *   same task. It saves when a scroll rests, at a click, when the page goes away, and when a
   *   new history entry gets its first position. It saves no position while it goes to a goal, so
   *   the list writes no place during a return.
   * - The list is not in view on the entry page of a phone. It gives no position and writes no
   *   place there.
   *
   * A search and a change of the check box remove the place: the list then starts at its first
   * letter.
   */
  function keepPlace(list: HTMLElement) {
    // The first row in view at the last saved position. The place can be another row: the row of an
    // opened word. A new layout needs the first row, and only the old layout could give it.
    let first: [position: unknown, place?: Place] | undefined;
    const at = (layout?: boolean) => {
      if (list.closest('[hidden]')) return;
      const saved = readPlace(history.state);
      if (layout) {
        const same = first && first[0] === history.state?.[SCROLL];
        return positionAfterLayout(list, same ? first![1] : saved);
      }
      return saved && positionOf(list, saved);
    };
    const write = () => {
      if (list.closest('[hidden]')) return;
      writePlace(placeNow(list, readPlace(history.state)));
      first = [history.state?.[SCROLL], placeNow(list)];
    };
    const changed = ({ target }: Event) => {
      if ((target as Element).matches('#dictionary-search, [data-focus="only-learned"]')) {
        writePlace();
      }
    };
    const box = list.closest<PlaceBox>('main');
    // No page shell: no part of the page scrolls.
    if (!box) return;
    // A change between 1 and 2 columns gives the rows new heights: with no entry open, the page
    // goes to the place again (spec section 16.5, rule 7.11). With an entry open, the page goes to
    // its top (DictionaryPage.svelte).
    const panes = window.matchMedia?.(PANES_MEDIA);
    const relayout = () => {
      if (!visit.entryId) box.otLayout?.();
    };
    panes?.addEventListener('change', relayout);
    box.otPlace = at;
    box.otSaved = write;
    addEventListener('input', changed, true);
    return () => {
      // The list of a change of the check box can come before this one goes away.
      if (box.otPlace === at) box.otPlace = box.otSaved = undefined;
      removeEventListener('input', changed, true);
      panes?.removeEventListener('change', relayout);
    };
  }

  /**
   * The learner opens a word: its row is the place of the page that the learner leaves (spec
   * section 16.5, rule 2). In 2 columns, the list stays beside the entry. The history entry of
   * that entry gets the place when the scroll memory gives it its first position (`keepPlace`).
   */
  function open(id: string) {
    const row = rowOf(root!, id);
    if (row) writePlace(placeOf(root!, row));
    onopen(id);
  }

  /** "Show all words" changes the check box, so it removes the place too. */
  function showAll() {
    writePlace();
    onshowall();
  }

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
    const edge = edgeOf(root);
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
        const next = [...before.slice(held + 1), ...before.slice(0, held).reverse()];
        next.find((link) => link.isConnected)?.focus();
      }
    });
  }

  let first = true;
  $effect.pre(() => {
    void groups;
    if (first) first = false;
    else untrack(hold);
  });

  /**
   * The letter heading stays at the top of the part that scrolls only while the bars and one
   * heading take 50% or less of the visible viewport height. The heading stops first: the bars stay
   * (docs/design-standard/layout-navigation.md, "Pinned parts", rule 9). The bars take the height
   * of the page shell that `main` does not have. The class `pins` says that the heading has room.
   * The style sheet pins the heading only if the page shell also pins its bars (dictionary.css).
   */
  function pin(list: HTMLElement) {
    const shell = list.closest('[data-pinned]');
    // No page shell: nothing is pinned.
    if (!shell) return;
    const main = shell.querySelector('main')!;
    // A pinch zoom does not change this height, and the system keyboard makes it smaller.
    const view = visualViewport!;
    // Not `offsetHeight`, which is a whole number: at 130% text the heights have decimal places.
    const height = (element: Element) => element.getBoundingClientRect().height;
    const fit = () =>
      list.classList.toggle(
        'pins',
        height(shell) - height(main) + height(list.querySelector('h2')!) <=
          view.height * view.scale * PINNED_SHARE,
      );
    // A change of the text size or of the window changes the height of `main`. So does the shell,
    // when it pins its bars or lets them go.
    const sizes = new ResizeObserver(fit);
    sizes.observe(main);
    view.addEventListener('resize', fit);
    return () => {
      sizes.disconnect();
      view.removeEventListener('resize', fit);
    };
  }

  /**
   * A row that gets the focus from the keyboard stops below the pinned heading of its letter, with
   * its focus ring in view (WCAG 2.4.11). The row has a `scroll-margin-top` of the height of that
   * heading (dictionary.css). Firefox does not read a scroll margin when the focus moves, and it
   * does not show a control in a letter part that it did not draw yet. So the list asks for the
   * scroll, for each control of the list and of the sheet. A press of a pointer does not move the
   * list under the pointer. A close of the sheet does not move it too: the heading button then takes
   * the focus again while the sheet is not open and `from` still has its letter.
   */
  function reveal(event: FocusEvent) {
    const control = event.target as HTMLElement;
    if (!control.matches(':focus-visible') || (from && !sheet.open)) return;
    const part = control.closest<HTMLElement>('.letter-part');
    if (part) measure(part);
    control.scrollIntoView({ block: 'nearest' });
  }

  /**
   * Writes the height of the first element of a part to `--_head`, for dictionary.css: the heading
   * of a letter part, or the bar of the sheet. Not `offsetHeight`, which is a whole number: at 200%
   * text the heights have decimal places. A part that is not drawn gives 0.
   */
  function measure(part: HTMLElement) {
    const { height } = part.firstElementChild!.getBoundingClientRect();
    part.style.setProperty('--_head', `${height}px`);
    return height;
  }

  /** The letter of the heading that opened the sheet "Go to a letter". Empty: no sheet. */
  let from = $state('');
  /** The heading button that takes the focus when the sheet closes. */
  let opener: HTMLElement;
  let sheet: HTMLDialogElement;
  /**
   * Where a press started. The bar and the letters fill the sheet, so only a place on the scrim
   * gives the dialog.
   */
  let pressed: EventTarget | null;

  /**
   * An open sheet keeps the page inert, also when the list is not in view. So the sheet goes away
   * when the page shows another entry or no entry: after a move in the history, the entry page of
   * a phone is there in place of the list (spec section 16.6, rule 4). It goes away in the step of
   * that change, with no event `close`: the new page then gives the focus to its heading or to a
   * row, and the heading button does not take it. A listener for `popstate` would come too late:
   * the page reads the new address first, and its focus would go to an inert page.
   */
  $effect.pre(() => {
    // Each visit runs this again.
    void visit;
    untrack(() => {
      from = '';
      arrive();
    });
  });

  /**
   * A press on a letter of the sheet. The start of the letter part goes to the top of the part
   * that scrolls, with no motion. Not its heading: a pinned heading is not at its place in the
   * list. Then the sheet closes, and the heading button of the letter takes the focus as after each
   * close: the list does not move a second time (spec section 16.6, rule 5). The address and the
   * history do not change.
   */
  function jump(index: number) {
    // The first child of the list is the link "Skip the word list".
    const part = root!.children[index + 1]!;
    opener = part.querySelector('button')!;
    near = [index, STEP + 1];
    sheet.close();
    part.scrollIntoView();
  }

  /** "Skip the word list": to the first control after the last word (spec 16.6, rule 6). */
  const skip = plainClick(() => {
    // Each word is a link with an address, so the last word is in this list.
    const controls = [...document.querySelectorAll<HTMLElement>('a[href], button, input')];
    controls
      .slice(controls.indexOf(links().at(-1)!) + 1)
      .find((control) => control.checkVisibility?.() !== false)
      ?.focus();
  });
</script>

<!-- A screen reader does not say one capital letter clearly, so the name has "Letter". The name is
     text that is not in view, with no `aria-label`. The texts in view are in it, in their order. -->
{#snippet texts(letter: string, count: number, action: string)}
  <span class="visually-hidden">
    {letter === 'Other' ? '' : 'Letter '}{letter}, {words(count)}{action}
  </span>
  <span class="letter" aria-hidden="true">{letter}</span>
  <span class="count" aria-hidden="true">{words(count)}</span>
{/snippet}

{#if total > 0}
  <div
    class="word-list"
    class:loading={!done}
    bind:this={root}
    onfocusin={reveal}
    {@attach entrance}
    {@attach pin}
    {@attach keepPlace}
  >
    <a class="button skip" href="#content" onclick={skip}>Skip the word list</a>
    {#each parts as { letter, count, shown } (letter)}
      <div class="letter-part" style:--_words={count}>
        <!-- A list with fewer than 20 words has plain letter headings: it needs no way to a far
             letter (spec section 16.6, rule 2). -->
        {#if total >= 20}
          <h2>
            <button
              type="button"
              class="letter-head"
              onclick={(event) => {
                opener = event.currentTarget;
                from = letter;
              }}
            >
              {@render texts(letter, count, '. Go to a letter')}
              <!-- The grid icon. Not in Icon.svelte: only this button has it. -->
              <span class="go" aria-hidden="true">
                <svg class="icon" viewBox="0 0 24 24">
                  <path d="M4.5 4.5h6v6h-6zm9 0h6v6h-6zm-9 9h6v6h-6zm9 0h6v6h-6z" />
                </svg>
                Go to a letter
              </span>
            </button>
          </h2>
        {:else}
          <h2 class="letter-head">{@render texts(letter, count, '')}</h2>
        {/if}
        <!-- WebKit drops the role of a list with no marker, so the role is written. -->
        <ul class="results" role="list">
          {#each shown as { word, learned } (word.id)}
            <li>
              <ResultRow
                word={wordRow(word, learned)}
                current={visit.entryId === word.id}
                learnedTag={!onlyLearned}
                onopen={open}
              />
            </li>
          {/each}
        </ul>
      </div>
    {/each}
    {#if onlyLearned}
      <p class="muted list-end">Words that you learn in a lesson come here.</p>
      <button type="button" class="button" onclick={showAll}> Show all words </button>
    {/if}
    {#if from}
      <!--
        The sheet "Go to a letter": a native modal dialog (spec section 16.6, rule 4). The Escape
        key, "Close" and a press that starts and ends on the scrim close it. Then the heading button
        has the focus again, and the list did not move. The target of a `click` does not say where
        a press ended: it is also the dialog after a press that starts on the scrim and ends in the
        sheet. So the sheet reads the 2 ends of the press. A tap gives the same 2 events. Only the
        main button of a mouse closes the sheet.

        The sheet measures its bar at each change of the size of the bar, for the style sheet. A
        bar with no height is not drawn: the window got narrow, and the page now has the entry in
        place of the list. The sheet then closes. The heading button is not in view and cannot take
        the focus, so the title of the page takes it, as for each control that a change of the
        layout takes away (DictionaryPage.svelte).
      -->
      <dialog
        class="jump"
        aria-labelledby="letters"
        {@attach (dialog) => {
          (sheet = dialog).showModal();
          const sizes = new ResizeObserver(() => {
            // A sheet that is not open has no height too: the learner closed it.
            if (measure(dialog) || !dialog.open) return;
            dialog.close();
            document.querySelector<HTMLElement>('main h1')?.focus();
          });
          sizes.observe(dialog.firstElementChild!);
          return () => sizes.disconnect();
        }}
        onmousedown={(event) => (pressed = event.target)}
        onmouseup={(event) =>
          !event.button && pressed === sheet && event.target === sheet && sheet.close()}
        onclose={() => {
          opener.focus({ preventScroll: true });
          from = '';
        }}
      >
        <div class="bar">
          <h2 id="letters">Go to a letter</h2>
          <button type="button" onclick={() => sheet.close()}>Close</button>
        </div>
        <ul role="list">
          {#each parts as { letter, count }, index (letter)}
            <li>
              <button type="button" aria-current={letter === from} onclick={() => jump(index)}>
                {@render texts(letter, count, '')}
              </button>
            </li>
          {/each}
        </ul>
      </dialog>
    {/if}
  </div>
{:else if onlyLearned}
  <!-- No heading, no zero and no empty box: the status line says why (spec section 16.4). -->
  <button type="button" class="button" data-focus="show-all-empty" onclick={showAll}>
    Show all words
  </button>
{/if}
