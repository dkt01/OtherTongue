/**
 * The kinship resolver against the hand-written fixture (kinship spec section 5), with the kin
 * rules and lexemes from content/. The fixture and the data do not share a source, so a
 * difference is a finding: do not change an assertion to make it pass.
 */

import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parsePath, sexProblems } from '../src/kinpath.ts';
import { pathsFor, termsFor } from '../src/kinship.ts';
import type { KinRule, RelAge, Speaker, TermsResult } from '../src/kinship.ts';

const content = new URL('../../../content/', import.meta.url);
const json = <T>(url: URL): T => JSON.parse(readFileSync(url, 'utf8')) as T;
const folder = <T>(path: string): T[] => {
  const dir = new URL(path, content);
  return readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .map((f) => json<T>(new URL(f, dir)));
};

interface Row {
  id: string;
  paths: string[];
  speaker: Speaker | 'any';
  rel_age_to_speaker: RelAge | 'any';
  terms: string[];
  basis: string;
  candidates?: string[];
}

const fixture = json<{
  terms: { id: string; telugu: string; seed_telugu: string | null; in_seed: boolean }[];
  rows: Row[];
  not_applicable: { term: string; speaker: Speaker }[];
  queries: {
    path: string;
    speaker: Speaker;
    rel_age_to_speaker: RelAge | 'any';
    expect: 'invalid' | { rule_path: string; terms: string[] }[];
  }[];
}>(new URL('fixtures/kinship-terms.json', content));

const rules = folder<KinRule & { candidates?: string[] }>('te/kin/');
const lexemes = folder<{ id: string; script: string; superseded_by?: string }>('te/lexemes/');

/**
 * These lexemes keep the seed spelling until the speaker answers (B2-16a for బావా, and
 * pending-mogudu-spelling). For them only, the join also takes `seed_telugu` (spec section 5).
 */
const SEED_SPELLING_JOIN = new Set(['kin.bava', 'kin.mogudu']);

/** The join of ADR-0008 section 7: fixture `telugu` equals lexeme `script`, among kin lexemes. */
const kinLexemeIds = new Set(
  rules.flatMap((r) => [...r.terms.map((t) => t.id), ...(r.candidates ?? [])]),
);
const lexemeIds = new Map(
  fixture.terms.map((term) => [
    term.id,
    lexemes
      .filter((l) => l.superseded_by === undefined && kinLexemeIds.has(l.id))
      .filter(
        (l) =>
          l.script === term.telugu ||
          (SEED_SPELLING_JOIN.has(term.id) && l.script === term.seed_telugu),
      )
      .map((l) => l.id),
  ]),
);
const lexemeId = (fixtureId: string): string => {
  const [id, ...more] = lexemeIds.get(fixtureId) ?? [];
  if (id === undefined || more.length > 0) throw new Error(`no single lexeme for ${fixtureId}`);
  return id;
};

const SPEAKERS: Speaker[] = ['male', 'female'];
const applies = (row: Row, speaker: Speaker) => row.speaker === 'any' || row.speaker === speaker;
/** A one-step `eB` or `yZ` states the age itself (spec section 3). */
const ageOf = (path: string, row: Row): RelAge | 'any' =>
  /^e[BZ]$/.test(path) ? 'older' : /^y[BZ]$/.test(path) ? 'younger' : row.rel_age_to_speaker;

/** The matches of a lookup that must succeed. A failure shows the error. */
const matchesOf = (result: TermsResult) => {
  if (!result.ok) throw new Error(`${result.error.code}: ${result.error.message}`);
  return result.matches;
};

const rowPaths = [...new Set(fixture.rows.flatMap((r) => r.paths))];

describe('fixture join', () => {
  it('gives each fixture term one kin lexeme', () => {
    for (const term of fixture.terms) expect(lexemeIds.get(term.id), term.telugu).toHaveLength(1);
  });

  it('leaves no kin lexeme outside the fixture', () => {
    expect([...kinLexemeIds].sort()).toEqual(fixture.terms.map((t) => lexemeId(t.id)).sort());
  });
});

describe('path to term: every fixture row path, for both speakers', () => {
  const cases = rowPaths.flatMap((path) =>
    SPEAKERS.flatMap((speaker) => {
      const ages = fixture.rows.filter((r) => r.paths.includes(path)).map((r) => ageOf(path, r));
      return [...new Set([undefined, ...ages.filter((a) => a !== 'any')])].map(
        (relAge) => [path, speaker, relAge] as const,
      );
    }),
  );

  it.each(cases)('%s, %s speaker, age %s', (path, speaker, relAge) => {
    const expected = fixture.rows
      .filter((r) => r.paths.includes(path) && applies(r, speaker))
      .map((r) => ({
        rulePath: path,
        relAge: ageOf(path, r),
        terms: r.terms.map(lexemeId),
        open: r.basis === 'open',
      }))
      .filter((m) => relAge === undefined || m.relAge === 'any' || m.relAge === relAge)
      .sort((a, b) => a.relAge.localeCompare(b.relAge));

    const result = termsFor(rules, path, speaker, relAge);

    if (expected.length === 0) {
      const parsed = parsePath(path);
      const wrongSpeaker = parsed.ok && sexProblems(parsed.steps, speaker).length > 0;
      expect(result).toMatchObject({
        ok: false,
        error: { code: wrongSpeaker ? 'invalid-for-speaker' : 'no-rule' },
      });
      return;
    }
    expect(
      matchesOf(result).map((m) => ({
        rulePath: m.rulePath,
        relAge: m.relAge,
        open: m.basis === 'open',
        terms: m.terms.map((t) => t.id),
      })),
    ).toEqual(expected);
  });

  it('covers both an open row and a filled row', () => {
    expect(fixture.rows.some((r) => r.basis === 'open' && r.paths.length > 0)).toBe(true);
    expect(fixture.rows.some((r) => r.basis !== 'open' && r.terms.length > 0)).toBe(true);
    for (const row of fixture.rows.filter((r) => r.basis === 'open')) expect(row.terms).toEqual([]);
  });
});

describe('fixture queries', () => {
  it.each(fixture.queries)('$path, $speaker speaker, age $rel_age_to_speaker', (query) => {
    const relAge = query.rel_age_to_speaker === 'any' ? undefined : query.rel_age_to_speaker;
    const result = termsFor(rules, query.path, query.speaker, relAge);
    if (query.expect === 'invalid') {
      expect(result).toMatchObject({ ok: false, error: { code: 'invalid-for-speaker' } });
      return;
    }
    expect(
      matchesOf(result).map((m) => ({ rulePath: m.rulePath, terms: m.terms.map((t) => t.id) })),
    ).toEqual(query.expect.map((e) => ({ rulePath: e.rule_path, terms: e.terms.map(lexemeId) })));
  });
});

describe('term to paths', () => {
  const cases = fixture.terms.flatMap((t) => SPEAKERS.map((s) => [t.id, s] as const));
  const pathsOf = (term: string, speaker: Speaker) =>
    pathsFor(rules, lexemeId(term), speaker).map((p) => `${p.rulePath} ${p.relAge}`);

  it.each(cases)('%s, %s speaker: the fixture paths', (term, speaker) => {
    const expected = fixture.rows
      .filter((r) => r.terms.includes(term) && applies(r, speaker))
      .flatMap((r) => r.paths.map((p) => `${p} ${ageOf(p, r)}`));
    expect(pathsOf(term, speaker).sort()).toEqual(expected.sort());
  });

  it('gives every path of mamayya', () => {
    expect(pathsOf('kin.mamayya', 'male')).toEqual(['F.Z.H any', 'M.B any', 'W.F any']);
    expect(pathsOf('kin.mamayya', 'female')).toEqual(['F.Z.H any', 'H.F any', 'M.B any']);
  });

  it('gives an empty list for an unknown term', () => {
    expect(pathsFor(rules, 'te-no-such-term', 'male')).toEqual([]);
  });
});

describe('coverage rule (spec section 5) and not_applicable', () => {
  const seed = fixture.terms.filter((t) => t.in_seed);
  const cases = seed.flatMap((t) => SPEAKERS.map((s) => [t.id, s] as const));

  it.each(cases)('%s, %s speaker', (term, speaker) => {
    const rows = fixture.rows.filter((r) => applies(r, speaker));
    const answered = rows.some((r) => r.terms.includes(term));
    const open = rows.some((r) => r.basis === 'open' && r.candidates?.includes(term));
    const excluded = fixture.not_applicable.some((n) => n.term === term && n.speaker === speaker);
    expect(answered || open || excluded).toBe(true);
    expect(pathsFor(rules, lexemeId(term), speaker).length > 0).toBe(answered);
  });

  it.each(fixture.not_applicable)('$term has no path for a $speaker speaker', (entry) => {
    expect(pathsFor(rules, lexemeId(entry.term), entry.speaker)).toEqual([]);
  });
});

describe('errors and normalization with the content rules', () => {
  const code = (path: string, speaker: Speaker, relAge?: RelAge) => {
    const result = termsFor(rules, path, speaker, relAge);
    return result.ok ? 'ok' : result.error.code;
  };

  it.each(['', 'm', 'X', 'B.', '.M', 'M..B', 'M B', 'eS', 'yD', 'eM', 'eeB', 'amma'])(
    'malformed: "%s"',
    (path) => {
      for (const speaker of SPEAKERS) expect(code(path, speaker)).toBe('malformed-path');
    },
  );

  it.each([
    ['W', 'female'],
    ['H', 'male'],
    ['M.W', 'male'],
    ['F.H', 'female'],
    ['M.S', 'male'],
    ['F.D', 'female'],
    ['M.B.F.D', 'male'],
    ['F.W.S', 'male'],
    ['M.H.D', 'female'],
  ] as const)('not valid: %s, %s speaker', (path, speaker) => {
    expect(code(path, speaker)).toBe('invalid-for-speaker');
  });

  it('contradicting age on a one-step path', () => {
    expect(code('eB', 'male', 'younger')).toBe('contradicting-rel-age');
    expect(code('yZ', 'female', 'older')).toBe('contradicting-rel-age');
    expect(code('W.H.eB', 'male', 'younger')).toBe('contradicting-rel-age');
  });

  it('an unknown valid path has no terms, only a message with the path', () => {
    const result = termsFor(rules, 'S.S.S', 'male');
    expect(result).toEqual({
      ok: false,
      error: { code: 'no-rule', message: '"S.S.S": no kin rule has this path' },
    });
  });

  it.each([
    ['W.H', 'male'],
    ['H.W', 'female'],
  ] as const)('%s reduces to the ego, which has no term', (path, speaker) => {
    expect(termsFor(rules, path, speaker)).toEqual({
      ok: false,
      error: {
        code: 'no-rule',
        message: `"${path}": this path is the ego, and the ego has no kin term`,
      },
    });
  });

  it('normalizes before the lookup', () => {
    const terms = (path: string) => matchesOf(termsFor(rules, path, 'male')).map((m) => m.rulePath);
    expect(terms('M.H')).toEqual(['F']);
    expect(terms('F.W.H')).toEqual(['F']);
    expect(terms('W.H.M')).toEqual(['M']);
  });
});

describe('rule precedence (synthetic rules)', () => {
  const rule = (id: string, path: string, extra: Partial<KinRule> = {}): KinRule => ({
    id,
    paths: [path],
    speaker: 'any',
    rel_age_to_speaker: 'any',
    terms: [{ id: `term-${id}`, use: 'both' }],
    basis: 'seed',
    ...extra,
  });
  const ids = (set: KinRule[], path: string, relAge?: RelAge) => {
    const result = termsFor(set, path, 'male', relAge);
    return result.ok ? result.matches.map((m) => m.ruleId).sort() : result.error.code;
  };
  const plain = rule('plain', 'M.B.D');
  const elder = rule('elder', 'M.eB.D');

  it('the prefixed rule wins when the query has the prefix', () => {
    expect(ids([plain, elder], 'M.eB.D')).toEqual(['elder']);
    expect(ids([plain, elder], 'M.yB.D')).toEqual(['plain']);
  });

  it('gives all matches when the query has no prefix', () => {
    expect(ids([plain, elder], 'M.B.D')).toEqual(['elder', 'plain']);
  });

  it('keeps an age condition that the winner does not cover', () => {
    const olderOnly = rule('older-only', 'M.eB.D', { rel_age_to_speaker: 'older' });
    expect(ids([plain, olderOnly], 'M.eB.D')).toEqual(['older-only', 'plain']);
    expect(ids([plain, olderOnly], 'M.eB.D', 'older')).toEqual(['older-only']);
    expect(ids([plain, olderOnly], 'M.eB.D', 'younger')).toEqual(['plain']);
    const older = rule('older', 'M.B.D', { rel_age_to_speaker: 'older' });
    expect(ids([older, elder], 'M.eB.D')).toEqual(['elder']);
  });

  it('counts the prefixed steps', () => {
    const one = rule('one', 'M.eB.Z');
    const two = rule('two', 'M.eB.yZ');
    expect(ids([one, two], 'M.eB.yZ')).toEqual(['two']);
    expect(ids([one, rule('other', 'M.B.yZ')], 'M.eB.yZ')).toEqual(['one', 'other']);
  });

  it('compares only the prefixes that the query has', () => {
    const set = [rule('left', 'eB.Z'), rule('right', 'B.eZ')];
    // `right` covers every case of the query, so it wins. With both prefixes, neither does.
    expect(ids(set, 'B.eZ')).toEqual(['right']);
    expect(ids(set, 'eB.eZ')).toEqual(['left', 'right']);
    expect(ids(set, 'B.Z')).toEqual(['left', 'right']);
  });

  it('keeps a rule that has a case the winner does not have', () => {
    // `narrow` is only for an older brother; the query `B.eZ` also means a younger one.
    expect(ids([rule('wide', 'B.Z'), rule('narrow', 'eB.eZ')], 'B.eZ')).toEqual(['narrow', 'wide']);
  });

  it('reads a one-step rule prefix as the age condition', () => {
    // Invalid content on purpose (ADR-0008 section 7 rule 8): `B` any age overlaps `eB`.
    const set = [rule('any-age', 'B'), rule('elder', 'eB')];
    expect(ids(set, 'eB')).toEqual(['any-age', 'elder']);
    const olderOnly = rule('b-older', 'B', { rel_age_to_speaker: 'older' });
    expect(ids([olderOnly], 'yB')).toBe('no-rule');
    expect(ids([olderOnly], 'eB')).toEqual(['b-older']);
  });

  it('ignores a superseded rule', () => {
    const old = rule('old', 'M', { superseded_by: 'new' });
    expect(ids([old], 'M')).toBe('no-rule');
    expect(pathsFor([old], 'term-old', 'male')).toEqual([]);
  });

  it('gives no term and no candidate for an open rule', () => {
    const open = {
      ...rule('open', 'M', { basis: 'open' }),
      candidates: ['term-open', 'term-other'],
    };
    const result = termsFor([open], 'M', 'male');
    expect(matchesOf(result).map((m) => m.terms)).toEqual([[]]);
    expect(pathsFor([open], 'term-open', 'male')).toEqual([]);
  });

  it('uses only the rules of the speaker', () => {
    expect(ids([rule('female', 'M', { speaker: 'female' })], 'M')).toBe('no-rule');
  });

  it('throws on a rule path that is not in the grammar', () => {
    expect(() => termsFor([rule('bad', 'M.X')], 'M', 'male')).toThrow(/bad/);
  });

  it('throws on a rule age that contradicts its prefix', () => {
    const set = [rule('bad', 'eB', { rel_age_to_speaker: 'younger' })];
    expect(() => termsFor(set, 'M', 'male')).toThrow(/bad.*contradicts/);
    expect(() => pathsFor(set, 'term-bad', 'male')).toThrow(/bad.*contradicts/);
  });
});
