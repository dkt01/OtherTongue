/** Pure dictionary index. Supply lexemes from the pack read layer. */
export interface Spelling {
  script: string;
  accepted_spellings?: string[];
  romanization_casual: string[];
  romanization_iso15919: string;
  search_spellings?: string[];
  gloss_en?: string[];
}
export interface Lexeme extends Spelling {
  id: string;
  part_of_speech: string;
  tags?: string[];
  forms?: (Spelling & { id: string })[];
}
export interface Language {
  normalizeTelugu(s: string): string;
  normalizeLatin(s: string): string;
  searchKey(s: string): string;
  hasNativeScript(s: string): boolean;
}
type Field =
  | 'script'
  | 'accepted_spellings'
  | 'romanization_casual'
  | 'romanization_iso15919'
  | 'search_spellings'
  | 'gloss_en';
type Kind = 's' | 'l' | 'e';
// Identical text and normalization need only one string. Otherwise keep both, plus a Latin key
// only when it differs from the normalized string.
type Atom = string | number;
type Value = Atom | [Atom, Atom, Atom?];
type Holder = (number | Value)[][];
type Entry = [id: Atom, tags: Atom[], holder: Holder, forms?: [Atom, Holder][]];
export type Index = [pool: string[], entries: Entry[]];
export const serializeIndex = (index: Index): Index => index;
const digits = /\p{Nd}/u;
const english = (s: string) =>
  s
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/['\u2019]/g, '')
    .replace(/[^a-z]+/g, ' ')
    .trim();
const latin = (s: string, lang: Language) => lang.normalizeLatin(s.replace(/[.,?!]/g, ''));
const fieldNames: Field[][] = [
  ['script', 'accepted_spellings', 'search_spellings'],
  ['romanization_casual', 'romanization_iso15919', 'search_spellings'],
  ['gloss_en'],
];

/** `buildIndexSteps` yields after this many entries, or after 20 times as many strings. */
const STEP = 10;

export function buildIndex(lexemes: readonly Lexeme[], lang: Language): Index {
  const steps = buildIndexSteps(lexemes, lang);
  let step = steps.next();
  while (!step.done) step = steps.next();
  return step.value;
}

/** `buildIndex` in parts, so that the caller can let the browser work between two of them. */
export function* buildIndexSteps(
  lexemes: readonly Lexeme[],
  lang: Language,
): Generator<void, Index> {
  const makeHolder = (item: Spelling): Holder => {
    const searches = item.search_spellings ?? [];
    const fields = [
      [
        [item.script],
        item.accepted_spellings ?? [],
        searches.filter((s) => lang.hasNativeScript(s)),
      ],
      [
        item.romanization_casual,
        [item.romanization_iso15919],
        searches.filter((s) => !lang.hasNativeScript(s)),
      ],
      [item.gloss_en ?? []],
    ];
    return fields.map((lists, group) => {
      const output: (number | Value)[] = [];
      const seen = new Set<string>();
      let position = 0;
      lists.forEach((items, field) =>
        items.forEach((text) => {
          const code = position++ * 3 + field;
          const norm =
            group === 0
              ? digits.test(text)
                ? ''
                : lang.normalizeTelugu(text)
              : group === 1
                ? latin(text, lang)
                : english(text);
          if (!norm || seen.has(norm)) return;
          seen.add(norm);
          const key = group === 1 ? lang.searchKey(norm) : norm;
          const value: Value =
            text === norm && key === norm
              ? text
              : key === norm
                ? [text, norm]
                : [text, text === norm ? 0 : norm, key];
          output.push(code, value);
        }),
      );
      return output;
    });
  };
  const entries: Entry[] = [];
  for (const l of lexemes) {
    if (l.part_of_speech === 'akshara') continue;
    const entry: Entry = [l.id, l.tags ?? [], makeHolder(l)];
    if (l.forms?.length) entry.push(l.forms.map((f): [Atom, Holder] => [f.id, makeHolder(f)]));
    entries.push(entry);
    if (entries.length % STEP === 0) yield;
  }
  const counts = new Map<string, number>();
  const walk = function* (fn: (s: string) => Atom) {
    const visitHolder = (h: Holder) =>
      h.forEach((group) => {
        for (let i = 1; i < group.length; i += 2) {
          const v = group[i]!;
          if (typeof v === 'string') group[i] = fn(v);
          else if (Array.isArray(v))
            v.forEach((x, j) => {
              if (typeof x === 'string') v[j] = fn(x);
            });
        }
      });
    for (const [at, e] of entries.entries()) {
      if (at % STEP === 0) yield;
      if (typeof e[0] === 'string') e[0] = fn(e[0]);
      e[1] = e[1].map((s) => (typeof s === 'string' ? fn(s) : s));
      visitHolder(e[2]);
      e[3]?.forEach((f) => {
        if (typeof f[0] === 'string') f[0] = fn(f[0]);
        visitHolder(f[1]);
      });
    }
  };
  yield* walk((s) => {
    counts.set(s, (counts.get(s) ?? 0) + 1);
    return s;
  });
  // The bytes that the pool saves for each string. Count them once: an encode in the sort
  // comparator costs much time on a slow phone.
  const encoder = new TextEncoder();
  const savings: [string, number][] = [];
  let seen = 0;
  for (const [s, n] of counts) {
    if (++seen % (STEP * 20) === 0) yield;
    const saved = (encoder.encode(s).length - 3) * (n - 1);
    if (saved > 5) savings.push([s, saved]);
  }
  yield;
  const pool = savings.sort((a, b) => b[1] - a[1]).map(([s]) => s);
  const ids = new Map(pool.map((s, i) => [s, i + 1]));
  yield* walk((s) => ids.get(s) ?? s);
  return [pool, entries];
}

export interface Hit {
  lexemeId: string;
  rank: number;
  learned: boolean;
  matched: { field: Field; text: string; formId?: string };
}
export type SearchResult =
  | { kind: 'empty' | 'digits' | 'other-script' | 'mixed' }
  | { kind: 'hits'; hits: Hit[]; otherCount: number };
export interface SearchOptions {
  learnedIds?: ReadonlySet<string>;
  onlyLearned?: boolean;
}
const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const length = (s: string) => [...s].length;
interface Candidate {
  rank: number;
  field: Field;
  text: string;
  norm: string;
  position: number;
  form: string;
  kind: Kind;
}
const better = (a: Candidate, b: Candidate) =>
  a.rank - b.rank ||
  Number(!!a.form) - Number(!!b.form) ||
  length(a.norm) - length(b.norm) ||
  a.position - b.position ||
  Number(a.kind === 'e') - Number(b.kind === 'e');

export function search(
  index: Index,
  query: string,
  lang: Language,
  options: SearchOptions = {},
): SearchResult {
  const qScript = lang.normalizeTelugu(query);
  const qLatin = latin(query, lang);
  const englishQuery = english(query);
  const words = englishQuery ? englishQuery.split(' ') : [];
  if (!qScript || (!qLatin && words.length === 0)) return { kind: 'empty' };
  if (digits.test(query)) return { kind: 'digits' };
  const letters = [...query].filter((c) => /\p{L}/u.test(c));
  const scriptQuery = letters.some((c) => lang.hasNativeScript(c));
  const hasLatin = letters.some((c) => /\p{Script=Latin}/u.test(c));
  if (letters.some((c) => !lang.hasNativeScript(c) && !/\p{Script=Latin}/u.test(c)))
    return { kind: 'other-script' };
  if (scriptQuery && hasLatin) return { kind: 'mixed' };
  // One letter is enough. Punctuation or a vowel sign alone is not a letter.
  if (!letters.length) return { kind: 'empty' };
  const key = lang.searchKey(qLatin);
  const found: { entry: Entry; match: Candidate; learned: boolean }[] = [];
  const [pool, entries] = index;
  const str = (value: Atom): string =>
    typeof value === 'number' ? (pool[value - 1] ?? '') : value;
  let otherCount = 0;
  for (const entry of entries) {
    const entryId = str(entry[0]);
    const forms = entry[3] ?? [];
    const learned = options.learnedIds
      ? options.learnedIds.has(entryId) || forms.some(([id]) => options.learnedIds!.has(str(id)))
      : false;
    let best: Candidate | undefined;
    for (let holder = -1; holder < forms.length; holder++) {
      const form = holder < 0 ? '' : str(forms[holder]![0]);
      const groups = holder < 0 ? entry[2] : forms[holder]![1];
      groups.forEach((values, group) => {
        if (scriptQuery ? group !== 0 : group === 0) return;
        for (let i = 0; i < values.length; i += 2) {
          const code = values[i] as number;
          const value = values[i + 1] as Value;
          const text = str(Array.isArray(value) ? value[0] : value);
          const norm = Array.isArray(value) && value[1] !== 0 ? str(value[1]) : text;
          const kind: Kind = group === 0 ? 's' : group === 1 ? 'l' : 'e';
          const field = code % 3;
          const position = Math.floor(code / 3);
          let rank = 0;
          if (scriptQuery && kind === 's')
            rank = norm === qScript ? 1 : norm.startsWith(qScript) ? 3 : 0;
          if (!scriptQuery && kind === 'l') {
            if (norm === qLatin) rank = 1;
            else if (norm.startsWith(qLatin)) rank = 3;
            else if (key) {
              const mk = Array.isArray(value) && value[2] !== undefined ? str(value[2]) : norm;
              rank = mk === key ? 4 : mk.startsWith(key) ? 5 : 0;
            }
          }
          if (!scriptQuery && kind === 'e' && words.length) {
            if (norm === englishQuery) rank = 1;
            else {
              const stored = norm.split(' ');
              if (words.every((w) => stored.includes(w))) rank = 2;
              else if (words.every((w) => stored.some((s) => s.startsWith(w)))) rank = 3;
            }
          }
          if (!rank) continue;
          const candidate = {
            rank,
            field: fieldNames[group]![field]!,
            text,
            norm,
            position,
            form,
            kind,
          };
          if (!best || better(candidate, best) < 0) best = candidate;
        }
      });
    }
    if (best) {
      if (options.onlyLearned && !learned) otherCount++;
      else found.push({ entry, match: best, learned });
    }
  }
  const display = (e: Entry) => {
    const group = e[2][1] ?? [];
    for (let i = 0; i < group.length; i += 2) {
      if ((group[i] as number) === 0) {
        const v = group[i + 1] as Value;
        return Array.isArray(v) && v[1] !== 0 ? str(v[1]) : str(Array.isArray(v) ? v[0] : v);
      }
    }
    return '';
  };
  found.sort(
    (a, b) =>
      a.match.rank - b.match.rank ||
      Number(!!a.match.form) - Number(!!b.match.form) ||
      length(a.match.norm) - length(b.match.norm) ||
      a.match.position - b.match.position ||
      cmp(display(a.entry), display(b.entry)) ||
      cmp(str(a.entry[0]), str(b.entry[0])),
  );
  return {
    kind: 'hits',
    otherCount,
    hits: found.map(({ entry, match, learned }) => ({
      lexemeId: str(entry[0]),
      rank: match.rank,
      learned,
      matched: {
        field: match.field,
        text: match.text,
        ...(match.form ? { formId: match.form } : {}),
      },
    })),
  };
}
