// The table of words of the lesson end: a table with long words, and a word cell that scrolls.
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  hasLongWords,
  longestWord,
  scrollsSideways,
  SHORT_WORD_CLUSTERS,
  tabStopWhenScrolls,
} from './word-table';

describe('longestWord', () => {
  it('counts clusters, not code units', () => {
    // అమ్మ has 4 code points and 2 clusters.
    expect('అమ్మ'.length).toBe(4);
    expect(longestWord(['అమ్మ'])).toBe(2);
    // న, మ, స్కా, రం
    expect(longestWord(['నమస్కారం'])).toBe(4);
  });

  it('counts each word of a phrase alone, because a phrase breaks at its spaces', () => {
    expect(longestWord(['మీ పేరు ఏమిటి?'])).toBe(4);
  });

  it('gives the longest of all the rows, and 0 for no row', () => {
    expect(longestWord(['అమ్మ', 'నమస్కారం', 'అ'])).toBe(4);
    expect(longestWord([])).toBe(0);
  });
});

describe('hasLongWords', () => {
  it('is false up to the limit and true above it', () => {
    expect(SHORT_WORD_CLUSTERS).toBe(3);
    expect(hasLongWords(['అమ్మ', 'అక్క', 'అన్న'])).toBe(false);
    // తె, లు, గు
    expect(hasLongWords(['తెలుగు'])).toBe(false);
    expect(hasLongWords(['అమ్మ', 'నమస్కారం'])).toBe(true);
  });

  it('is false for a phrase of short words', () => {
    expect(hasLongWords(['మీ పేరు'])).toBe(false);
  });

  it('is false for no words', () => {
    expect(hasLongWords([])).toBe(false);
  });
});

describe('scrollsSideways', () => {
  it('is true only for a cell that can scroll and has a word wider than it is', () => {
    expect(scrollsSideways('auto', 301, 300)).toBe(true);
    expect(scrollsSideways('auto', 300, 300)).toBe(false);
    expect(scrollsSideways('scroll', 400, 300)).toBe(true);
    // A cell of the table form shows its overflow.
    expect(scrollsSideways('visible', 400, 300)).toBe(false);
  });
});

describe('tabStopWhenScrolls', () => {
  afterEach(() => vi.unstubAllGlobals());

  /** A cell with the given widths, and the function that tells the action of a new size. */
  function cellOf(overflowX: string, scrollWidth: number, clientWidth: number) {
    const cell = document.createElement('td');
    const size = { scrollWidth, clientWidth };
    Object.defineProperty(cell, 'scrollWidth', { get: () => size.scrollWidth });
    Object.defineProperty(cell, 'clientWidth', { get: () => size.clientWidth });
    let resized = () => {};
    const disconnect = vi.fn();
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback: () => void) {
          resized = callback;
        }
        // A browser reports the first size at once.
        observe = () => resized();
        disconnect = disconnect;
      },
    );
    vi.stubGlobal('getComputedStyle', () => ({ overflowX }));
    return { cell, size, resize: () => resized(), disconnect };
  }

  it('makes a cell that scrolls a tab stop, and no other cell', () => {
    const wide = cellOf('auto', 400, 300);
    tabStopWhenScrolls(wide.cell);
    expect(wide.cell.getAttribute('tabindex')).toBe('0');

    const whole = cellOf('auto', 300, 300);
    tabStopWhenScrolls(whole.cell);
    expect(whole.cell.hasAttribute('tabindex')).toBe(false);

    const inTable = cellOf('visible', 400, 300);
    tabStopWhenScrolls(inTable.cell);
    expect(inTable.cell.hasAttribute('tabindex')).toBe(false);
  });

  it('follows the size of the cell, and stops when the cell goes away', () => {
    const { cell, size, resize, disconnect } = cellOf('auto', 300, 300);
    const action = tabStopWhenScrolls(cell);
    size.clientWidth = 200;
    resize();
    expect(cell.getAttribute('tabindex')).toBe('0');
    size.clientWidth = 300;
    resize();
    expect(cell.hasAttribute('tabindex')).toBe(false);
    action.destroy();
    expect(disconnect).toHaveBeenCalledOnce();
  });
});
