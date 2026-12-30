// @vitest-environment node
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const read = vi.hoisted(() => vi.fn<() => Promise<ArrayBuffer | undefined>>());
vi.mock('../packs/packs', () => ({ readPackFont: read }));

const added: unknown[] = [];
const made: { family: string; descriptors: object }[] = [];
let broken = false;
class FakeFontFace {
  constructor(family: string, _bytes: ArrayBuffer, descriptors: object) {
    made.push({ family, descriptors });
  }
  async load() {
    if (broken) throw new Error('not a font');
  }
}

/** A fresh module, so that no test sees the fonts of another one. */
const fonts = () => import('./lesson-fonts');

beforeEach(() => {
  vi.resetModules();
  read.mockReset().mockResolvedValue(new ArrayBuffer(8));
  added.length = 0;
  made.length = 0;
  broken = false;
  vi.stubGlobal('FontFace', FakeFontFace);
  vi.stubGlobal('document', { fonts: { add: (face: unknown) => added.push(face) } });
});
afterEach(() => vi.unstubAllGlobals());

describe('lesson fonts', () => {
  it('has the font IDs of the lesson schema', async () => {
    const schema = JSON.parse(
      readFileSync(
        new URL('../../../../../content/schema/v1/lesson.json', import.meta.url),
        'utf8',
      ),
    ) as { $defs: { font: { enum: string[] } } };
    expect(Object.keys((await fonts()).LESSON_FONTS)).toEqual(schema.$defs.font.enum);
  });

  it('adds a font to the page one time', async () => {
    const { loadLessonFont } = await fonts();
    expect(await Promise.all([loadLessonFont('ntr'), loadLessonFont('ntr')])).toEqual([true, true]);
    expect(await loadLessonFont('ntr')).toBe(true);
    expect(read).toHaveBeenCalledTimes(1);
    expect(read).toHaveBeenCalledWith('te-core', 'ntr');
    expect(added).toHaveLength(1);
    expect(made).toEqual([{ family: 'ot-lesson-ntr', descriptors: {} }]);
  });

  it('makes Chathura larger', async () => {
    const { loadLessonFont } = await fonts();
    await loadLessonFont('chathura');
    expect(made[0]!.descriptors).toEqual({ sizeAdjust: '150%' });
  });

  it.each([
    ['is missing', () => read.mockResolvedValue(undefined)],
    ['cannot be read', () => read.mockRejectedValue(new Error('no database'))],
    ['is not a font', () => (broken = true)],
  ])('adds nothing if the font %s, and tries again later', async (_name, fail) => {
    const { loadLessonFont } = await fonts();
    fail();
    expect(await loadLessonFont('ntr')).toBe(false);
    expect(added).toEqual([]);
    broken = false;
    read.mockResolvedValue(new ArrayBuffer(8));
    expect(await loadLessonFont('ntr')).toBe(true);
  });

  it('reads nothing for an unknown ID', async () => {
    const { loadLessonFont } = await fonts();
    expect(await loadLessonFont('comic')).toBe(false);
    expect(read).not.toHaveBeenCalled();
  });

  it('falls back to the primary font stack', async () => {
    const { fontStack, PRIMARY_STACK } = await fonts();
    expect(fontStack('ntr')).toBe("'ot-lesson-ntr', var(--s-script-font)");
    expect(PRIMARY_STACK).toBe('var(--s-script-font)');
  });
});
