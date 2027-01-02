// The notice of "Quiz letters as names" as a task page (docs/design-standard, chapter 6): the
// order of its parts, the 2 answers in the action bar, and the text for names that did not load.
// The file name has `.svelte.`, so that the props can be a `$state`.
import { createRawSnippet, flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';

import LetterNamesNotice from './LetterNamesNotice.svelte';
import { LETTER_NAMES_FAILED } from './messages';

const REPORT = 'Report a problem';
/** As the lesson player gives it: the last item of the part that scrolls. */
const report = createRawSnippet(() => ({
  render: () => `<button type="button">${REPORT}</button>`,
}));

let cleanup = () => {};
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function render(given: { draft?: boolean; failures?: number } = {}) {
  const onchoose = vi.fn<(useNames: boolean) => void>();
  const onclose = vi.fn<() => void>();
  const target = document.body.appendChild(document.createElement('main'));
  const props = $state({
    draft: false,
    failures: 0,
    number: 3,
    total: 7,
    onchoose,
    onclose,
    children: report,
    ...given,
  });
  const app = mount(LetterNamesNotice, { target, props });
  flushSync();
  cleanup = () => {
    void unmount(app);
    target.remove();
  };
  /** One more press of "Use letter names" for which the names did not load. */
  const fail = () => {
    props.failures += 1;
    flushSync();
  };
  return { target, onchoose, onclose, fail };
}

const button = (target: Element, name: string) =>
  [...target.querySelectorAll('button')].find((each) => each.textContent?.trim() === name)!;

/** The texts and the names of the parts, in the order of the page. */
const order = (target: Element) =>
  [
    ...target.querySelectorAll(
      'button, progress, .count, .draft-banner, h1, .stim > p, .abar, .panes',
    ),
  ].map(
    (part) =>
      part.getAttribute('aria-label') ??
      (part.matches('.abar, .panes') ? part.className : part.textContent!.trim().slice(0, 24)),
  );

describe('the letter names notice', () => {
  it('has the parts of a task page, in the order of the template', () => {
    const { target } = render({ draft: true });
    expect([...target.children].map((part) => part.localName + part.className)).toEqual([
      'header',
      'divpanes',
      'divabar',
    ]);
    expect(order(target)).toEqual([
      'Leave lesson',
      'Lesson progress: step 3 of 7 reached',
      'Step 3 of 7',
      'panes',
      'Draft lesson, not yet ch',
      'Learn letters by name?',
      'This lesson teaches Telu',
      'You can change this late',
      REPORT,
      'abar',
      'Use letter names',
      'Keep letters',
    ]);
    const progress = target.querySelector('progress')!;
    expect([progress.value, progress.max]).toEqual([3, 7]);
  });

  it('has "Report a problem" as the last item of the part that scrolls, one time', () => {
    const { target } = render();
    expect(target.querySelector('.panes')!.lastElementChild!.textContent).toBe(REPORT);
    expect(target.textContent!.split(REPORT)).toHaveLength(2);
  });

  it('has the 2 answers in the action bar, with the same style', () => {
    const { target, onchoose } = render();
    const answers = [...target.querySelectorAll('.abar > .actions > button')];
    expect(answers.map((each) => each.textContent!.trim())).toEqual([
      'Use letter names',
      'Keep letters',
    ]);
    expect(target.querySelector('.abar')!.querySelectorAll('button')).toHaveLength(2);
    // No answer is the main button.
    expect(new Set(answers.map((each) => each.className))).toEqual(new Set(['btn grow']));

    button(target, 'Use letter names').click();
    expect(onchoose.mock.calls).toEqual([[true]]);
    button(target, 'Keep letters').click();
    expect(onchoose.mock.calls).toEqual([[true], [false]]);
  });

  it.each(['Use letter names', 'Keep letters'])('a held key does not press "%s"', (name) => {
    const { target } = render();
    const held = new KeyboardEvent('keydown', {
      key: 'Enter',
      repeat: true,
      bubbles: true,
      cancelable: true,
    });
    button(target, name).dispatchEvent(held);
    expect(held.defaultPrevented).toBe(true);
    const first = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
    button(target, name).dispatchEvent(first);
    expect(first.defaultPrevented).toBe(false);
  });

  it('the close button asks to leave', () => {
    const { target, onclose, onchoose } = render();
    target.querySelector<HTMLElement>('header button[aria-label="Leave lesson"]')!.click();
    expect(onclose).toHaveBeenCalledOnce();
    expect(onchoose).not.toHaveBeenCalled();
  });

  it('has a heading that can take the focus', () => {
    const { target } = render();
    const heading = target.querySelector('h1')!;
    heading.focus();
    expect(document.activeElement).toBe(heading);
    expect(target.querySelectorAll('h1')).toHaveLength(1);
  });

  it('shows no alert before a choice fails', () => {
    expect(render().target.querySelector('[role="alert"]')).toBeNull();
  });

  it('shows the names that did not load as an alert in the part that scrolls, and brings it into view', () => {
    const scroll = vi.spyOn(Element.prototype, 'scrollIntoView').mockImplementation(() => {});
    const { target } = render({ failures: 1 });
    const alert = target.querySelector('[role="alert"]')!;
    expect(alert.textContent).toBe(LETTER_NAMES_FAILED);
    // The last text of the column, above "Report a problem". The action bar keeps its height.
    expect(alert.parentElement!.lastElementChild).toBe(alert);
    expect(alert.closest('.panes > .stim')).not.toBeNull();
    expect(target.querySelector('.abar [role="alert"]')).toBeNull();
    expect(scroll.mock.contexts).toEqual([alert]);
  });

  it('gives a new alert for each failed press, and brings each one into view', () => {
    const scroll = vi.spyOn(Element.prototype, 'scrollIntoView').mockImplementation(() => {});
    const { target, fail } = render();
    const alerts = () => [...target.querySelectorAll('[role="alert"]')];
    fail();
    const [first] = alerts();
    expect(scroll.mock.contexts).toEqual([first]);

    // A second press. The old alert goes, and a new one comes: a screen reader says the text of
    // an alert that comes, and it does not say a text that stays.
    fail();
    const [second, ...more] = alerts();
    expect(more).toEqual([]);
    expect(second).not.toBe(first);
    expect(first!.isConnected).toBe(false);
    expect(second!.textContent).toBe(LETTER_NAMES_FAILED);
    expect(second!.parentElement!.lastElementChild).toBe(second);
    expect(scroll.mock.contexts).toEqual([first, second]);
  });
});
