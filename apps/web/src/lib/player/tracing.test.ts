// The tracing step: the guide, the canvas and the pen (docs/specs/lessons.md section 11).
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { records } from '../../test/lesson-fixtures';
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
  part_of_speech: 'akshara' as const,
};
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
  it('names the target with its romanization in the task line', () => {
    expect(heading(step, items)).toBe('Trace the letter kaa');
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

  it('draws each stroke at the canvas size', () => {
    const context = fakeContext();
    drawStrokes(
      context as unknown as CanvasRenderingContext2D,
      [
        [
          [0, 0],
          [0.5, 1],
        ],
        [[1, 1]],
      ],
      { width: 100, height: 200, pen: 8, color: 'red' },
    );
    expect(context.clearRect).toHaveBeenCalledWith(0, 0, 100, 200);
    expect(context.stroke).toHaveBeenCalledTimes(2);
    expect(context.lineTo).toHaveBeenCalledWith(50, 200);
    expect(context.strokeStyle).toBe('red');
    expect(context.lineWidth).toBe(8);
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
    expect(context.lineWidth).toBe(PEN_PX * window.devicePixelRatio);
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
