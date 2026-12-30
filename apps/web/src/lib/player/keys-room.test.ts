import { tick } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { KEYBOARD_PANEL_ID, keyboard } from '../keyboard/controller.svelte';
import { fitsPinned, PINNED_SHARE } from '../layout/pinned';
import {
  followKeys,
  KEYS_CONTENT_SHARE,
  KEYS_FREE_SHARE,
  KEYS_PROPERTY,
  keysCount,
  keysHeight,
} from './keys-room';

describe('keysCount', () => {
  it('has the difference between the 2 shares of the design standard', () => {
    expect(KEYS_CONTENT_SHARE).toBe(0.3);
    expect(KEYS_FREE_SHARE).toBeCloseTo(PINNED_SHARE - KEYS_CONTENT_SHARE, 12);
  });

  it('is 0 for a closed panel and for a viewport with no height', () => {
    expect(keysCount(0, 740)).toBe(0);
    expect(keysCount(-1, 740)).toBe(0);
    expect(keysCount(Number.NaN, 740)).toBe(0);
    expect(keysCount(370, 0)).toBe(0);
  });

  it('is the height of the panel above 20% of the viewport height', () => {
    expect(keysCount(370, 740)).toBeCloseTo(222, 9);
    expect(keysCount(148, 740)).toBeCloseTo(0, 9);
    expect(keysCount(100, 740)).toBe(0);
  });

  it('makes the rule of 50% for the parts the rule of 30% for the content', () => {
    // A panel of 50% of a phone 740 px high: the bars can take 148 px (20%).
    const fits = (bars: number) => fitsPinned({ viewport: 740, parts: bars + keysCount(370, 740) });
    expect(fits(146)).toBe(true);
    expect(fits(150)).toBe(false);
  });

  it('gives the same answer as the 2 rules, for each size', () => {
    for (const viewport of [256, 553, 740, 844, 1000]) {
      for (let keys = 0; keys <= viewport * 0.56; keys += 13) {
        // Half px steps do not hit the limit of a rule, where a rounding decides.
        for (let bars = 0.5; bars <= viewport; bars += 7) {
          const content = viewport - keys - bars;
          const rules =
            bars <= viewport * PINNED_SHARE &&
            (keys === 0 || content >= viewport * KEYS_CONTENT_SHARE);
          const counted = fitsPinned({ viewport, parts: bars + keysCount(keys, viewport) });
          expect(counted, `viewport ${viewport}, keys ${keys}, bars ${bars}`).toBe(rules);
        }
      }
    }
  });

  it('adds nothing for a low panel: the bars keep the rule of 50%', () => {
    // A panel of 10%: the content keeps 40% with bars of 50%.
    expect(fitsPinned({ viewport: 800, parts: 400 + keysCount(80, 800) })).toBe(true);
    expect(fitsPinned({ viewport: 800, parts: 401 + keysCount(80, 800) })).toBe(false);
  });
});

describe('keysHeight', () => {
  it('reads the padding that the keyboard dock writes', () => {
    expect(keysHeight('370px')).toBe(370);
    expect(keysHeight('276.5px')).toBe(276.5);
  });

  it('is 0 with no padding', () => {
    expect(keysHeight('')).toBe(0);
    expect(keysHeight('0px')).toBe(0);
    expect(keysHeight('auto')).toBe(0);
  });
});

describe('followKeys', () => {
  const page = document.documentElement;

  /** A lesson page with the measuring element, a field and a button, in an 800 px window. */
  function mount() {
    vi.stubGlobal(
      'visualViewport',
      Object.assign(new EventTarget(), { height: 800, scale: 1, offsetTop: 0 }),
    );
    const lesson = document.createElement('main');
    const part = document.createElement('div');
    const field = document.createElement('input');
    const button = document.createElement('button');
    lesson.append(part, field, button);
    document.body.append(lesson);
    const heights: number[] = [];
    const end = followKeys((height) => heights.push(height))(part);
    return { lesson, part, field, button, heights, end };
  }

  /** The keyboard dock writes the panel height. The observer runs after the task. */
  async function panel(height: number) {
    page.style.scrollPaddingBottom = height > 0 ? `${height}px` : '';
    await tick();
    await tick();
  }

  afterEach(() => {
    keyboard.target = null;
    page.style.scrollPaddingBottom = '';
    document.body.replaceChildren();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('starts with a closed panel', () => {
    const { lesson, part, heights, end } = mount();
    expect(lesson.style.getPropertyValue(KEYS_PROPERTY)).toBe('0px');
    expect(part.style.height).toBe('0px');
    expect(heights).toEqual([]);
    end();
  });

  it('starts with the panel that is open', () => {
    page.style.scrollPaddingBottom = '400px';
    const { lesson, part, heights, end } = mount();
    expect(lesson.style.getPropertyValue(KEYS_PROPERTY)).toBe('400px');
    expect(part.style.height).toBe('240px');
    expect(heights).toEqual([400]);
    end();
  });

  it('follows the panel: the page gets its height, and the part gets the height that counts', async () => {
    const { lesson, part, heights, end } = mount();
    await panel(400);
    expect(lesson.style.getPropertyValue(KEYS_PROPERTY)).toBe('400px');
    expect(part.style.height).toBe('240px');
    await panel(300);
    expect(part.style.height).toBe('140px');
    await panel(0);
    expect(lesson.style.getPropertyValue(KEYS_PROPERTY)).toBe('0px');
    expect(part.style.height).toBe('0px');
    expect(heights).toEqual([400, 300, 0]);
    end();
  });

  it('does not tell the same height again', async () => {
    const { heights, end } = mount();
    await panel(400);
    // Another change of the style of the root element, for example the text size.
    page.style.fontSize = '130%';
    await tick();
    await tick();
    page.style.fontSize = '';
    expect(heights).toEqual([400]);
    end();
  });

  it('counts the panel against the new viewport after a resize', async () => {
    const { part, end } = mount();
    await panel(400);
    Object.assign(window.visualViewport!, { height: 1000 });
    window.visualViewport!.dispatchEvent(new Event('resize'));
    expect(part.style.height).toBe('200px');
    // A pinch zoom makes the visual viewport smaller. The layout did not change.
    Object.assign(window.visualViewport!, { height: 500, scale: 2 });
    window.dispatchEvent(new Event('resize'));
    expect(part.style.height).toBe('200px');
    end();
  });

  it('shows the control that has the focus again after the panel opens or grows', async () => {
    const { field, end } = mount();
    const scroll = vi.spyOn(field, 'scrollIntoView').mockImplementation(() => {});
    field.focus();
    scroll.mockClear();
    await panel(300);
    expect(scroll).toHaveBeenCalledExactlyOnceWith({ block: 'nearest', inline: 'nearest' });
    await panel(400);
    expect(scroll).toHaveBeenCalledTimes(2);
    // A lower panel and a closed panel cover nothing new.
    await panel(300);
    await panel(0);
    expect(scroll).toHaveBeenCalledTimes(2);
    end();
  });

  /** A key of the keyboard panel, outside the lesson page. */
  function panelKey() {
    const keys = document.createElement('div');
    keys.id = KEYBOARD_PANEL_ID;
    const key = document.createElement('button');
    keys.append(key);
    document.body.append(keys);
    return key;
  }

  it('shows the field again when the focus is on a key as the panel opens', async () => {
    const { field, end } = mount();
    const key = panelKey();
    const scroll = vi.spyOn(field, 'scrollIntoView').mockImplementation(() => {});
    field.focus();
    keyboard.target = field;
    key.focus();
    scroll.mockClear();
    await panel(400);
    expect(scroll).toHaveBeenCalledExactlyOnceWith({ block: 'nearest', inline: 'nearest' });
    // A field that left the page does not scroll.
    field.remove();
    await panel(450);
    expect(scroll).toHaveBeenCalledTimes(1);
    end();
  });

  it('shows the target field of a focused key, also if the field never had the focus', async () => {
    const { field, end } = mount();
    const key = panelKey();
    const scroll = vi.spyOn(field, 'scrollIntoView').mockImplementation(() => {});
    // The switch "Telugu keys" makes the field the target and moves the focus to a key.
    keyboard.target = field;
    key.focus();
    await panel(400);
    expect(scroll).toHaveBeenCalledExactlyOnceWith({ block: 'nearest', inline: 'nearest' });
    end();
  });

  it('does not scroll for a focus outside the lesson page', async () => {
    const { end } = mount();
    const key = document.createElement('button');
    document.body.append(key);
    const scroll = vi.spyOn(key, 'scrollIntoView').mockImplementation(() => {});
    key.focus();
    await panel(400);
    expect(scroll).not.toHaveBeenCalled();
    end();
  });

  it('leaves a new focus to the lesson page: it has no focus handler of its own', () => {
    // The lesson page of this test has no `focusin` handler: LessonPlayer.svelte adds the one of
    // focus-in-view.ts, and focus-in-view.test.ts tests it. So a scroll here would come from a
    // handler of followKeys. Such a second handler would scroll twice in the app.
    const { button, end } = mount();
    const scroll = vi.spyOn(button, 'scrollIntoView').mockImplementation(() => {});
    vi.spyOn(button, 'matches').mockReturnValue(true);
    button.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    expect(scroll).not.toHaveBeenCalled();
    end();
  });

  it('ends: the page has no panel height, the caller gets 0, and nothing follows', async () => {
    const { lesson, part, button, heights, end } = mount();
    const scroll = vi.spyOn(button, 'scrollIntoView').mockImplementation(() => {});
    button.focus();
    await panel(400);
    expect(scroll).toHaveBeenCalledTimes(1);
    end();
    expect(lesson.style.getPropertyValue(KEYS_PROPERTY)).toBe('');
    expect(heights).toEqual([400, 0]);
    // After end(), followKeys listens to nothing. Before it, a higher panel scrolled to the
    // button again: the count of 1 below shows that this stopped.
    await panel(450);
    window.dispatchEvent(new Event('resize'));
    expect(part.style.height).toBe('240px');
    expect(heights).toEqual([400, 0]);
    expect(scroll).toHaveBeenCalledTimes(1);
  });

  it('tells no 0 at its end if the panel was closed', () => {
    const { heights, end } = mount();
    end();
    expect(heights).toEqual([]);
  });
});
