import { TEXT_MODULES } from './text-module.ts';
import type { ScriptKind, TextModule } from './text-module.ts';
import type { Corpus } from './records.ts';
import type { Report } from './report.ts';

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
  /**
   * What the `tts_text` of a script item must start with: its clip says the unit and then a word
   * (ADR-0010 section 4). Empty for no rule. Absent for other items.
   */
  ttsStart?: string;
}

interface Placed {
  holder: Holder;
  file: string;
}

function checkNative(
  r: Report,
  m: TextModule,
  file: string,
  id: string,
  field: string,
  s: string,
  kind: ScriptKind,
): void {
  if (!m.isNfc(s)) r.error(file, id, field, 'text must be NFC (Unicode normalization form C)');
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

/**
 * True when `tts` is the unit, or the unit and then a space, a comma or a full stop. A bare prefix
 * test is not enough: `కా` starts with `క`, and a word can start with the unit.
 */
function startsWithUnit(tts: string, unit: string): boolean {
  return tts.startsWith(unit) && ['', ' ', ',', '.'].includes(tts.charAt(unit.length));
}

/** Check 5 for one holder. Returns its casual spellings after `normalizeLatin`. */
function checkHolder(r: Report, m: TextModule, file: string, h: Holder): string[] {
  const id = h.recordId;
  const at = (name: string) => `${h.path}${name}`;
  checkNative(r, m, file, id, at('script'), h.script, h.kind);
  checkRoman(r, m, file, id, at('romanization_iso15919'), h.iso, false);
  // The canonical form is made from the script by rule (romanization spec section 2). A difference
  // means a misspelling in one of the two fields, or a missing case in the rule. A digit item has the number word
  // as its form, so this check does not apply to it.
  const expected = m.toCanonical(h.script);
  if (!m.isDigits(h.script) && h.iso.normalize('NFC') !== expected) {
    r.error(
      file,
      id,
      at('romanization_iso15919'),
      `must be "${expected}", the ISO 15919 form of script "${h.script}"; it is "${h.iso}"`,
    );
  }
  h.casual.forEach((c, i) => checkRoman(r, m, file, id, at(`romanization_casual[${i}]`), c, true));
  // The spelling lists follow the kind of the holder: a phrase or an example can have punctuation.
  h.accepted.forEach((a, i) =>
    checkNative(r, m, file, id, at(`accepted_spellings[${i}]`), a, h.kind),
  );
  h.search.forEach((s, i) => {
    const field = at(`search_spellings[${i}]`);
    if (m.hasNativeScript(s)) checkNative(r, m, file, id, field, s, h.kind);
    else {
      checkRoman(r, m, file, id, field, s, true);
      if (m.normalizeLatin(s) === '') r.error(file, id, field, 'is empty after normalizeLatin');
    }
  });
  if (h.tts !== null) {
    checkNative(r, m, file, id, at('tts_text'), h.tts, 'tts');
    if (h.ttsStart !== undefined) {
      if (h.ttsStart !== '' && !startsWithUnit(h.tts, h.ttsStart)) {
        r.error(
          file,
          id,
          at('tts_text'),
          `must be "${h.ttsStart}", or "${h.ttsStart}" and then a space, a comma or a full stop`,
        );
      }
    } else if (m.scriptLetters(h.tts) !== m.scriptLetters(h.script)) {
      r.error(
        file,
        id,
        at('tts_text'),
        'must have the same letters as script, in the same order; only spaces and allowed punctuation can differ',
      );
    }
  }
  // Two casual spellings of one item must not be equal after normalizeLatin (section 12, rule 6).
  const seen = new Map<string, string>();
  h.casual.forEach((c, i) => {
    const n = m.normalizeLatin(c);
    const prior = seen.get(n);
    if (n === '') {
      r.error(file, id, at(`romanization_casual[${i}]`), 'is empty after normalizeLatin');
    } else if (prior !== undefined) {
      r.error(file, id, at(`romanization_casual[${i}]`), `equals "${prior}" after normalizeLatin`);
    } else seen.set(n, c);
  });
  return [...seen.keys()];
}

/** Rule 7: the same casual spelling in two lexemes or forms is a warning. */
function warnSharedCasual(r: Report, spellings: Map<string, Placed[]>): void {
  for (const [key, list] of spellings) {
    const spelling = key.slice(key.indexOf('|') + 1);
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

/** The text fields that lexemes, forms and examples share. */
interface TextFields {
  script: string;
  romanization_iso15919: string;
  romanization_casual: string[];
  search_spellings?: string[];
  accepted_spellings?: string[];
  tts_text?: string | null;
}

function toHolder(
  recordId: string,
  language: string,
  kind: ScriptKind,
  path: string,
  x: TextFields,
): Holder {
  return {
    path,
    recordId,
    language,
    kind,
    script: x.script,
    iso: x.romanization_iso15919,
    casual: x.romanization_casual,
    search: x.search_spellings ?? [],
    accepted: x.accepted_spellings ?? [],
    tts: x.tts_text ?? null,
  };
}

/**
 * A virama clip is the word only. A doubled or conjunct unit has అ before it. v1 script items are
 * Telugu only.
 */
function clipStart(script: string, kind: string | undefined): string {
  if (kind === 'virama') return '';
  return kind === 'doubled' || kind === 'conjunct' ? `అ${script}` : script;
}

/** Check 5: text and romanization rules (ADR-0008 section 12) and the tts_text letter rule (section 6). */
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
      if (!shared || n === '') continue;
      const key = `${h.language}|${n}`;
      spellings.set(key, [...(spellings.get(key) ?? []), { holder: h, file }]);
    }
  };

  for (const { file, rec } of corpus.lexemes) {
    const kind: ScriptKind = rec.part_of_speech === 'phrase' ? 'sentence' : 'word';
    // Romanized recall never asks for a script item, so it can share a spelling (ADR-0010
    // section 4, rule 12).
    const akshara = rec.part_of_speech === 'akshara';
    const holder = toHolder(rec.id, rec.language, kind, '', rec);
    if (akshara) holder.ttsStart = clipStart(rec.script, rec.akshara_kind);
    run(file, holder, !akshara);
    rec.forms?.forEach((f, i) =>
      run(file, toHolder(rec.id, rec.language, kind, `forms[${i}].`, f), !akshara),
    );
  }
  for (const { file, rec } of corpus.examples) {
    run(file, toHolder(rec.id, rec.language, 'sentence', '', rec), false);
  }
  warnSharedCasual(r, spellings);
}
