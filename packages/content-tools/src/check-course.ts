/** Track, unit and note records (ADR-0010 sections 1, 2 and 4). */
import { hasTelugu } from '@othertongue/lang-te/text';
import { resolveItem } from './lesson-model.ts';
import type { Base, Corpus, Loaded } from './records.ts';
import type { Report } from './report.ts';

/**
 * Report a ref that does not name a live lexeme, form or example of the language. Returns true
 * when the ref is good.
 */
export function checkItemRef(
  corpus: Corpus,
  r: Report,
  at: { file: string; id: string; field: string; language: string },
  ref: string,
): boolean {
  const item = resolveItem(corpus, ref);
  const fail = (problem: string): false => {
    r.error(at.file, at.id, at.field, problem);
    return false;
  };
  if (!item) {
    const other = corpus.byId.get(ref);
    if (other) {
      return fail(`"${ref}" is a ${other.rec.type}; a ref names a lexeme, a form or an example`);
    }
    // A record that failed its own checks, or a form of one, is reported there.
    const skipped = [...corpus.skippedIds].some((s) => ref === s || ref.startsWith(`${s}-`));
    return skipped ? false : fail(`"${ref}" does not exist`);
  }
  if (item.language !== at.language) {
    return fail(`"${ref}" is a ${item.language} item; it must be ${at.language}`);
  }
  if (item.superseded) return fail(`"${ref}" is superseded; refer to the new item`);
  return true;
}

/** One parent list (`track.units`, `unit.lessons`) against the child records. */
function checkMembership(
  r: Report,
  corpus: Corpus,
  parents: { file: string; rec: Base; field: string; children: string[] }[],
  children: Loaded[],
  childType: 'unit' | 'lesson',
): void {
  const byId = new Map(children.map((c) => [c.rec.id, c]));
  const listedBy = new Map<string, string>();
  for (const parent of parents) {
    parent.children.forEach((id, i) => {
      const field = `${parent.field}[${i}]`;
      const child = byId.get(id);
      if (!child) {
        const other = corpus.byId.get(id);
        if (other) {
          r.error(parent.file, parent.rec.id, field, `"${id}" is not a ${childType}`);
        } else if (!corpus.skippedIds.has(id)) {
          r.error(parent.file, parent.rec.id, field, `"${id}" does not exist`);
        }
        return;
      }
      if (child.rec.language !== parent.rec.language) {
        r.error(parent.file, parent.rec.id, field, `"${id}" is a ${child.rec.language} record`);
      }
      const first = listedBy.get(id);
      if (first !== undefined) {
        r.error(parent.file, parent.rec.id, field, `"${id}" is listed twice; ${first} has it too`);
      } else listedBy.set(id, parent.rec.id);
    });
  }
  const parentType = childType === 'unit' ? 'track' : 'unit';
  for (const { file, rec } of children) {
    if (listedBy.has(rec.id)) continue;
    // A retired lesson shipped once and is listed in no unit.
    if (childType === 'lesson' && corpus.shippedIds.has(rec.id)) continue;
    const retired = childType === 'lesson' ? ', and it is not retired (shipped-ids.json)' : '';
    r.error(file, rec.id, 'id', `no ${parentType} lists this ${childType}${retired}`);
  }
}

/** Words of `s` for the note check. */
function wordsOf(s: string): string[] {
  return s.match(/\p{L}[\p{L}\p{M}]*/gu) ?? [];
}

/** A word without its marks and in lower case, for the compares of the note check. */
const plainWord = (s: string): string => s.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();
/** Marks of ISO 15919. English words in a note have none. */
const ISO_MARK = /[\u0303\u0304\u0307\u0323\u0325]/u;
/** Short words match English too often. */
const MIN_WORD = 3;

/** One-word spellings of the words in `content/`. */
export function knownWords(corpus: Corpus): Set<string> {
  const known = new Set<string>();
  for (const { rec } of corpus.lexemes) {
    if (rec.part_of_speech === 'akshara') continue;
    for (const part of [rec, ...(rec.forms ?? [])]) {
      for (const s of [...part.romanization_casual, part.romanization_iso15919]) {
        if (!s.includes(' ')) known.add(plainWord(s));
      }
    }
  }
  return known;
}

/** The words of each spelling of the items `refs`: the linked words of a text (`teluguWords`). */
export function linkedWords(corpus: Corpus, refs: readonly string[]): Set<string> {
  const linked = new Set<string>();
  for (const ref of refs) {
    for (const s of resolveItem(corpus, ref)?.spellings ?? []) {
      for (const w of wordsOf(s)) linked.add(plainWord(w));
    }
  }
  return linked;
}

/** The words of `text` that look Telugu and are not in `linked`. */
export function teluguWords(
  text: string,
  known: Set<string>,
  linked = new Set<string>(),
): string[] {
  return [...new Set(wordsOf(text))].filter((w) => {
    const key = plainWord(w);
    if (linked.has(key)) return false;
    return ISO_MARK.test(w.normalize('NFD')) || (key.length >= MIN_WORD && known.has(key));
  });
}

function checkNotes(corpus: Corpus, r: Report, known: Set<string>): void {
  for (const { file, rec } of corpus.notes) {
    if (rec.superseded_by !== undefined) continue;
    const at = { file, id: rec.id, language: rec.language };
    rec.items.forEach((ref, i) => checkItemRef(corpus, r, { ...at, field: `items[${i}]` }, ref));
    if (hasTelugu(rec.text_en)) {
      r.error(file, rec.id, 'text_en', 'has Telugu characters; put the item in items instead');
    }
    if (/[{}]/.test(rec.text_en)) {
      r.error(file, rec.id, 'text_en', 'has a placeholder; a note has no placeholders');
    }
    for (const w of teluguWords(rec.text_en, known, linkedWords(corpus, rec.items))) {
      r.warn(file, rec.id, 'text_en', `"${w}" looks like a Telugu word that items do not have`);
    }
  }
}

export function checkCourse(corpus: Corpus, r: Report): void {
  checkMembership(
    r,
    corpus,
    corpus.tracks.map(({ file, rec }) => ({ file, rec, field: 'units', children: rec.units })),
    corpus.units,
    'unit',
  );
  checkMembership(
    r,
    corpus,
    corpus.units.map(({ file, rec }) => ({ file, rec, field: 'lessons', children: rec.lessons })),
    corpus.lessons,
    'lesson',
  );
  // Every Telugu string of a lesson comes from a record with verification (section 3, rule 1).
  // A title makes no claim about Telugu (ADR-0010 section 3), so romanized Telugu is a warning.
  const known = knownWords(corpus);
  for (const { file, rec } of [...corpus.tracks, ...corpus.units, ...corpus.lessons]) {
    if (hasTelugu(JSON.stringify(rec))) {
      r.error(file, rec.id, '(file)', 'a track, unit or lesson file must have no Telugu text');
    }
    for (const w of teluguWords(rec.title_en, known)) {
      r.warn(
        file,
        rec.id,
        'title_en',
        `"${w}" looks like a Telugu word; write the title in English`,
      );
    }
  }
  checkNotes(corpus, r, known);
}
