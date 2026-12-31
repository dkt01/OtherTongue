import { afterEach, describe, expect, it, vi } from 'vitest';
import { measureCaretLine, scrollToShow, showCaretLine } from './caret-line';

afterEach(() => {
  vi.unstubAllGlobals();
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
  // The test DOM has no layout: give the range of the character after the caret its box.
  function layOut() {
    vi.spyOn(Range.prototype, 'getClientRects').mockImplementation(function (this: Range) {
      const lines = this.startContainer.previousSibling!.textContent!.split('\n').length - 1;
      return [{ top: 5 + 20 * lines, height: 20 }] as unknown as DOMRectList;
    });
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

  it.each([
    ['ab cdef', 5, ['ab cd', 'ef\u200b']],
    ['ab\ncd', 2, ['ab', '\u200b']],
  ])('copies %j with no line break before the text after the caret', (value, caret, texts) => {
    layOut();
    const area = textArea(value, caret);
    const append = vi.spyOn(document.body, 'append');
    measureCaretLine(area);
    const mirror = append.mock.calls[0]![0] as HTMLElement;
    expect([...mirror.childNodes].map((node) => node.textContent)).toEqual(texts);
  });

  it('measures the start of a backward selection', () => {
    layOut();
    const area = textArea('క\nక\nక', 0);
    area.setSelectionRange(2, 5, 'backward');
    expect(measureCaretLine(area).top).toBe(25);
    area.setSelectionRange(2, 5, 'forward');
    expect(measureCaretLine(area).top).toBe(45);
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
  });
});
