import { aksharaId } from '@othertongue/lang-te/akshara';
import type { Corpus } from './records.ts';
import type { Report } from './report.ts';

const ID_PROBLEMS = {
  shape: 'script does not hold what akshara_kind says (lesson spec, section 3)',
  colon: 'the ISO 15919 form needs a colon; v1 does not teach this unit',
  mark: 'the ISO 15919 form has a mark that an ID cannot hold',
};

/** Checks of the script items (ADR-0010 section 4). */
export function checkAkshara(corpus: Corpus, r: Report): void {
  const computed = new Map<string, string>();
  const syllables = new Map<string, string>();

  for (const { file, rec } of corpus.lexemes) {
    if (rec.part_of_speech !== 'akshara') {
      if (rec.akshara_kind !== undefined) {
        r.error(file, rec.id, 'akshara_kind', 'only a lexeme with part_of_speech "akshara" has it');
      }
      continue;
    }
    // The schema requires the field. Superseded records are frozen.
    const kind = rec.akshara_kind;
    if (kind === undefined || rec.superseded_by !== undefined) continue;
    if (/[‌‍]/u.test(rec.script)) {
      r.error(file, rec.id, 'script', 'a script item must not have U+200C or U+200D');
      continue;
    }
    if (kind === 'syllable') syllables.set(rec.script, rec.id);
    const result = aksharaId(rec.language, rec.script, kind);
    if (!result.ok) {
      r.error(file, rec.id, 'script', ID_PROBLEMS[result.reason]);
      continue;
    }
    if (rec.id !== result.id) {
      r.error(file, rec.id, 'id', `the ID of this script item must be "${result.id}"`);
    }
    const other = computed.get(result.id);
    if (other !== undefined) {
      r.error(file, rec.id, 'script', `"${other}" is the same script item ("${result.id}")`);
    } else computed.set(result.id, rec.id);
  }

  for (const { file, rec } of corpus.lexemes) {
    if (rec.akshara_kind !== 'vowel-sign' || rec.superseded_by !== undefined) continue;
    const syllable = syllables.get(rec.script);
    if (syllable !== undefined) {
      r.error(
        file,
        rec.id,
        'script',
        `the syllable "${syllable}" has the same script; keep only one of the two`,
      );
    }
  }
}
