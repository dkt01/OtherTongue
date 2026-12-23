// The tracing step: the guide, the canvas and the pen (docs/specs/lessons.md section 11).
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { records } from '../../test/lesson-fixtures';
import type { PlayerRecord } from './types';
import type { Quiz, StepState } from '../lesson/types';
import { createItems } from './items';
import { heading } from './messages';
import type { QuizItemProps } from './quiz-items';
import TracingItem from './TracingItem.svelte';
import { drawStrokes, PEN_PX, pointIn, tracePad } from './tracing';

/** A vowel sign is taught on a carrier: the record holds the whole syllable. */
const sign = {
  type: 'lexeme' as const,
  id: 'te-akshara-sign-aa',
  script: 'కా',
  romanization_iso15919: 'kā',
  romanization_casual: ['kaa'],
  gloss_en: ['the vowel sign aa'],
  part_of_speech: 'akshara' as const,
};

/** The course content, read only. */
const json = <T>(files: Record<string, unknown>) => Object.values(files) as T[];
const course = createItems(
  json<PlayerRecord>(
    import.meta.glob('../../../../../content/te/lexemes/*.json', {
      eager: true,
      import: 'default',
    }),
  ),
);
const targets = new Set(
  json<{ steps: { quiz?: Quiz }[] }>(
    import.meta.glob('../../../../../content/te/lessons/*.json', {
      eager: true,
      import: 'default',
    }),
  ).flatMap((lesson) =>
    lesson.steps.flatMap(({ quiz }) => (quiz?.type === 'tracing' ? [quiz.target] : [])),
  ),
);
const items = createItems([...records, sign]);
const quiz: Quiz = { type: 'tracing', target: sign.id };
const step = { kind: 'tracing', quiz } as StepState & { kind: 'tracing' };

const cleanups: (() => void)[] = [];
afterEach(() => {
  cleanups.splice(0).forEach((clean) => clean());
  vi.restoreAllMocks();
});

function render(earlier: boolean) {
  const target = document.body.appendChild(document.createElement('div'));
  const props = { step, items, earlier } as unknown as QuizItemProps;
  const app = mount(TracingItem, { target, props });
  flushSync();
  cleanups.push(() => {
    void unmount(app);
    target.remove();
  });
  return target;
}

const fakeContext = () => ({
  clearRect: vi.fn(),
  beginPath: vi.fn(),
  moveTo: vi.fn(),
  lineTo: vi.fn(),
  stroke: vi.fn(),
  strokeStyle: '',
  lineWidth: 0,
  lineCap: '',
  lineJoin: '',
});

describe('the tracing step', () => {
  it('names the target with its meaning and its romanization in the task line', () => {
    expect(heading(step, items)).toBe('Trace the vowel sign aa, kaa');
    const plain = { ...step, quiz: { ...quiz, target: 'te-akshara-a' } } as typeof step;
    expect(heading(plain, items)).toBe('Trace the letter a');
  });

  it('gives each tracing target of the course its own task line', () => {
    expect(targets.size).toBeGreaterThan(0);
    const lines = [...targets].map((target) =>
      heading({ kind: 'tracing', quiz: { type: 'tracing', target } } as typeof step, course),
    );
    expect(lines.filter((line, i) => lines.indexOf(line) !== i)).toEqual([]);
    for (const [i, target] of [...targets].entries()) {
      expect(lines[i]!.split(/\W+/)).toContain(course.item(target).romanization);
    }
  });

  it('shows the whole carrier syllable of a vowel sign, as Telugu text under the canvas', () => {
    const target = render(false);
    const guide = target.querySelector('.guide')!;
    expect(guide.textContent).toBe('కా');
    expect(guide.getAttribute('lang')).toBe('te');
    const canvas = target.querySelector('canvas')!;
    expect(canvas.getAttribute('aria-hidden')).toBe('true');
    expect(guide.compareDocumentPosition(canvas)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it('has no canvas on an earlier step', () => {
    const target = render(true);
    expect(target.querySelector('.guide')!.textContent).toBe('కా');
    expect(target.querySelector('canvas')).toBeNull();
  });
});

describe('the pen', () => {
  it('keeps a point as a part of the canvas size', () => {
    expect(pointIn({ left: 10, top: 20, width: 200, height: 100 }, 60, 95)).toEqual([0.25, 0.75]);
  });

  it('draws each stroke at the canvas size, on a halo', () => {
    const context = fakeContext();
    const lines: [string, number][] = [];
    context.stroke.mockImplementation(() => lines.push([context.strokeStyle, context.lineWidth]));
    drawStrokes(
      context as unknown as CanvasRenderingContext2D,
      [
        [
          [0, 0],
          [0.5, 1],
        ],
        [[1, 1]],
      ],
      { width: 100, height: 200, pen: 8, color: 'red', halo: 'white' },
    );
    expect(context.clearRect).toHaveBeenCalledWith(0, 0, 100, 200);
    expect(context.lineTo).toHaveBeenCalledWith(50, 200);
    // Both halos, then both strokes.
    expect(lines).toEqual([
      ['white', 14],
      ['white', 14],
      ['red', 8],
      ['red', 8],
    ]);
    // A tap has one point. Its line still has a length, so it shows as a dot.
    expect(context.lineTo).toHaveBeenLastCalledWith(100.01, 200);
  });

  it('sizes the bitmap to the screen, and keeps the pen width after a zoom', () => {
    let resize = () => {};
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback: () => void) {
          resize = callback;
        }
        observe() {}
        disconnect() {}
      },
    );
    const context = fakeContext();
    const canvas = document.createElement('canvas');
    canvas.getContext = (() => context) as unknown as HTMLCanvasElement['getContext'];
    Object.defineProperty(canvas, 'clientWidth', { value: 100 });
    Object.defineProperty(canvas, 'clientHeight', { value: 50 });
    vi.stubGlobal('devicePixelRatio', 2);
    cleanups.push(tracePad(canvas).destroy, () => vi.unstubAllGlobals());
    resize();
    expect([canvas.width, canvas.height]).toEqual([200, 100]);
    expect(context.lineWidth).toBe(PEN_PX * 2);
    // A zoom with no resize: the bitmap stays, so the pen does too.
    vi.stubGlobal('devicePixelRatio', 4);
    canvas.setPointerCapture = vi.fn();
    canvas.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 1, button: 0 }));
    expect(context.lineWidth).toBe(PEN_PX * 2);
  });

  it('draws while one pointer is down, and stops when it is up', () => {
    const context = fakeContext();
    const canvas = document.createElement('canvas');
    canvas.getContext = (() => context) as unknown as HTMLCanvasElement['getContext'];
    canvas.setPointerCapture = vi.fn();
    canvas.getBoundingClientRect = () => ({ left: 0, top: 0, width: 100, height: 100 }) as DOMRect;
    const pad = tracePad(canvas);
    cleanups.push(pad.destroy);
    const send = (type: string, pointerId: number, x: number, button = 0) =>
      canvas.dispatchEvent(new PointerEvent(type, { pointerId, button, clientX: x, clientY: 0 }));
    const points = () => context.lineTo.mock.calls.length;

    send('pointermove', 1, 10);
    send('pointerdown', 1, 10, 2);
    expect(points()).toBe(0);
    send('pointerdown', 1, 10);
    expect(context.lineWidth).toBe(PEN_PX);
    const one = points();
    expect(one).toBeGreaterThan(0);
    send('pointerdown', 2, 50);
    send('pointermove', 2, 60);
    expect(points()).toBe(one);
    send('pointermove', 1, 20);
    expect(points()).toBeGreaterThan(one);
    send('pointerup', 1, 20);
    const all = points();
    send('pointermove', 1, 30);
    expect(points()).toBe(all);
  });
});
