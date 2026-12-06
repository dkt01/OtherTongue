import * as te from '@othertongue/lang-te/text';
import type { ScriptKind } from '@othertongue/lang-te/text';
import type { Corpus } from './records.ts';
import type { Report } from './report.ts';

/** The text rules of one language. Each language has one module, like `@othertongue/lang-te/text`. */
export interface TextModule {
  isNfc(s: string): boolean;
  findForbidden(s: string): string[];
  hasJoiner(s: string): boolean;
  hasBadSpacing(s: string): boolean;
  hasNativeScript(s: string): boolean;
  disallowedScriptChars(s: string, kind: ScriptKind): string[];
  scriptLetters(s: string): string;
  describeChar(ch: string): string;
  isCasualRomanization(s: string): boolean;
  normalizeLatin(s: string): string;
}

/** Text modules by language code. A language with no module is an error (ADR-0008 section 12). */
export const TEXT_MODULES: Record<string, TextModule> = {
  te: {
    isNfc: te.isNfc,
    findForbidden: te.findForbidden,
    hasJoiner: te.hasJoiner,
    hasBadSpacing: te.hasBadSpacing,
    hasNativeScript: te.hasTelugu,
    disallowedScriptChars: te.disallowedScriptChars,
    scriptLetters: te.teluguLetters,
    describeChar: te.describeChar,
    isCasualRomanization: te.isCasualRomanization,
    normalizeLatin: te.normalizeLatin,
  },
};

/** One text-carrying object: a lexeme, a form or an example. */
interface Holder {
  /** Where the object is in the file: `` for the record, `forms[0].` for a form. */
  path: string;
  /** The ID of the record that owns the object (a form belongs to its lexeme). */
  recordId: string;
  language: string;
  script: string;
  kind: ScriptKind;
  iso: string;
  casual: string[];
  search: string[];
  accepted: string[];
  tts: string | null;
}

interface Placed {
  holder: Holder;
  file: string;
}

function checkTelugu(
  r: Report,
  m: TextModule,
  file: string,
  id: string,
  field: string,
  s: string,
  kind: ScriptKind,
): void {
  if (!m.isNfc(s))
    r.error(file, id, field, 'Telugu text must be NFC (Unicode normalization form C)');
  for (const name of m.findForbidden(s)) {
    r.error(file, id, field, `contains ${name}; remove it`);
  }
  if (m.hasJoiner(s)) {
    r.warn(file, id, field, 'contains U+200C (ZWNJ) or U+200D (ZWJ); check that it is meant');
  }
  if (m.hasBadSpacing(s)) {
    r.error(file, id, field, 'has a space at the start or end, or two or more spaces in a row');
  }
  const bad = m.disallowedScriptChars(s, kind);
  if (bad.length > 0) {
    r.error(
      file,
      id,
      field,
      `has characters that this field does not allow: ${bad.map(m.describeChar).join(', ')}`,
    );
  }
}

function checkRoman(
  r: Report,
  m: TextModule,
  file: string,
  id: string,
  field: string,
  s: string,
  casual: boolean,
): void {
  if (!m.isNfc(s)) r.error(file, id, field, 'romanization must be NFC');
  if (casual && !m.isCasualRomanization(s)) {
    r.error(
      file,
      id,
      field,
      'a casual spelling uses lower-case ASCII letters, space, hyphen and apostrophe only',
    );
  }
}

/** Check 5 for one holder. Returns its casual spellings after `normalizeLatin`. */
function checkHolder(r: Report, m: TextModule, file: string, h: Holder): string[] {
  const id = h.recordId;
  const at = (name: string) => `${h.path}${name}`;
  checkTelugu(r, m, file, id, at('script'), h.script, h.kind);
  checkRoman(r, m, file, id, at('romanization_iso15919'), h.iso, false);
  h.casual.forEach((c, i) => checkRoman(r, m, file, id, at(`romanization_casual[${i}]`), c, true));
  // The spelling lists follow the kind of the holder: a phrase or an example can have punctuation.
  h.accepted.forEach((a, i) =>
    checkTelugu(r, m, file, id, at(`accepted_spellings[${i}]`), a, h.kind),
  );
  h.search.forEach((s, i) => {
    const field = at(`search_spellings[${i}]`);
    if (m.hasNativeScript(s)) checkTelugu(r, m, file, id, field, s, h.kind);
    else checkRoman(r, m, file, id, field, s, true);
  });
  if (h.tts !== null) {
    checkTelugu(r, m, file, id, at('tts_text'), h.tts, 'tts');
    if (m.scriptLetters(h.tts) !== m.scriptLetters(h.script)) {
      r.error(
        file,
        id,
        at('tts_text'),
        'must have the same Telugu letters as script, in the same order; only spaces and allowed punctuation can differ',
      );
    }
  }
  // Two casual spellings of one item must not be equal after normalizeLatin (section 12, rule 6).
  const seen = new Map<string, string>();
  h.casual.forEach((c, i) => {
    const n = m.normalizeLatin(c);
    const prior = seen.get(n);
    if (prior !== undefined) {
      r.error(file, id, at(`romanization_casual[${i}]`), `equals "${prior}" after normalizeLatin`);
    } else seen.set(n, c);
  });
  return [...seen.keys()];
}

/** Rule 7: the same casual spelling in two lexemes or forms is a warning. */
function warnSharedCasual(r: Report, spellings: Map<string, Placed[]>): void {
  for (const [key, list] of spellings) {
    const spelling = key.slice(key.indexOf('\u0000') + 1);
    for (let a = 0; a < list.length; a++) {
      for (let b = a + 1; b < list.length; b++) {
        const x = (list[a] as Placed).holder;
        const later = list[b] as Placed;
        const y = later.holder;
        // A lexeme and its own form, or two forms of one lexeme, with the same script are exempt.
        if (x.recordId === y.recordId && x.script === y.script) continue;
        const where = x.path === '' ? '' : ` (${x.path.replace(/\.$/, '')})`;
        r.warn(
          later.file,
          y.recordId,
          `${y.path}romanization_casual`,
          `spelling "${spelling}" (after normalizeLatin) is also used by ${x.recordId}${where} with a different word; a quiz must handle both`,
        );
      }
    }
  }
}

/** Check 5: Telugu and romanization text rules (ADR-0008 section 12) and the tts_text letter rule (section 6). */
export function checkText(corpus: Corpus, r: Report): void {
  const spellings = new Map<string, Placed[]>();
  const noModule = new Set<string>();

  const run = (file: string, h: Holder, shared: boolean): void => {
    const m = TEXT_MODULES[h.language];
    if (m === undefined) {
      if (!noModule.has(h.language)) {
        noModule.add(h.language);
        r.error(
          file,
          h.recordId,
          'language',
          `no text rules for language "${h.language}": add a text module for it before adding content`,
        );
      }
      return;
    }
    for (const n of checkHolder(r, m, file, h)) {
      if (!shared) continue;
      const key = `${h.language}\u0000${n}`;
      spellings.set(key, [...(spellings.get(key) ?? []), { holder: h, file }]);
    }
  };

  for (const { file, rec } of corpus.lexemes) {
    const base = {
      recordId: rec.id,
      language: rec.language,
      kind: (rec.part_of_speech === 'phrase' ? 'sentence' : 'word') as ScriptKind,
    };
    run(
      file,
      {
        ...base,
        path: '',
        script: rec.script,
        iso: rec.romanization_iso15919,
        casual: rec.romanization_casual,
        search: rec.search_spellings ?? [],
        accepted: rec.accepted_spellings ?? [],
        tts: rec.tts_text ?? null,
      },
      true,
    );
    rec.forms?.forEach((f, i) =>
      run(
        file,
        {
          ...base,
          path: `forms[${i}].`,
          script: f.script,
          iso: f.romanization_iso15919,
          casual: f.romanization_casual,
          search: f.search_spellings ?? [],
          accepted: f.accepted_spellings ?? [],
          tts: f.tts_text ?? null,
        },
        true,
      ),
    );
  }
  for (const { file, rec } of corpus.examples) {
    run(
      file,
      {
        recordId: rec.id,
        language: rec.language,
        kind: 'sentence',
        path: '',
        script: rec.script,
        iso: rec.romanization_iso15919,
        casual: rec.romanization_casual,
        search: rec.search_spellings ?? [],
        accepted: rec.accepted_spellings ?? [],
        tts: rec.tts_text ?? null,
      },
      false,
    );
  }
  warnSharedCasual(r, spellings);
}
