import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { keyNames, teluguComposer, teluguLayout } from '../src/keyboard.ts';
import type { KeyDef } from '../src/keyboard.ts';

const html = readFileSync(
  fileURLToPath(new URL('../../../design/keyboard/index.html', import.meta.url)),
  'utf8',
);

/** Read a `const NAME = [...]` array literal of single-quoted strings from the prototype. */
function fixture(name: string): string[][] | string[] {
  const m = new RegExp(`const ${name} = (\\[[\\s\\S]*?\\]);`).exec(html);
  if (!m?.[1]) throw new Error(`${name} not found in design/keyboard/index.html`);
  return JSON.parse(m[1].replaceAll("'", '"').replace(/,(\s*\])/g, '$1')) as string[][] | string[];
}

const outputs = (row: KeyDef[]): string[] => row.map((k) => k.output);
const page = (id: string) => {
  const p = teluguLayout.pages.find((x) => x.id === id);
  if (!p) throw new Error(`no page ${id}`);
  return p;
};

describe('layout matches design/keyboard/index.html', () => {
  const MODS = fixture('MODS') as string[];

  it('has two pages in tab order, consonants first to open', () => {
    expect(teluguLayout.lang).toBe('te');
    expect(teluguLayout.pages.map((p) => p.id)).toEqual(['vowels', 'consonants']);
    expect(teluguLayout.defaultPage).toBe('consonants');
  });

  it('vowels page: two vowel rows then the modifiers', () => {
    const rows = page('vowels').rows.map(outputs);
    expect(rows).toEqual([...(fixture('VOWELS') as string[][]), MODS]);
  });

  it('consonants page: five rows, then virama, modifiers, ZWNJ, ZWJ', () => {
    const rows = page('consonants').rows.map(outputs);
    expect(rows).toEqual([...(fixture('CONS') as string[][]), ['్', ...MODS, '‌', '‍']]);
  });

  it('sign row: one optional row, shown after a consonant or a virama, signs then virama', () => {
    expect(teluguLayout.optionalRows).toHaveLength(1);
    const row = teluguLayout.optionalRows[0];
    expect(row?.context).toEqual(['after-consonant', 'after-virama']);
    expect(outputs(row?.keys ?? [])).toEqual([...(fixture('SIGN_ROW') as string[]), '్']);
  });

  it('sign keys show the sign on a dotted circle and compose to that sign', () => {
    const signs = (teluguLayout.optionalRows[0]?.keys ?? []).filter((k) => k.role === 'sign');
    expect(signs.map((k) => k.glyph)).toEqual([...'ా ి ీ ు ూ ె ే ై ొ ో ౌ'.split(' ')].map((s) => `◌${s}`));
    for (const k of signs) {
      expect(teluguComposer.compose('క', k.output)?.insert).toBe(k.glyph.slice(1));
    }
  });

  it('every optional row context is a context that the composer can return', () => {
    const seen = new Set(['క', 'క్', ''].map((t) => teluguComposer.context(t)));
    for (const c of teluguLayout.optionalRows[0]?.context ?? []) expect(seen.has(c)).toBe(true);
  });

  it('bottom row: space, backspace, enter, hide', () => {
    expect(teluguLayout.bottomRow.map((k) => k.role)).toEqual([
      'space',
      'backspace',
      'enter',
      'hide',
    ]);
    expect(teluguLayout.bottomRow.map((k) => k.output)).toEqual([' ', '\b', '\n', '']);
  });
});

describe('key ids and names', () => {
  const pageKeys = (p: { rows: KeyDef[][] }) => p.rows.flat();
  const all: KeyDef[] = [
    ...teluguLayout.pages.flatMap(pageKeys),
    ...teluguLayout.optionalRows.flatMap((r) => r.keys),
    ...teluguLayout.bottomRow,
  ];

  it('key ids are ASCII and unique within what shows together', () => {
    for (const k of all) expect(k.id).toMatch(/^te-[a-z-]+$/);
    for (const p of teluguLayout.pages) {
      const ids = [
        ...pageKeys(p),
        ...teluguLayout.optionalRows.flatMap((r) => r.keys),
        ...teluguLayout.bottomRow,
      ].map((k) => k.id);
      expect(new Set(ids).size).toBe(ids.length);
    }
  });

  it('every key and tab has an English and a Telugu draft name', () => {
    const nameIds = [...all.map((k) => k.nameId), ...teluguLayout.pages.map((p) => p.tabNameId)];
    for (const id of nameIds) {
      const n = keyNames[id];
      expect(n, id).toBeDefined();
      expect(n?.en.text.length, id).toBeGreaterThan(0);
      expect(n?.te.text.length, id).toBeGreaterThan(0);
      expect(n?.en.verification).toBe('draft');
      expect(n?.te.verification).toBe('draft');
      expect(/[ఀ-౿]/.test(n?.te.text ?? ''), id).toBe(true);
    }
  });

  it('the names table has no unused entry', () => {
    const used = new Set([
      ...all.map((k) => k.nameId),
      ...teluguLayout.pages.map((p) => p.tabNameId),
    ]);
    for (const id of Object.keys(keyNames)) expect(used.has(id), id).toBe(true);
  });

  it('all names are draft', () => {
    for (const n of Object.values(keyNames)) {
      expect(n.en.verification).toBe('draft');
      expect(n.te.verification).toBe('draft');
    }
  });
});
