import { describe, expect, it } from 'vitest';
import { mainNext, scriptNext, type Ranked } from './next';

const speech = (id: string): Ranked => ({ id, strand: 'speech' });
const script = (id: string): Ranked => ({ id, strand: 'script' });

// The course of the examples in design/OtherTongue-6l7.32/README.md: units 1 and 2 have speech
// lessons only. In unit 3, lessons 2, 4, 6 and 8 are script lessons.
const early = ['a1', 'a2', 'b1', 'b2'];
const unit3 = Array.from({ length: 10 }, (_, i) =>
  [2, 4, 6, 8].includes(i + 1) ? script(`L${i + 1}`) : speech(`L${i + 1}`),
);
const course = [...early.map(speech), ...unit3, speech('d1'), script('d2')];

describe('the "Next" rule', () => {
  it.each([
    ['nothing', [], 'a1', 'L2'],
    ['units 1 and 2', early, 'L1', 'L2'],
    ['units 1 and 2, L1, L2', [...early, 'L1', 'L2'], 'L3', 'L4'],
    ['speech only', [...early, 'L1', 'L3'], 'L4', 'L2'],
    ['script only', ['L2'], 'a1', 'L4'],
    ['speech first', [...early, 'L1', 'L3', 'L5', 'L7'], 'L8', 'L2'],
    ['speech first, then L2', [...early, 'L1', 'L3', 'L5', 'L7', 'L2'], 'L4', 'L4'],
    ['speech first, then L8', [...early, 'L1', 'L3', 'L5', 'L7', 'L8'], 'L9', 'L2'],
  ])('with %s completed', (_name, completed, main, tab) => {
    const done = new Set(completed);
    expect(mainNext(course, done)?.id).toBe(main);
    expect(scriptNext(course, done)?.id).toBe(tab);
  });

  it('gives no main "Next" when no strand offers one, but the Script tab still can', () => {
    const left = ['a2', 'L1', 'L3', 'L4'];
    const done = new Set(course.map((l) => l.id).filter((id) => !left.includes(id)));
    expect(mainNext(course, done)).toBeNull();
    expect(scriptNext(course, done)?.id).toBe('L4');
  });

  it('gives no "Next" at all when every lesson was completed', () => {
    const done = new Set(course.map((l) => l.id));
    expect(mainNext(course, done)).toBeNull();
    expect(scriptNext(course, done)).toBeNull();
  });

  it('ignores a completed lesson that the pack no longer has', () => {
    expect(mainNext(course, new Set(['gone']))?.id).toBe('a1');
  });

  it('handles an empty course', () => {
    expect(mainNext([], new Set())).toBeNull();
    expect(scriptNext([], new Set())).toBeNull();
  });
});
