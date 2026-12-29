/** The DOM of the word list (spec dictionary.md sections 9 and 16.3). */
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Word } from './data';
import { wordList } from './word-list';
import WordList, { listStatus } from './WordList.svelte';

/** A learned, agent-checked word has both tags: the row with the most elements. */
const words = (count: number) =>
  Array.from({ length: count }, (_, i): Word => ({
    id: `scale-${i}`,
    script: 'పదం',
    romanization_iso15919: 'padaṁ',
    romanization_casual: [`${String.fromCharCode(97 + (i % 26))}${i}`],
    gloss_en: ['word'],
    part_of_speech: 'noun',
    verification: 'agent-checked',
  }));

let app: ReturnType<typeof mount> | undefined;
afterEach(() => {
  if (app) void unmount(app);
  app = undefined;
  document.body.innerHTML = '';
  history.replaceState(null, '');
  vi.useRealTimers();
});

function show(count: number, onlyLearned: boolean) {
  const all = words(count);
  const { groups } = wordList(all, new Set(all.map((word) => word.id)), onlyLearned);
  app = mount(WordList, {
    target: document.body,
    props: { groups, onlyLearned, current: null, onopen: () => {}, onshowall: () => {} },
  });
  flushSync();
}
const rows = () => document.querySelectorAll('li').length;
const elements = (element: Element) => 1 + element.querySelectorAll('*').length;

describe('the word list', () => {
  it('says the count and the order', () => {
    const of = (count: number, onlyLearned: boolean) =>
      listStatus({ count, learnedDigit: false }, onlyLearned);
    expect(of(54, true)).toBe('54 learned words, A to Z.');
    expect(of(1, true)).toBe('1 learned word, A to Z.');
    expect(of(278, false)).toBe('278 words, A to Z.');
    expect(of(1, false)).toBe('1 word, A to Z.');
    // A pack with no word has no message and no list.
    expect(of(0, false)).toBe('');
  });

  it('says why a learned list has no word, with no zero', () => {
    expect(listStatus({ count: 0, learnedDigit: false }, true)).toBe(
      'You have no learned words yet. Words that you learn in a lesson come here.',
    );
    expect(listStatus({ count: 0, learnedDigit: true }, true)).toBe(
      'No learned words to show here yet. Words that you learn in a lesson come here.',
    );
  });

  it('has only "Show all words" for a learned list with no word', () => {
    show(0, true);
    expect(document.body.textContent!.trim()).toBe('Show all words');
    expect(document.querySelectorAll('button')).toHaveLength(1);
  });

  it('plays the entrance on the first 8 parts, one time for each history entry', () => {
    const entering = () =>
      [...document.querySelectorAll<HTMLElement>('.enter')].map(
        (part) => `${part.localName} ${part.style.getPropertyValue('--_i')}`,
      );
    show(20, false);
    expect(entering()).toEqual(['h2 0', 'li 1', 'h2 2', 'li 3', 'h2 4', 'li 5', 'h2 6', 'li 7']);
    // A press ends it, so a list that comes back into view does not move.
    document
      .querySelector('a.result')!
      .addEventListener('click', (event) => event.preventDefault());
    document.querySelector<HTMLElement>('a.result')!.click();
    expect(entering()).toEqual([]);

    void unmount(app!);
    document.body.innerHTML = '';
    show(20, false);
    expect(entering()).toEqual([]);
  });

  it('says that it could not read the learned words, and not that there are none', () => {
    const empty = { count: 0, learnedDigit: false };
    expect(listStatus(empty, true, true)).toBe('Your learned words could not be read.');
    expect(listStatus(empty, false, true)).toBe('');
  });

  it('plays no entrance after a change that the history entry saved', () => {
    history.replaceState({ otDictionary: { query: '', shown: 50 } }, '');
    show(20, false);
    expect(document.querySelectorAll('.enter')).toHaveLength(0);
  });

  it('renders 5,000 words in steps of 20, with all headings from the first step', () => {
    vi.useFakeTimers();
    show(5000, false);
    expect(rows()).toBe(20);
    expect(document.querySelectorAll('h2')).toHaveLength(26);
    let before = rows();
    // One timer is one step: a task of its own.
    while (vi.getTimerCount() > 0) {
      vi.advanceTimersToNextTimer();
      flushSync();
      expect(rows() - before).toBeLessThanOrEqual(20);
      before = rows();
    }
    expect(rows()).toBe(5000);
    expect(document.querySelector('.word-list')!.classList).not.toContain('loading');
  }, 60_000);

  it('keeps each word within 16 elements and each letter part within 12', () => {
    show(20, false);
    const items = [...document.querySelectorAll('li')];
    for (const item of items) expect(elements(item)).toBeLessThanOrEqual(16);
    for (const part of document.querySelectorAll('.letter-part')) {
      const inRows = [...part.querySelectorAll('li')].reduce((sum, li) => sum + elements(li), 0);
      expect(elements(part) - inRows).toBeLessThanOrEqual(12);
    }
    expect(items[0]!.textContent).toContain('Learned');
  });

  it('ends a learned list with the text and "Show all words", with no tag "Learned"', () => {
    show(2, true);
    expect(document.body.textContent).toContain('Words that you learn in a lesson come here.');
    expect(document.querySelector('button')!.textContent!.trim()).toBe('Show all words');
    expect(document.querySelector('li')!.textContent).not.toContain('Learned');
  });
});
