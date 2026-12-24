// The lesson end: its parts and their order, the drawing, the list of gains and the table of words.
import { flushSync, mount, unmount, type ComponentProps } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { UserEvent } from '../events/types';
import { records } from '../../test/lesson-fixtures';
import { createItems } from './items';

let stored: UserEvent[] = [];
const listeners = new Set<() => void>();

vi.mock('../events/log', () => ({
  getEventLog: () => ({ events: async () => [...stored] }),
  onEventAppended: (listener: () => void) => {
    listeners.add(listener);
    return () => void listeners.delete(listener);
  },
}));
// The install box has its own tests (install.test.ts, e2e/install.spec.ts).
vi.mock('../pwa/install-now', () => ({
  installNow: () => 'button',
  askBrowserToInstall: async () => {},
}));
import EndScreen from './EndScreen.svelte';

let cleanup = () => {};
afterEach(() => {
  cleanup();
  stored = [];
  listeners.clear();
  vi.restoreAllMocks();
});

const items = createItems(records);
const WORDS = ['te-amma', 'te-akka', 'te-anna'].map(items.item);
const nothing = () => {};

function render(props: Partial<ComponentProps<typeof EndScreen>> = {}) {
  const target = document.body.appendChild(document.createElement('main'));
  const app = mount(EndScreen, {
    target,
    props: {
      draft: false,
      summary: '2 right, 1 to review.',
      words: WORDS,
      onpath: nothing,
      onagain: nothing,
      ...props,
    },
  });
  flushSync();
  cleanup = () => {
    void unmount(app);
    target.remove();
  };
  return target;
}

const settle = async () => {
  for (let i = 0; i < 10; i += 1) await Promise.resolve();
  flushSync();
};

let nextId = 0;
/** An event `secondsAgo` before now, on one device. */
function event(type: string, secondsAgo: number, payload: Record<string, unknown>): UserEvent {
  nextId += 1;
  return {
    id: `0190-${String(nextId).padStart(6, '0')}`,
    userId: 'user',
    deviceId: 'device',
    type,
    v: 1,
    occurredAt: new Date(Date.now() - secondsAgo * 1000).toISOString(),
    payload,
  };
}
const reviewed = (secondsAgo: number, itemRef: string) =>
  event('srs.reviewed', secondsAgo, {
    itemRef,
    quizType: 'recognition',
    promptFacet: 'script',
    answerFacet: 'gloss',
    grade: 'correct',
    lessonId: 'lesson-1',
  });
const runOf = (...refs: string[]) => [
  event('lesson.started', 60, { lessonId: 'lesson-1' }),
  ...refs.map((ref, i) => reviewed(50 - i, ref)),
  event('lesson.completed', 1, { lessonId: 'lesson-1' }),
];

/** The parts of the page, in the order of the DOM. */
const order = (target: HTMLElement, selectors: string[]) =>
  selectors.map((selector) => {
    const found = target.querySelector(selector);
    if (!found) throw new Error(`no ${selector}`);
    return found;
  });

describe('the lesson end', () => {
  it('has its parts in the order of the design standard', async () => {
    stored = runOf('te-amma');
    const target = render({ draft: true, install: true });
    await settle();
    const parts = order(target, [
      '.draft-banner',
      'svg.marigold',
      'h1',
      '.counts',
      'ul.gains',
      'table',
      '.install-box',
      '.actions',
    ]);
    parts.slice(1).forEach((part, i) => {
      expect(parts[i]!.compareDocumentPosition(part)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    });
    expect(target.querySelector('h1')!.textContent).toBe('Lesson complete');
    expect(target.querySelector('.counts')!.textContent).toBe('2 right, 1 to review.');
  });

  it('has the 2 buttons from the start, before the event log answers', () => {
    const target = render();
    const names = [...target.querySelectorAll('.actions button')].map((b) => b.textContent);
    expect(names).toEqual(['Back to the path', 'Do the lesson again']);
    expect(target.querySelector('.actions [disabled]')).toBeNull();
  });

  it('calls the handlers of the 2 buttons', () => {
    const onpath = vi.fn();
    const onagain = vi.fn();
    const target = render({ onpath, onagain });
    const [path, again] = target.querySelectorAll<HTMLButtonElement>('.actions button');
    path!.click();
    again!.click();
    expect(onpath).toHaveBeenCalledOnce();
    expect(onagain).toHaveBeenCalledOnce();
  });

  it('starts at its top when the step before left the page scrolled down', () => {
    const scrolled: Element[] = [];
    vi.spyOn(Element.prototype, 'scrollIntoView').mockImplementation(function (this: Element) {
      scrolled.push(this);
    });
    const top = vi.spyOn(Element.prototype, 'getBoundingClientRect');
    top.mockReturnValue({ top: -240 } as DOMRect);
    const target = render();
    expect(scrolled).toEqual([target.querySelector('.end')]);

    // A page that is not scrolled does not move.
    cleanup();
    top.mockReturnValue({ top: 0 } as DOMRect);
    render();
    expect(scrolled).toHaveLength(1);
  });

  it('moves the focus to "Back to the path" when the install box closes', async () => {
    // "Install" closes the box after the browser dialog (a mock here).
    for (const name of ['Not now', 'Install']) {
      const target = render({ install: true });
      const inBox = [...target.querySelectorAll<HTMLButtonElement>('.install-box button')];
      const pressed = inBox.find((one) => one.textContent?.trim() === name)!;
      pressed.focus();
      pressed.click();
      await settle();
      expect(target.querySelector('.install-box')).toBeNull();
      const path = target.querySelector('.actions button')!;
      expect(path.textContent?.trim()).toBe('Back to the path');
      expect(document.activeElement).toBe(path);
      cleanup();
    }
  });

  it('has no style attribute, so that the content security policy allows the page', async () => {
    stored = runOf('te-amma');
    const target = render({ draft: true, install: true });
    await settle();
    expect(target.querySelector('[style]')).toBeNull();
  });
});

describe('the drawing', () => {
  it('is an inline SVG that a screen reader skips, with no link to another file', () => {
    const svg = render().querySelector('svg.marigold')!;
    expect(svg.getAttribute('aria-hidden')).toBe('true');
    expect(svg.closest('button, a, [role], [tabindex]')).toBeNull();
    expect(svg.querySelector('use, image, a, text, title, [href]')).toBeNull();
  });

  it('has 3 rings of 16, 12 and 8 petals, a center and 14 pieces, each as one part', () => {
    const svg = render().querySelector('svg.marigold')!;
    const petals = (ring: string) => svg.querySelectorAll(`g.ring.${ring} > ellipse`).length;
    expect([petals('outer'), petals('second'), petals('inner')]).toEqual([16, 12, 8]);
    expect(svg.querySelectorAll('circle.center')).toHaveLength(1);
    expect(svg.querySelectorAll('.piece')).toHaveLength(14);
    // The pieces are the first parts, so that the flower is on top of a piece that moves out.
    const first = [...svg.children].slice(0, 14);
    expect(first.every((part) => part.classList.contains('piece'))).toBe(true);
  });
});

describe('the list of gains', () => {
  it('shows the count of the items that this run put into review', async () => {
    stored = runOf('te-amma', 'te-akka', 'te-amma');
    const target = render();
    await settle();
    const lines = [...target.querySelectorAll('ul.gains > li')];
    expect(lines.map((line) => line.textContent?.trim())).toEqual([
      '2 new words are now in review',
    ]);
    expect(lines[0]!.querySelector('strong')!.textContent).toBe('2');
    expect(lines[0]!.querySelector('svg[aria-hidden="true"]')).not.toBeNull();
    expect(target.querySelector('ul.gains')!.getAttribute('role')).toBe('list');
  });

  it('shows no list for a count of 0', async () => {
    stored = [
      event('lesson.started', 500, { lessonId: 'lesson-1' }),
      reviewed(400, 'te-amma'),
      event('lesson.completed', 300, { lessonId: 'lesson-1' }),
      ...runOf('te-amma'),
    ];
    const target = render();
    await settle();
    expect(target.querySelector('.gains')).toBeNull();
    expect(listeners.size).toBe(0);
  });

  it('shows the line when the last event of the run is stored after the screen shows', async () => {
    const events = runOf('te-amma');
    stored = events.slice(0, -1);
    const target = render();
    await settle();
    expect(target.querySelector('.gains')).toBeNull();
    stored = events;
    listeners.forEach((listener) => listener());
    await settle();
    expect(target.querySelector('.gains')!.textContent?.trim()).toBe('1 new word is now in review');
  });

  it('stops listening when the screen goes away', async () => {
    render();
    await settle();
    expect(listeners.size).toBe(1);
    cleanup();
    cleanup = () => {};
    expect(listeners.size).toBe(0);
  });

  it('has no score, percent, time or count of days on the page', async () => {
    stored = runOf('te-amma');
    const target = render();
    await settle();
    expect(target.textContent).not.toMatch(/%|percent|score|points|minute|streak|day|goal/i);
  });
});

describe('the table of words', () => {
  it('keeps its table roles, so that it stays a table as a list of blocks', () => {
    const table = render().querySelector('table')!;
    expect(table.getAttribute('role')).toBe('table');
    expect(table.querySelector('caption')!.textContent).toBe('Words in this lesson');
    const roles = (selector: string) =>
      [...table.querySelectorAll(selector)].map((cell) => cell.getAttribute('role'));
    expect(roles('thead, tbody')).toEqual(['rowgroup', 'rowgroup']);
    expect(roles('tr')).toEqual(['row', 'row', 'row', 'row']);
    expect(roles('th')).toEqual(['columnheader', 'columnheader', 'columnheader']);
    expect(new Set(roles('td'))).toEqual(new Set(['cell']));
  });

  it('marks the Telugu word and the romanization with their languages', () => {
    const cells = [...render().querySelectorAll('tbody tr:first-child td')];
    expect(cells.map((cell) => cell.getAttribute('lang'))).toEqual(['te', 'te-Latn', null]);
    expect(cells.map((cell) => cell.textContent)).toEqual(['అమ్మ', 'amma', '']);
  });

  it('does not use the class names of lesson.css, whose rules change the form of a cell', () => {
    const table = render().querySelector('table')!;
    expect(table.querySelector('.word, .rom')).toBeNull();
    expect(table.querySelectorAll('td.cell-word')).toHaveLength(3);
    expect(table.querySelectorAll('td.cell-rom')).toHaveLength(3);
  });

  it('is a table with long words only when a word has more than 3 clusters', () => {
    expect(render().querySelector('table')!.classList.contains('long')).toBe(false);
    cleanup();
    const long = { ...WORDS[0]!, ref: 'long', script: 'నమస్కారం' };
    expect(
      render({ words: [...WORDS, long] })
        .querySelector('table')!
        .classList.contains('long'),
    ).toBe(true);
  });

  it('is not there for a lesson with no words', () => {
    expect(render({ words: [] }).querySelector('table')).toBeNull();
  });
});
