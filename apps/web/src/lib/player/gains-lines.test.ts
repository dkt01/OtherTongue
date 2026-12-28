// The lines of stage 2 in the list of gains, "Welcome back." and the status region of an end
// (docs/design-standard/components/learning.md, "Lines at an end"; docs/specs/practice-days.md,
// section 5, "Screen reader"). Rows 52, 68, 69, 87 and 88 of section 10 have their markup here.
import { flushSync, mount, unmount, type ComponentProps } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { NO_PRACTICE, type EndPractice } from '../practice/end';
import type { StreakChange } from '../practice/streak';
import EndScreen from './EndScreen.svelte';
import Gains from './Gains.svelte';

let cleanup: (() => void)[] = [];
afterEach(() => {
  cleanup.forEach((one) => one());
  cleanup = [];
  vi.useRealTimers();
  vi.restoreAllMocks();
});

/** The device permits motion, or asks for reduced motion. */
function device(motion: boolean) {
  vi.spyOn(window, 'matchMedia').mockImplementation(
    (query) => ({ matches: motion && query.includes('no-preference') }) as MediaQueryList,
  );
}

function render(props: Partial<ComponentProps<typeof Gains>> = {}) {
  const target = document.body.appendChild(document.createElement('main'));
  const app = mount(Gains, { target, props: { lines: [], ...props } });
  flushSync();
  cleanup.push(() => {
    void unmount(app);
    target.remove();
  });
  return target;
}

const days = (count: number, streak: number | null = null): EndPractice => ({
  ...NO_PRACTICE,
  days: count,
  streak: streak === null ? null : { count: streak, start: 20_000 },
});

const RISE: StreakChange = { kind: 'rise', from: 4 };
const NEW_WORDS = [{ id: 'new-in-review' as const, count: 3, text: 'new words are now in review' }];

/**
 * The text that a screen reader gets: no part with `aria-hidden`. The white space between the
 * icon and the text of a line is not a part of the text.
 */
function spoken(element: Element) {
  const copy = element.cloneNode(true) as Element;
  copy.querySelectorAll('[aria-hidden="true"]').forEach((part) => part.remove());
  return copy.textContent.trim();
}

/** The text in view of a day line. */
const facts = (line: Element) => line.querySelector('.day-facts')!.textContent.replace(/\s+/g, ' ');

/** The text in view of the day line with 2 facts: the dot stays with the first fact. */
const IN_VIEW = '12 days practiced\u00a0· 5 in a row'.replace(/\s+/g, ' ');

/** The markup with no drawing: the numbers of a drawing are not counts. */
function markup(element: Element) {
  const copy = element.cloneNode(true) as Element;
  copy.querySelectorAll('svg').forEach((part) => part.remove());
  return copy.innerHTML;
}

const lines = (target: Element) => [...target.querySelectorAll('ul.gains > li')];
const region = (target: Element) => target.querySelector('[role="status"]')!;

/** After the wait for the text of the status region. */
const afterAnnouncement = () => {
  vi.advanceTimersByTime(1000);
  flushSync();
};

describe('the lines of the day counts', () => {
  it('has the order of the standard: the new items, the goal line, the day line', () => {
    const target = render({
      lines: NEW_WORDS,
      practice: { ...days(12, 5), goal: { answers: 22, of: 20 } },
    });
    expect(lines(target).map(spoken)).toEqual([
      '3 new words are now in review',
      '22 answers today. You reached your goal of 20.',
      '12 days practiced, 5 in a row',
    ]);
    // The first sentence of the goal line and the first fact of the day line are bold.
    const bold = lines(target).map((line) => line.querySelector('strong')!.textContent);
    expect(bold).toEqual(['3', '22 answers today.', '12 days practiced']);
    for (const line of lines(target)) {
      expect(line.querySelectorAll(':scope > svg[aria-hidden="true"]')).toHaveLength(1);
    }
  });

  it('the day line has the middle dot in view and a comma for a screen reader', () => {
    const [line] = lines(render({ practice: days(12, 5) }));
    expect(facts(line!)).toBe(IN_VIEW);
    // No white space is between the first fact and the dot, so the dot stays on its line.
    expect(line!.querySelector('.day-facts > strong')!.nextSibling).toBe(
      line!.querySelector('.dot'),
    );
    expect(line!.querySelector('.dot')!.textContent).toBe('\u00a0·');
    // A screen reader gets one text, with the comma and with no dot.
    expect(spoken(line!)).toBe('12 days practiced, 5 in a row');
    expect(line!.querySelector('.dot')!.getAttribute('aria-hidden')).toBe('true');
    expect(line!.querySelector('.day-facts')!.getAttribute('aria-hidden')).toBe('true');
    expect(line!.querySelectorAll(':scope > :not([aria-hidden="true"])')).toHaveLength(1);
    expect(line!.querySelector('[aria-label], [role]')).toBeNull();
  });

  it('says "1 day practiced, 1 in a row" on the first day', () => {
    const [line] = lines(render({ practice: days(1, 1) }));
    expect(spoken(line!)).toBe('1 day practiced, 1 in a row');
  });

  it('has only the days practiced when no streak shows', () => {
    const [line] = lines(render({ practice: days(12) }));
    expect(facts(line!)).toBe('12 days practiced');
    expect(spoken(line!)).toBe('12 days practiced');
    expect(line!.querySelector('.dot, .streak')).toBeNull();
  });

  it('has the goal line with no day line when the day count is off', () => {
    const target = render({ practice: { ...NO_PRACTICE, goal: { answers: 10, of: 10 } } });
    expect(lines(target).map(spoken)).toEqual(['10 answers today. You reached your goal of 10.']);
  });

  it('has no list and no empty place with no line', () => {
    const target = render();
    expect(target.querySelector('ul')).toBeNull();
    // Only the empty status region is there.
    expect([...target.children].map((part) => part.getAttribute('role'))).toEqual(['status']);
    expect(target.textContent.trim()).toBe('');
  });

  it('the small flower is a decoration, and it is the same for each count', () => {
    const flower = (practice: EndPractice) =>
      render({ practice }).querySelector('li.day > svg')!.outerHTML;
    expect(flower(days(1, 1))).toBe(flower(days(143, 128)));
    expect(flower(days(12))).toBe(flower(days(12, 5)));
    const svg = render({ practice: days(12, 5) }).querySelector('li.day > svg')!;
    expect(svg.getAttribute('aria-hidden')).toBe('true');
    expect(svg.querySelector('use, image, a, text, title, [href]')).toBeNull();
  });

  it('has no style attribute, so that the content security policy allows the page', () => {
    device(true);
    const target = render({
      lines: NEW_WORDS,
      practice: { ...days(12, 5), goal: { answers: 22, of: 20 } },
      change: RISE,
    });
    expect(target.querySelector('[style]')).toBeNull();
  });
});

describe('the motion of the count of the streak', () => {
  it('row 87: a rise shows the old number, hidden from a screen reader, only during the motion', () => {
    device(true);
    const target = render({ practice: days(12, 5), change: RISE });
    const [line] = lines(target);
    expect(line!.classList.contains('rise')).toBe(true);
    const old = line!.querySelector('.streak-count > .old')!;
    expect(old.textContent).toBe('4');
    expect(old.getAttribute('aria-hidden')).toBe('true');
    // The 2 numbers are in the box that cuts them, and the old one is first.
    expect([...line!.querySelectorAll('.streak-count > *')].map((one) => one.textContent)).toEqual([
      '4',
      '5',
    ]);
    // The text for a screen reader has the new count from the first render.
    expect(spoken(line!)).toBe('12 days practiced, 5 in a row');
    expect(region(target).textContent).toBe('');

    old.dispatchEvent(new Event('animationend'));
    flushSync();
    expect(line!.querySelector('.old')).toBeNull();
    expect(facts(line!)).toBe(IN_VIEW);
  });

  it('takes the old number away when its motion is canceled', () => {
    device(true);
    const target = render({ practice: days(12, 5), change: RISE });
    target.querySelector('.old')!.dispatchEvent(new Event('animationcancel'));
    flushSync();
    expect(target.querySelector('.old')).toBeNull();
  });

  it('row 88: with reduced motion, the old number is never in the markup', () => {
    device(false);
    const target = render({ practice: days(12, 5), change: RISE });
    const [line] = lines(target);
    expect(line!.querySelector('.old')).toBeNull();
    expect(line!.className).not.toMatch(/rise|enter/);
    expect(facts(line!)).toBe(IN_VIEW);
  });

  it.each<StreakChange>([{ kind: 'start' }, { kind: 'other' }])(
    'row 52: the kind $kind has only the new count, also after a break',
    (change) => {
      device(true);
      // The end showed 5 in a row before the break. The total of days has no 5.
      const target = render({ practice: days(13, 1), change });
      const [line] = lines(target);
      expect(line!.classList.contains('enter')).toBe(true);
      expect(line!.querySelector('.old')).toBeNull();
      expect(markup(target)).not.toContain('5');
      expect(spoken(line!)).toBe('13 days practiced, 1 in a row');
    },
  );

  it('row 60: the kind `none` has no motion and no old number', () => {
    device(true);
    const [line] = lines(render({ practice: days(12, 5), change: { kind: 'none' } }));
    expect(line!.className).not.toMatch(/rise|enter/);
    expect(line!.querySelector('.old')).toBeNull();
  });

  it('has no motion of the streak when no streak shows', () => {
    device(true);
    const [line] = lines(render({ practice: days(12), change: { kind: 'start' } }));
    expect(line!.className).not.toMatch(/rise|enter/);
  });
});

describe('the status region of an end', () => {
  it('is the next element after the list, not in view, and empty in the first render', () => {
    const target = render({ lines: NEW_WORDS, practice: days(12, 5), change: RISE });
    const status = region(target);
    expect(target.querySelectorAll('[role="status"]')).toHaveLength(1);
    expect(status.previousElementSibling).toBe(target.querySelector('ul.gains'));
    expect(status.textContent).toBe('');
    // The list and the region are in one box, so the region moves with the list.
    expect(status.parentElement!.className).toMatch(/\bgains-box\b/);
    // The day line in view is in no live region.
    expect(target.querySelector('li.day')!.closest('[role="status"], [aria-live]')).toBeNull();
  });

  it('is there with no line too', () => {
    const target = render();
    expect(target.querySelector('.gains-box')).toBeNull();
    expect(target.querySelectorAll('[role="status"]')).toHaveLength(1);
    expect(region(target).textContent).toBe('');
  });

  it.each<[string, boolean, StreakChange]>([
    ['a rise', true, RISE],
    ['a rise with reduced motion', false, RISE],
    ['a start at 1', true, { kind: 'start' }],
    ['a change by more than 1', true, { kind: 'other' }],
  ])('row 68: gets the text with the new count one time, after %s', (_, motion, change) => {
    vi.useFakeTimers();
    device(motion);
    const target = render({ practice: days(12, 5), change });
    const status = region(target);
    const writes: string[] = [];
    const observer = new MutationObserver(() => writes.push(status.textContent ?? ''));
    observer.observe(status, { childList: true, characterData: true, subtree: true });
    cleanup.push(() => observer.disconnect());
    // The player moves the focus to the title in the task of the render. The text comes later.
    vi.advanceTimersByTime(0);
    flushSync();
    expect(status.textContent).toBe('');
    afterAnnouncement();
    expect(status.textContent).toBe('12 days practiced, 5 in a row');
    // The end of the motion writes nothing more, and no timer takes the text away.
    target.querySelector('.old')?.dispatchEvent(new Event('animationend'));
    vi.advanceTimersByTime(60_000);
    flushSync();
    expect(status.textContent).toBe('12 days practiced, 5 in a row');
    expect(status.textContent).not.toContain('4');
  });

  it.each<[string, EndPractice, StreakChange]>([
    ['the kind `none`', days(12, 5), { kind: 'none' }],
    ['no day line', { ...NO_PRACTICE, goal: { answers: 10, of: 10 } }, RISE],
    ['no streak in view', days(12), { kind: 'start' }],
  ])('row 69: stays empty with %s', (_, practice, change) => {
    vi.useFakeTimers();
    const target = render({ practice, change });
    afterAnnouncement();
    expect(region(target).textContent).toBe('');
  });

  it('writes nothing after the learner left the end', () => {
    vi.useFakeTimers();
    const target = render({ practice: days(12, 5), change: RISE });
    const status = region(target);
    cleanup.pop()!();
    afterAnnouncement();
    expect(status.textContent).toBe('');
  });
});

describe('"Welcome back." on the lesson end', () => {
  function end(practice: EndPractice) {
    const target = document.body.appendChild(document.createElement('main'));
    const app = mount(EndScreen, {
      target,
      props: {
        draft: false,
        summary: '6 right, 2 to review.',
        words: [],
        newInReview: ['te-amma'],
        practice,
        onpath: () => {},
        onagain: () => {},
      },
    });
    flushSync();
    cleanup.push(() => {
      void unmount(app);
      target.remove();
    });
    return target;
  }

  it('is a paragraph below the title and above the counts of the run', () => {
    const target = end({ ...days(13, 1), welcomeBack: true });
    const text = target.querySelector('h1')!.nextElementSibling!;
    expect(text.tagName).toBe('P');
    expect(text.textContent).toBe('Welcome back.');
    expect(text.nextElementSibling).toBe(target.querySelector('.counts'));
    // It is in no live region, and it has no icon and no drawing.
    expect(text.closest('[role="status"], [aria-live]')).toBeNull();
    expect(text.querySelector('svg')).toBeNull();
  });

  it('shows with the day count off too', () => {
    const target = end({ ...NO_PRACTICE, welcomeBack: true });
    expect(target.querySelector('h1 + p')!.textContent).toBe('Welcome back.');
    expect(target.querySelector('li.day')).toBeNull();
  });

  it('is not there on each other lesson end', () => {
    const target = end(days(13, 1));
    expect(target.textContent).not.toContain('Welcome back.');
    expect(target.querySelector('h1')!.nextElementSibling).toBe(target.querySelector('.counts'));
  });

  it('no text names the missed days or a streak that ended', () => {
    const target = end({ ...days(13, 1), welcomeBack: true, goal: { answers: 22, of: 20 } });
    expect(target.textContent).not.toMatch(
      /lost|lose|miss|broke|ended|left|keep it|streak|hurry|expire|away|since|last time|ago/i,
    );
  });

  it('has the day line as the last line of the list, and the status region after the list', () => {
    const target = end({ ...days(13, 1), goal: { answers: 22, of: 20 } });
    expect(lines(target).map(spoken)).toEqual([
      '1 new word is now in review',
      '22 answers today. You reached your goal of 20.',
      '13 days practiced, 1 in a row',
    ]);
    expect(region(target).previousElementSibling).toBe(target.querySelector('ul.gains'));
  });
});
