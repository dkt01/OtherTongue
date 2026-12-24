// The parts of Learn and Script that the page adds to the path: the next-lesson card with its
// word, the page of one lesson, and the unit header of a new learner
// (docs/design-standard/components/learning.md). The layout needs a real browser: e2e/path.spec.ts.
import { createRawSnippet, flushSync, mount, unmount, type Component } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { courseRows } from '../../test/course-fixtures';
import { fitCardWord, scrolls } from './card-word';
import { buildCourse } from './course';
import LessonCard from './LessonCard.svelte';
import LessonPage from './LessonPage.svelte';
import NextLessonCard from './NextLessonCard.svelte';
import type { UnitView } from './tiles';
import UnitHeader from './UnitHeader.svelte';
import { DRAFT_LESSON, type CardWord } from './view';

let cleanup = () => {};
afterEach(() => cleanup());

function render<Props extends Record<string, unknown>>(component: Component<Props>, props: Props) {
  const target = document.body.appendChild(document.createElement('main'));
  const app = mount(component, { target, props });
  flushSync();
  cleanup = () => {
    cleanup = () => {};
    void unmount(app);
    target.remove();
  };
  return target;
}

/** The text of an element as a screen reader gets it: one space between the parts. */
const words = (element: Element) => element.textContent!.replace(/\s+/g, ' ').trim();

const course = buildCourse(courseRows);
const mother = course.lessons[0]!;
const more = course.lessons[3]!;
const amma: CardWord = { script: 'అమ్మ', clusters: 2, romanization: 'amma', meaning: 'mother' };

describe('NextLessonCard', () => {
  const card = (change: Record<string, unknown> = {}) =>
    render(NextLessonCard, {
      lesson: mother,
      lead: 'Next lesson · Unit 1 · Lesson 1 · Speech',
      openLabel: 'Open next lesson',
      word: amma,
      lang: 'te',
      letter: 'అ',
      onopen: vi.fn(),
      ...change,
    });

  it('has the kicker, the word, the helpers, the title, the banner and the button, in order', () => {
    const target = card();
    expect(words(target.querySelector('.ncard')!)).toBe(
      `అ Next lesson · Unit 1 · Lesson 1 · Speech అమ్మ amma · mother Mother ${DRAFT_LESSON} Open next lesson`,
    );
    const title = target.querySelector('h2')!;
    expect(title.textContent).toBe('Mother');
    expect(title.getAttribute('tabindex')).toBe('-1');
  });

  it('has one control: the link that opens the lesson', () => {
    const onopen = vi.fn();
    const target = card({ onopen });
    const controls = target.querySelectorAll('a, button, [tabindex="0"]');
    expect(controls).toHaveLength(1);
    const link = controls[0] as HTMLAnchorElement;
    expect(link.getAttribute('href')).toBe('/lesson/te-lesson-1');
    expect(words(link)).toBe('Open next lesson');
    // Not the key of the button of a lesson page: that button can be of another lesson.
    expect(link.dataset.focus).toBe('next-open');
    link.click();
    expect(onopen).toHaveBeenCalledWith('te-lesson-1');
  });

  it('marks the word and its romanization with their languages', () => {
    const target = card();
    expect(target.querySelector('.ncard-word')!.getAttribute('lang')).toBe('te');
    expect(target.querySelector('.ncard-rom')!.getAttribute('lang')).toBe('te-Latn');
    // The word is text. It is not a control and not a name of one.
    expect(target.querySelector('.ncard-word')!.tagName).toBe('P');
  });

  it('gives the count of clusters of the word to the style sheet', () => {
    const word = card().querySelector<HTMLElement>('.ncard-word')!;
    expect(word.style.getPropertyValue('--_clusters')).toBe('2');
  });

  it('hides the drawing from a screen reader, with the language of its letter', () => {
    const art = card().querySelector('.ncard-art')!;
    expect(art.getAttribute('aria-hidden')).toBe('true');
    expect(art.querySelector('[lang="te"]')!.textContent).toBe('అ');
  });

  it('shows only the helper lines that are on', () => {
    const meaning = card({ word: { ...amma, romanization: undefined } });
    expect(words(meaning.querySelector('.ncard-help')!)).toBe('mother');
    cleanup();
    const romanization = card({ word: { ...amma, meaning: undefined } });
    expect(words(romanization.querySelector('.ncard-help')!)).toBe('amma');
    cleanup();
    const none = card({ word: { script: 'అమ్మ', clusters: 2 } });
    expect(none.querySelector('.ncard-help')).toBeNull();
    expect(none.querySelector('.ncard-word')!.textContent).toBe('అమ్మ');
  });

  it('has no word and no empty box for a lesson with no new word', () => {
    const target = card({ word: undefined });
    expect(target.querySelector('.ncard-word')).toBeNull();
    expect(target.querySelector('.ncard-help')).toBeNull();
    expect(target.querySelector('h2')!.textContent).toBe('Mother');
  });

  it('has the banner of ADR-0012 only on a draft lesson', () => {
    expect(card().querySelector('.ncard-draft')!.textContent).toBe(DRAFT_LESSON);
    cleanup();
    expect(card({ lesson: more }).querySelector('.ncard-draft')).toBeNull();
  });

  it('has the second color in the place Script', () => {
    expect(card().querySelector('.ncard')!.classList.contains('second')).toBe(false);
    cleanup();
    expect(card({ second: true }).querySelector('.ncard')!.classList.contains('second')).toBe(true);
  });
});

describe('the word of the card', () => {
  it('scrolls only when it is wider than its box', () => {
    expect(scrolls({ box: 296, wide: 296 })).toBe(false);
    // A part of a pixel is a rounding error.
    expect(scrolls({ box: 296, wide: 296.6 })).toBe(false);
    expect(scrolls({ box: 296, wide: 340 })).toBe(true);
    // No layout yet.
    expect(scrolls({ box: 0, wide: 0 })).toBe(false);
  });

  it('takes the focus when it scrolls, so that the keyboard can scroll it', () => {
    const word = document.body.appendChild(document.createElement('p'));
    const sizes = { box: 296, wide: 340 };
    Object.defineProperty(word, 'clientWidth', { get: () => sizes.box });
    Object.defineProperty(word, 'scrollWidth', { get: () => sizes.wide });
    const stop = fitCardWord(6)(word) as () => void;
    expect(word.style.getPropertyValue('--_clusters')).toBe('6');
    expect(word.getAttribute('tabindex')).toBe('0');
    expect(word.dataset.scrolls).toBe('');
    stop();
    word.remove();
  });

  it('takes no focus when it fits', () => {
    const word = document.body.appendChild(document.createElement('p'));
    Object.defineProperty(word, 'clientWidth', { get: () => 296 });
    Object.defineProperty(word, 'scrollWidth', { get: () => 250 });
    const stop = fitCardWord(2)(word) as () => void;
    expect(word.hasAttribute('tabindex')).toBe(false);
    expect(word.dataset.scrolls).toBeUndefined();
    stop();
    word.remove();
  });
});

describe('LessonCard', () => {
  const page = (change: Record<string, unknown> = {}) =>
    render(LessonCard, {
      lesson: mother,
      lead: 'Unit 1 · Lesson 1 · Speech',
      status: { state: 'not-started', word: 'Not started', facts: '' },
      openLabel: 'Open lesson',
      visible: { romanization: true, english: true },
      onopen: vi.fn(),
      ...change,
    });

  it('has the title as the heading of the level that the page gives', () => {
    expect(page({ level: 1 }).querySelector('h1')!.textContent!.trim()).toBe('Mother');
    cleanup();
    const title = page().querySelector('h2')!;
    expect(title.textContent!.trim()).toBe('Mother');
    expect(title.dataset.focus).toBe('lesson-heading');
  });

  it('has the banner of ADR-0012 only on a draft lesson', () => {
    expect(words(page().querySelector('.banner')!)).toBe(DRAFT_LESSON);
    cleanup();
    expect(page({ lesson: more }).querySelector('.banner')).toBeNull();
  });

  it('has the state as a tag, then the facts, in one line', () => {
    const plain = page().querySelector('.lesson-state')!;
    expect(words(plain)).toBe('Not started');
    expect(plain.querySelector('.state-tag')!.className).toContain('not-started');
    // Only "Done" has the check mark. It is a decoration.
    expect(plain.querySelector('svg')).toBeNull();
    cleanup();
    const done = page({
      status: { state: 'done', word: 'Done', facts: '1 time · last activity 3 December' },
    }).querySelector('.lesson-state')!;
    expect(words(done)).toBe('Done · 1 time · last activity 3 December');
    expect(words(done.querySelector('.state-tag.done')!)).toBe('Done');
    expect(done.querySelector('svg')!.getAttribute('aria-hidden')).toBe('true');
  });

  it('has no state line on the page of the next lesson', () => {
    expect(page({ status: undefined }).querySelector('.lesson-state')).toBeNull();
  });

  it('has the parts in the order of the page: title, switches, banner, state, words, action', () => {
    const afterTitle = createRawSnippet(() => ({ render: () => '<p>switches</p>' }));
    const target = page({ afterTitle });
    expect(words(target.querySelector('.lesson-card')!)).toBe(
      `Unit 1 · Lesson 1 · Speech Mother switches ${DRAFT_LESSON} Not started అమ్మ amma mother Open lesson`,
    );
  });

  it('has the words of the lesson and the link that opens it', () => {
    const target = page();
    expect(words(target.querySelector('.words')!)).toBe('అమ్మ amma mother');
    const link = target.querySelector('a')!;
    expect(link.getAttribute('href')).toBe('/lesson/te-lesson-1');
    expect(words(link)).toBe('Open lesson');
    expect(link.dataset.focus).toBe('open');
  });
});

describe('LessonPage', () => {
  const page = (status: 'completed' | 'in-progress', showStatus = true) =>
    render(LessonPage, {
      lesson: mother,
      progress: {
        lessonId: mother.id,
        status,
        completions: status === 'completed' ? 1 : 0,
        everCompleted: status === 'completed',
        // Noon, so that the local date is the same in every time zone.
        lastActivityAt: '2026-01-01T12:00:00Z',
      },
      lead: 'Unit 1 · Lesson 1 · Speech',
      level: 2,
      showStatus,
      openLabel: 'Open lesson',
      visible: { romanization: true, english: true },
      onopen: vi.fn(),
      onreset: vi.fn(),
    });
  const links = (target: Element) => [...target.querySelectorAll('a')].map(words);

  it('has the redo actions in place of the open link on a done lesson only', () => {
    const done = page('completed');
    expect(done.querySelector('[data-focus="lesson-heading"]')!.textContent!.trim()).toBe('Mother');
    expect(links(done)).toEqual(['Practice again']);
    expect(words(done)).toContain('Start again from scratch');
    cleanup();
    const started = page('in-progress');
    expect(links(started)).toEqual(['Open lesson']);
    expect(words(started)).not.toContain('Start again from scratch');
  });

  it('has the state line of the progress, and none on the page of the next lesson', () => {
    expect(words(page('completed').querySelector('.lesson-state')!)).toBe(
      'Done · 1 time · last activity 1 January',
    );
    cleanup();
    expect(words(page('in-progress').querySelector('.lesson-state')!)).toBe(
      'Started, not finished · last activity 1 January',
    );
    cleanup();
    expect(page('in-progress', false).querySelector('.lesson-state')).toBeNull();
  });
});

describe('UnitHeader for a new learner', () => {
  const unit: UnitView = {
    id: 'te-unit-1',
    number: 1,
    title: 'Family',
    done: 0,
    total: 3,
    stamped: false,
    fill: 'accent',
  };
  const header = (props: { plain?: boolean; open?: boolean; unit?: UnitView }) =>
    render(UnitHeader, { unit, open: true, ontoggle: () => {}, ...props });

  it('says the count of lessons, with no zero and no empty bar', () => {
    const target = header({ plain: true });
    expect(words(target.querySelector('button')!)).toBe('Unit 1 Family 3 lessons');
    expect(target.querySelector('.uhead-bar')).toBeNull();
  });

  it('uses the singular for a unit with 1 lesson', () => {
    const target = header({ plain: true, unit: { ...unit, total: 1 } });
    expect(words(target.querySelector('button')!)).toBe('Unit 1 Family 1 lesson');
  });

  it('says "n of m done" with its bar for each other learner', () => {
    const target = header({});
    expect(words(target.querySelector('button')!)).toBe('Unit 1 Family 0 of 3 done');
    expect(target.querySelector('.uhead-bar')).not.toBeNull();
  });
});
