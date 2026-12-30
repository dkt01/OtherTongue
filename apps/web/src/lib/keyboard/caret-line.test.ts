import { afterEach, describe, expect, it, vi } from 'vitest';
import { measureCaretLine, scrollToShow, showCaretLine } from './caret-line';

afterEach(() => {
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

describe('scrollToShow', () => {
  it('does nothing for a range inside the space', () => {
    expect(scrollToShow(0, 40, 100)).toBe(0);
    expect(scrollToShow(60, 100, 100)).toBe(0);
  });

  it('scrolls down by the part below the space', () => {
    expect(scrollToShow(90, 130, 100)).toBe(30);
  });

  it('scrolls up to the top of a range above the space', () => {
    expect(scrollToShow(-25, 15, 100)).toBe(-25);
  });

  it('shows a range that is higher than the space from its top', () => {
    expect(scrollToShow(30, 200, 100)).toBe(30);
  });
});

describe('the caret line of a text area', () => {
  // jsdom has no layout: each line of the copy is 20 px high, under 5 px of padding.
  function layOut() {
    vi.spyOn(HTMLElement.prototype, 'offsetTop', 'get').mockImplementation(function (
      this: HTMLElement,
    ) {
      return 5 + 20 * (this.previousSibling!.textContent!.split('\n').length - 1);
    });
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(20);
  }

  function textArea(value: string, caret: number) {
    const area = document.createElement('textarea');
    area.value = value;
    document.body.append(area);
    area.setSelectionRange(caret, caret);
    return area;
  }

  it('measures the line of the caret, and removes the copy', () => {
    layOut();
    expect(measureCaretLine(textArea('క\nక\nక', 3))).toEqual({ top: 25, height: 20 });
    expect(document.body.children).toHaveLength(1);
  });

  it('scrolls the text area and then the page to the caret line', () => {
    layOut();
    const scrollBy = vi.fn();
    vi.stubGlobal('scrollBy', scrollBy);
    const area = textArea('క\nక\nక', 5);
    Object.defineProperty(area, 'clientHeight', { get: () => 50 });
    area.getBoundingClientRect = () => ({ top: 100 }) as DOMRect;
    showCaretLine(area, 120);
    // The third line ends at 65 px in an area of 50 px. In the view it is then at 130 to 150 px.
    expect(area.scrollTop).toBe(15);
    expect(scrollBy).toHaveBeenCalledWith({ top: 30, behavior: 'instant' });
    vi.unstubAllGlobals();
  });
});
