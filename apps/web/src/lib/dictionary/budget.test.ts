// @vitest-environment node
import { beforeAll, describe, expect, it } from 'vitest';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { execFileSync } from 'node:child_process';
import { rolldown } from 'rolldown';
import * as lang from '@othertongue/lang-te/text';
import { buildIndex, search, serializeIndex, type Lexeme } from './search';
import { wordList } from './word-list';

const root = fileURLToPath(new URL('../../../../../', import.meta.url));
const bytes = (value: unknown) => Buffer.byteLength(JSON.stringify(value));
const median = (values: number[]) => values.sort((a, b) => a - b)[Math.floor(values.length / 2)]!;
// Thread CPU time, not elapsed time. See specs/dictionary.md section 9, definition 9.
const cpuMilliseconds = (start: NodeJS.CpuUsage) => {
  const used = process.threadCpuUsage(start);
  return (used.user + used.system) / 1000;
};

/** The lexemes of the full pack in strict mode and in alpha mode (definition 3). */
function buildPacks(): Lexeme[][] {
  const script = `import {validateContent} from './packages/content-tools/src/validate.ts';
    import {buildPack} from './packages/content-tools/src/pack/build.ts';
    const {corpus,errors}=validateContent({root:'content',schemaDir:'content/schema/v1'});
    if(errors.length) throw new Error(JSON.stringify(errors));
    console.log(JSON.stringify(['strict','alpha'].map(mode => buildPack({corpus,language:'te',version:1,mode,checkAudio:false}).pack.items.filter(x => x.type === 'lexeme'))));`;
  return JSON.parse(
    execFileSync(process.execPath, ['--input-type=module', '-e', script], {
      cwd: root,
      encoding: 'utf8',
    }),
  ) as Lexeme[][];
}

describe('dictionary budgets', () => {
  let packs: Lexeme[][];
  beforeAll(() => {
    // The larger pack goes first: two tests measure packs[0].
    packs = buildPacks().sort((a, b) => bytes(b) - bytes(a));
  }, 30000);

  it('fits the full pack and scale fixture, and keeps the index on serialization', () => {
    const rows = packs[0]!;
    const full = buildIndex(rows, lang);
    expect(bytes(serializeIndex(full))).toBeLessThanOrEqual(bytes(rows) / 2);
    expect(bytes(serializeIndex(full))).toBeLessThanOrEqual(1024 * 1024);
    const scale = Array.from({ length: 5000 }, (_, i) => ({
      ...rows[i % rows.length]!,
      id: `scale-${i}`,
      forms: rows[i % rows.length]!.forms?.map((form) => ({
        ...form,
        id: `scale-${i}-${form.id}`,
      })),
    }));
    const times: number[] = [];
    let scaled = full;
    for (let i = 0; i < 5; i++) {
      const start = process.threadCpuUsage();
      scaled = buildIndex(scale, lang);
      times.push(cpuMilliseconds(start));
    }
    expect(bytes(serializeIndex(scaled))).toBeLessThanOrEqual(bytes(scale) / 2);
    expect(median(times)).toBeLessThanOrEqual(300);
    const restored = JSON.parse(JSON.stringify(serializeIndex(scaled))) as typeof scaled;
    expect(search(restored, 'ka', lang)).toEqual(search(scaled, 'ka', lang));
    // `t` is the letter with the most hits, so it is the slowest one-letter query.
    for (const query of ['ka', 't']) {
      const queryTimes: number[] = [];
      for (let i = 0; i < 20; i++) {
        const start = process.threadCpuUsage();
        for (let j = 0; j < 10; j++) search(scaled, query, lang);
        queryTimes.push(cpuMilliseconds(start) / 10);
      }
      expect(median(queryTimes), query).toBeLessThanOrEqual(20);
    }
  }, 30000);

  it('keeps the word list of the full pack within 1,000 words, in one order', () => {
    for (const rows of packs) {
      // Each second word is learned, to check the filter on real rows too.
      const learned = new Set(rows.filter((_, i) => i % 2).map((row) => row.id));
      for (const onlyLearned of [false, true]) {
        const result = wordList(rows, learned, onlyLearned);
        expect(wordList([...rows].reverse(), learned, onlyLearned)).toEqual(result);
        const letters = result.groups.map((group) => group.letter);
        expect(letters).toEqual([...new Set(letters)].sort());
        expect(letters).not.toContain('Other');
        expect(result.groups.every((group) => group.words.length > 0)).toBe(true);
        const listed = result.groups.flatMap((group) => group.words.map((w) => w.word));
        expect(listed.length).toBe(result.count);
        expect(listed.filter((w) => w.part_of_speech === 'akshara')).toEqual([]);
        expect(listed.filter((w) => /^te-digit-/.test(w.id))).toEqual([]);
      }
      expect(wordList(rows, new Set(), false).count).toBeLessThanOrEqual(1000);
    }
  });

  it('orders the 5,000 words of the scale fixture within 50 ms', () => {
    const words = wordList(packs[0]!, new Set(), false).groups.flatMap((g) => g.words);
    const scale = Array.from({ length: 5000 }, (_, i) => ({
      ...words[i % words.length]!.word,
      id: `scale-${i}`,
    }));
    const learned = new Set(scale.map((word) => word.id));
    const times: number[] = [];
    for (let i = 0; i < 5; i++) {
      const start = process.threadCpuUsage();
      const result = wordList(scale, learned, true);
      times.push(cpuMilliseconds(start));
      expect(result.count).toBe(5000);
    }
    expect(median(times)).toBeLessThanOrEqual(50);
  });

  it('keeps the minified module within 4 KiB gzip', async () => {
    const bundle = await rolldown({
      input: fileURLToPath(new URL('./search.ts', import.meta.url)),
      logLevel: 'silent',
    });
    const { output } = await bundle.generate({ format: 'esm', minify: true });
    const code = output.map((chunk) => ('code' in chunk ? chunk.code : '')).join('');
    expect(gzipSync(code).length).toBeLessThanOrEqual(4096);
  });
});
