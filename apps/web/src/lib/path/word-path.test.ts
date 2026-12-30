// The word tile, the path of a unit and the unit header with its stamp
// (docs/design-standard/components/learning.md). The layout, forced colors and reduced motion
// need a real browser: e2e/word-path.spec.ts.
import { flushSync, mount, unmount, type Component } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { TileView, UnitView } from './tiles';
import UnitHeader from './UnitHeader.svelte';
import UnitPath from './UnitPath.svelte';
import WordTile from './WordTile.svelte';

let cleanup = () => {};
afterEach(() => cleanup());

function render<Props extends Record<string, unknown>>(component: Component<Props>, props: Props) {
  const target = document.body.appendChild(document.createElement('main'));
  const app = mount(component, { target, props });
  flushSync();
  cleanup = () => {
    // A test can call this before its end. Then the call after the test does nothing.
    cleanup = () => {};
    void unmount(app);
    target.remove();
  };
  return target;
}

/** The text of an element as a screen reader gets it: one space between the parts. */
const words = (element: Element) => element.textContent!.replace(/\s+/g, ' ').trim();

const tile = (change: Partial<TileView> = {}): TileView => ({
  id: 'te-lesson-1',
  word: { script: 'అమ్మ', clusters: 2, romanization: 'amma', meaning: 'mother' },
  title: '8. Mother, father, older brother',
  strand: 'speech',
  strandWord: 'Speech',
  state: 'open',
  stateWord: 'Not started',
  draft: false,
  ...change,
});

const one = (change: Partial<TileView> = {}, onpick?: () => void) =>
  render(WordTile, { tile: tile(change), href: '/lessons/te-lesson-1', lang: 'te', onpick });

describe('WordTile', () => {
  it('is one link, and its name has the word, the helpers, the title and the state', () => {
    const target = one();
    expect(target.querySelectorAll('a, button, [tabindex]')).toHaveLength(1);
    const link = target.querySelector('a')!;
    expect(link.getAttribute('href')).toBe('/lessons/te-lesson-1');
    expect(link.hasAttribute('aria-label')).toBe(false);
    expect(words(link)).toBe(
      'అమ్మ amma · mother 8. Mother, father, older brother Speech Not started',
    );
  });

  it('marks the word and its romanization with their languages', () => {
    const target = one();
    expect(target.querySelector('[lang="te"]')!.textContent).toBe('అమ్మ');
    expect(target.querySelector('[lang="te-Latn"]')!.textContent).toBe('amma');
    expect(target.querySelectorAll('[lang]')).toHaveLength(2);
  });

  it('has the language that the page gives, with no language of its own', () => {
    const target = render(WordTile, { tile: tile(), href: '/lessons/x', lang: 'ta' });
    expect(target.querySelector('.ptile-script')!.getAttribute('lang')).toBe('ta');
    expect(target.querySelector('.ptile-rom')!.getAttribute('lang')).toBe('ta-Latn');
  });

  it('has the focus key of its lesson, as a lesson row has', () => {
    expect(one({ id: 'te-lesson-7' }).querySelector('a')!.dataset.focus).toBe('row-te-lesson-7');
  });

  it('is the current item only when its lesson shows beside the path', () => {
    expect(one({ current: true }).querySelector('a')!.getAttribute('aria-current')).toBe('true');
    cleanup();
    expect(one({ current: false }).querySelector('a')!.hasAttribute('aria-current')).toBe(false);
    cleanup();
    expect(one().querySelector('a')!.hasAttribute('aria-current')).toBe(false);
  });

  it('says "Done" in words, and its round mark is a decoration', () => {
    const target = one({ state: 'done', stateWord: 'Done' });
    const link = target.querySelector('a')!;
    expect(link.classList.contains('done')).toBe(true);
    expect(words(link)).toBe('అమ్మ amma · mother 8. Mother, father, older brother Speech Done');
    const mark = target.querySelector('.ptile-mark')!;
    expect(mark.getAttribute('aria-hidden')).toBe('true');
    expect(mark.textContent!.trim()).toBe('');
  });

  it('has the tag "Next" on the next lesson', () => {
    const target = one({ state: 'next', stateWord: 'Next' });
    const link = target.querySelector('a')!;
    expect(link.classList.contains('next')).toBe(true);
    expect(target.querySelector('.ptile-tag.next')!.textContent).toBe('Next');
    expect(words(link)).toMatch(/Speech Next$/);
    expect(target.querySelector('.ptile-mark')).toBeNull();
  });

  it('has the tag "Draft" on a draft lesson, in each state', () => {
    for (const [state, stateWord] of [
      ['open', 'Not started'],
      ['next', 'Next'],
      ['done', 'Done'],
    ] as const) {
      const target = one({ state, stateWord, draft: true });
      expect(words(target.querySelector('.ptile-tag.draft')!)).toBe('Draft');
      expect(words(target.querySelector('a')!)).toMatch(new RegExp(`Speech ${stateWord} Draft$`));
      cleanup();
    }
    expect(one().querySelector('.ptile-tag.draft')).toBeNull();
  });

  it('is never locked', () => {
    for (const state of ['open', 'next', 'done'] as const) {
      const link = one({ state }).querySelector('a')!;
      expect(link.getAttribute('href')).toBeTruthy();
      expect(link.hasAttribute('aria-disabled')).toBe(false);
      expect(link.getAttribute('tabindex')).toBeNull();
      expect(words(link)).not.toMatch(/lock/i);
      cleanup();
    }
  });

  it('has only the meaning in line 2 with the romanization off', () => {
    const target = one({ word: { script: 'అమ్మ', clusters: 2, meaning: 'mother' } });
    expect(target.querySelector('[lang="te-Latn"]')).toBeNull();
    expect(words(target.querySelector('.ptile-help')!)).toBe('mother');
  });

  it('has only the romanization in line 2 with the English off', () => {
    const target = one({ word: { script: 'అమ్మ', clusters: 2, romanization: 'amma' } });
    expect(words(target.querySelector('.ptile-help')!)).toBe('amma');
  });

  it('has no line 2 with the 2 helpers off', () => {
    const target = one({ word: { script: 'అమ్మ', clusters: 2 } });
    expect(target.querySelector('.ptile-help')).toBeNull();
    expect(words(target.querySelector('a')!)).toBe(
      'అమ్మ 8. Mother, father, older brother Speech Not started',
    );
  });

  it('gives the count of clusters of a long word to the style sheet, with no style in markup', () => {
    const target = one({
      word: { script: 'నమస్కారంనమస్కారం', clusters: 8, romanization: 'x', meaning: 'y' },
    });
    const word = target.querySelector<HTMLElement>('[lang="te"]')!;
    expect(word.textContent).toBe('నమస్కారంనమస్కారం');
    expect(word.style.getPropertyValue('--_clusters')).toBe('8');
    // The word is not a control, and its box does not take the focus: it does not scroll.
    expect(word.hasAttribute('tabindex')).toBe(false);
  });

  it('shows only the title of a lesson with no word', () => {
    const target = one({ word: undefined, title: '6. Review of the unit' });
    expect(target.querySelector('[lang]')).toBeNull();
    expect(target.querySelector('.ptile-help')).toBeNull();
    expect(words(target.querySelector('a')!)).toBe('6. Review of the unit Speech Not started');
  });

  it('names the strand of a script lesson', () => {
    const target = one({ strand: 'script', strandWord: 'Script' });
    expect(words(target.querySelector('.ptile-fact')!)).toBe('Script');
  });

  it('runs `onpick` in place of a plain click, and keeps a click with a modifier key', () => {
    const onpick = vi.fn();
    const link = one({}, onpick).querySelector('a')!;
    const plain = new MouseEvent('click', { bubbles: true, cancelable: true });
    link.dispatchEvent(plain);
    expect(onpick).toHaveBeenCalledOnce();
    expect(plain.defaultPrevented).toBe(true);
    const inNewTab = new MouseEvent('click', { bubbles: true, cancelable: true, ctrlKey: true });
    // The test DOM must not follow the link.
    link.addEventListener('click', (event) => event.preventDefault(), { once: true });
    link.dispatchEvent(inNewTab);
    expect(onpick).toHaveBeenCalledOnce();
  });
});

describe('UnitPath', () => {
  const tiles = [
    tile({ id: 'a', title: '1. One', state: 'done', stateWord: 'Done' }),
    tile({ id: 'b', title: '2. Two', state: 'next', stateWord: 'Next' }),
    tile({ id: 'c', title: '3. Three' }),
  ];

  it('is an ordered list of the tiles, in lesson order', () => {
    const onpick = vi.fn();
    const target = render(UnitPath, {
      tiles,
      hrefOf: (id: string) => `/lessons/${id}`,
      lang: 'te',
      onpick,
    });
    const list = target.querySelector('ol')!;
    // Safari needs the role for a list with no markers.
    expect(list.getAttribute('role')).toBe('list');
    const items = [...list.children];
    expect(items.map((item) => item.tagName)).toEqual(['LI', 'LI', 'LI']);
    expect(items.map((item) => item.querySelector('a')!.getAttribute('href'))).toEqual([
      '/lessons/a',
      '/lessons/b',
      '/lessons/c',
    ]);
    items[1]!.querySelector('a')!.click();
    expect(onpick).toHaveBeenCalledExactlyOnceWith('b');
  });

  it('marks the line after a done tile, and has 1 column before the page has a layout', () => {
    const target = render(UnitPath, {
      tiles,
      hrefOf: (id: string) => `/lessons/${id}`,
      lang: 'ta',
    });
    const list = target.querySelector('ol')!;
    // Each tile gets the language of the path.
    expect(
      [...list.querySelectorAll('.ptile-script')].map((word) => word.getAttribute('lang')),
    ).toEqual(['ta', 'ta', 'ta']);
    expect([...list.children].map((item) => item.classList.contains('done'))).toEqual([
      true,
      false,
      false,
    ]);
    expect(list.getAttribute('data-columns')).toBe('1');
  });
});

describe('UnitHeader', () => {
  const unit = (change: Partial<UnitView> = {}): UnitView => ({
    id: 'te-unit-3',
    number: 3,
    title: 'Vowels and help phrases',
    done: 3,
    total: 6,
    stamped: false,
    fill: 'deco',
    ...change,
  });
  const header = (change: Partial<UnitView>, open: boolean, ontoggle = () => {}) =>
    render(UnitHeader, { unit: unit(change), open, ontoggle });

  it('is a button with its state in a heading of level 2', () => {
    const ontoggle = vi.fn();
    const target = header({}, true, ontoggle);
    const button = target.querySelector('h2 > button')!;
    expect(button.getAttribute('type')).toBe('button');
    expect(button.getAttribute('aria-expanded')).toBe('true');
    // The focus key of the unit, as the header of a unit in the lesson list has.
    expect((button as HTMLElement).dataset.focus).toBe('unit-te-unit-3');
    expect(words(button)).toBe('Unit 3 Vowels and help phrases 3 of 6 done');
    (button as HTMLButtonElement).click();
    expect(ontoggle).toHaveBeenCalledOnce();
    cleanup();
    expect(header({}, false).querySelector('button')!.getAttribute('aria-expanded')).toBe('false');
  });

  it('has the progress bar only in an open unit, as a decoration', () => {
    const open = header({}, true);
    const bar = open.querySelector('.uhead-bar')!;
    expect(bar.getAttribute('aria-hidden')).toBe('true');
    expect(open.querySelector<HTMLElement>('.uhead-fill')!.style.getPropertyValue('--_done')).toBe(
      '0.5',
    );
    cleanup();
    expect(header({}, false).querySelector('.uhead-bar')).toBeNull();
  });

  it('has the stamp with its words when the unit has one, open or closed', () => {
    for (const open of [true, false]) {
      const target = header({ stamped: true, done: 5 }, open);
      const stamp = target.querySelector('.ustamp')!;
      expect(words(stamp)).toBe('Unit complete');
      expect(stamp.classList.contains('small')).toBe(!open);
      // The stamp is not a control.
      expect(stamp.matches('a, button, [tabindex], [role]')).toBe(false);
      expect(words(target.querySelector('button')!)).toBe(
        'Unit 3 Vowels and help phrases 5 of 6 done Unit complete',
      );
      cleanup();
    }
    expect(header({ stamped: false }, true).querySelector('.ustamp')).toBeNull();
  });

  it('has one of the 3 fills, and the fill is not a state', () => {
    for (const fill of ['accent', 'second', 'deco'] as const) {
      const button = header({ fill }, false).querySelector('button')!;
      expect(button.classList.contains(fill)).toBe(true);
      expect(button.hasAttribute('aria-pressed')).toBe(false);
      cleanup();
    }
  });

  it('has an empty bar for a unit with no lesson', () => {
    const target = header({ done: 0, total: 0 }, true);
    expect(
      target.querySelector<HTMLElement>('.uhead-fill')!.style.getPropertyValue('--_done'),
    ).toBe('0');
  });
});
