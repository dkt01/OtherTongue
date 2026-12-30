import type { Corpus, Loaded, Lexeme } from './records.ts';
import type { Report } from './report.ts';

/** Prefix after the language code for each record type (ADR-0008 section 2, item ID rule 4). */
const TYPE_PREFIX: Record<string, string> = {
  'kin-rule': 'kin-',
  example: 'ex-',
  source: 'src-',
  track: 'track-',
  unit: 'unit-',
  lesson: 'lesson-',
  note: 'note-',
  festival: 'fest-',
};
const ID_PATTERN = /^[a-z0-9-]{1,64}$/;

/** Check 3: ID pattern, language prefix, type prefix, form ID prefix, uniqueness (also for forms). */
export function checkIds(corpus: Corpus, r: Report): void {
  const owner = new Map<string, string>();
  const claim = (id: string, file: string, field: string): void => {
    const prior = owner.get(id);
    if (prior !== undefined) {
      r.error(file, id, field, `ID is not unique: ${prior} also uses it`);
    } else owner.set(id, `${file}${field === 'id' ? '' : ` (${field})`}`);
  };

  const all: Loaded[] = [
    ...corpus.lexemes,
    ...corpus.examples,
    ...corpus.kinRules,
    ...corpus.sources,
    ...corpus.tracks,
    ...corpus.units,
    ...corpus.lessons,
    ...corpus.notes,
    ...corpus.festivals,
  ];
  for (const { file, rec } of all) {
    claim(rec.id, file, 'id');
    if (!ID_PATTERN.test(rec.id)) {
      r.error(file, rec.id, 'id', 'ID must match ^[a-z0-9-]{1,64}$');
    }
    const lang = `${rec.language}-`;
    if (!rec.id.startsWith(lang)) {
      r.error(file, rec.id, 'id', `ID must start with the language code and a hyphen ("${lang}")`);
      continue;
    }
    const rest = rec.id.slice(lang.length);
    const want = TYPE_PREFIX[rec.type];
    if (want !== undefined && !rest.startsWith(want)) {
      r.error(file, rec.id, 'id', `a ${rec.type} ID must start with "${lang}${want}"`);
    }
    if (rec.type === 'lexeme') {
      for (const [type, prefix] of Object.entries(TYPE_PREFIX)) {
        if (rest.startsWith(prefix)) {
          r.error(
            file,
            rec.id,
            'id',
            `a lexeme ID must not start with "${lang}${prefix}" (that is the prefix of a ${type})`,
          );
        }
      }
    }
  }
  for (const { file, rec } of corpus.lexemes) {
    (rec as Lexeme).forms?.forEach((f, i) => {
      const field = `forms[${i}].id`;
      claim(f.id, file, field);
      if (!f.id.startsWith(`${rec.id}-`)) {
        r.error(
          file,
          rec.id,
          field,
          `form ID "${f.id}" must start with the lexeme ID and a hyphen`,
        );
      }
    });
  }
}
