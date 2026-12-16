import type { Corpus } from '../records.ts';

/** The text group of a script: equal after the removal of ZWNJ and ZWJ (ADR-0009 section 4, rule 1). */
export const textGroup = (text: string): string => text.replace(/[\u200C\u200D]/g, '');

/** An audio holder: a lexeme, an item in `forms[]`, or an example (ADR-0009 section 4, rule 1). */
export interface Holder {
  file: string;
  /** The ID of the lexeme, form or example. */
  id: string;
  /** The field of the key, for example `audio[0]` or `forms[1].audio[0]`. */
  field: string;
  language: string;
  script: string;
  ttsText: string | null;
  /** The register. A form with no register of its own has the one of its lexeme. */
  register: string;
  audio: string[];
  /**
   * The holder, or the record that owns it, has `superseded_by`. ADR-0008 freezes such a record,
   * `audio` too, so the rules that need a change in it do not apply.
   */
  retired: boolean;
}

export function holdersOf(corpus: Pick<Corpus, 'lexemes' | 'examples' | 'lexemeById'>): Holder[] {
  const out: Holder[] = [];
  for (const { file, rec } of [...corpus.lexemes, ...corpus.examples]) {
    const retired = rec.superseded_by !== undefined;
    const base = { file, language: rec.language };
    out.push({
      ...base,
      id: rec.id,
      field: 'audio[0]',
      script: rec.script,
      ttsText: rec.tts_text ?? null,
      register: rec.register,
      audio: rec.audio ?? [],
      retired,
    });
    if (rec.type !== 'lexeme') continue;
    (corpus.lexemeById.get(rec.id)?.rec.forms ?? []).forEach((form, i) =>
      out.push({
        ...base,
        id: form.id,
        field: `forms[${i}].audio[0]`,
        script: form.script,
        ttsText: form.tts_text ?? null,
        register: form.register ?? rec.register,
        audio: form.audio ?? [],
        retired: retired || form.superseded_by !== undefined,
      }),
    );
  }
  return out;
}

/** The group key of a holder or an entry: language, then text without joiners. */
export const groupKey = (language: string, text: string): string =>
  `${language}\u0000${textGroup(text)}`;
