import {
  describeChar,
  disallowedScriptChars,
  findForbidden,
  hasBadSpacing,
  hasJoiner,
  hasTelugu,
  isCasualRomanization,
  isNfc,
  normalizeLatin,
  teluguLetters,
} from './lang-te-text-stub.ts';
import type { ScriptKind } from './lang-te-text-stub.ts';
import type { Corpus } from './records.ts';
import type { Report } from './report.ts';

interface Holder {
  /** Where the holder is in the file: `` for the record, `forms[0].` for a form. */
  path: string;
  script: string;
  kind: ScriptKind;
  iso: string;
  casual: string[];
  search: string[];
  accepted: string[];
  tts: string | null;
  lexemeId: string;
  owner: string;
}

/** Check 5: Telugu and romanization text rules (ADR-0008 section 12) and the tts_text letter rule (section 6). */
export function checkText(corpus: Corpus, r: Report): void {
  const spellings = new Map<string, { holder: Holder; file: string }[]>();

  const checkTelugu = (
    file: string,
    id: string,
    field: string,
    s: string,
    kind: ScriptKind,
  ): void => {
    if (!isNfc(s))
      r.error(file, id, field, 'Telugu text must be NFC (Unicode normalization form C)');
    for (const name of findForbidden(s)) {
      r.error(file, id, field, `contains ${name}; remove it`);
    }
    if (hasJoiner(s)) {
      r.warn(file, id, field, 'contains U+200C (ZWNJ) or U+200D (ZWJ); check that it is meant');
    }
    if (hasBadSpacing(s)) {
      r.error(file, id, field, 'has a space at the start or end, or two or more spaces in a row');
    }
    const bad = disallowedScriptChars(s, kind);
    if (bad.length > 0) {
      r.error(
        file,
        id,
        field,
        `has characters that this field does not allow: ${bad.map(describeChar).join(', ')}`,
      );
    }
  };

  const checkRoman = (
    file: string,
    id: string,
    field: string,
    s: string,
    casual: boolean,
  ): void => {
    if (!isNfc(s)) r.error(file, id, field, 'romanization must be NFC');
    if (casual && !isCasualRomanization(s)) {
      r.error(
        file,
        id,
        field,
        'a casual spelling uses lower-case ASCII letters, space, hyphen and apostrophe only',
      );
    }
  };

  const checkHolder = (file: string, h: Holder): void => {
    const id = h.owner;
    const at = (name: string) => `${h.path}${name}`;
    checkTelugu(file, id, at('script'), h.script, h.kind);
    checkRoman(file, id, at('romanization_iso15919'), h.iso, false);
    h.casual.forEach((c, i) => checkRoman(file, id, at(`romanization_casual[${i}]`), c, true));
    h.accepted.forEach((a, i) => checkTelugu(file, id, at(`accepted_spellings[${i}]`), a, 'word'));
    h.search.forEach((s, i) => {
      if (hasTelugu(s)) checkTelugu(file, id, at(`search_spellings[${i}]`), s, 'word');
      else checkRoman(file, id, at(`search_spellings[${i}]`), s, true);
    });
    if (h.tts !== null) {
      checkTelugu(file, id, at('tts_text'), h.tts, 'tts');
      if (teluguLetters(h.tts) !== teluguLetters(h.script)) {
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
      const n = normalizeLatin(c);
      const prior = seen.get(n);
      if (prior !== undefined) {
        r.error(
          file,
          id,
          at(`romanization_casual[${i}]`),
          `equals "${prior}" after normalizeLatin`,
        );
      } else seen.set(n, c);
    });
    for (const n of seen.keys()) {
      const list = spellings.get(n) ?? [];
      list.push({ holder: h, file });
      spellings.set(n, list);
    }
  };

  for (const { file, rec } of corpus.lexemes) {
    const kind: ScriptKind = rec.part_of_speech === 'phrase' ? 'sentence' : 'word';
    const base = {
      lexemeId: rec.id,
      owner: rec.id,
      kind,
    };
    checkHolder(file, {
      ...base,
      path: '',
      script: rec.script,
      iso: rec.romanization_iso15919,
      casual: rec.romanization_casual,
      search: rec.search_spellings ?? [],
      accepted: rec.accepted_spellings ?? [],
      tts: rec.tts_text ?? null,
    });
    rec.forms?.forEach((f, i) =>
      checkHolder(file, {
        ...base,
        path: `forms[${i}].`,
        script: f.script,
        iso: f.romanization_iso15919,
        casual: f.romanization_casual,
        search: f.search_spellings ?? [],
        accepted: f.accepted_spellings ?? [],
        tts: f.tts_text ?? null,
      }),
    );
  }
  for (const { file, rec } of corpus.examples) {
    checkHolder(file, {
      lexemeId: rec.id,
      owner: rec.id,
      kind: 'sentence',
      path: '',
      script: rec.script,
      iso: rec.romanization_iso15919,
      casual: rec.romanization_casual,
      search: rec.search_spellings ?? [],
      accepted: rec.accepted_spellings ?? [],
      tts: rec.tts_text ?? null,
    });
  }

  // Rule 7: the same casual spelling in two lexemes or forms is a warning. A lexeme and its own
  // form, or two forms of one lexeme, are exempt when their script is the same.
  const lexemeAndForms = (list: { holder: Holder; file: string }[]) =>
    list.filter((x) => corpus.byId.get(x.holder.lexemeId)?.rec.type === 'lexeme');
  for (const [spelling, list] of spellings) {
    const items = lexemeAndForms(list);
    for (let a = 0; a < items.length; a++) {
      for (let b = a + 1; b < items.length; b++) {
        const x = items[a]!.holder;
        const y = items[b]!.holder;
        if (x.lexemeId === y.lexemeId && x.script === y.script) continue;
        const later = items[b]!;
        r.warn(
          later.file,
          y.owner,
          `${y.path}romanization_casual`,
          `spelling "${spelling}" (after normalizeLatin) is also used by ${x.owner}${x.path === '' ? '' : ` (${x.path.replace(/\.$/, '')})`} with a different word; a quiz must handle both`,
        );
      }
    }
  }
}
