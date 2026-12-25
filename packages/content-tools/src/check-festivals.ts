/**
 * Festival records (ADR-0008 Amendment 5; festival spec sections 3, 4 and 7). The schema checks
 * the fields of one record. These checks need other records, the dates, or the day of the run.
 * `check-refs.ts` checks the citations of the date rows.
 */
import { hasTelugu } from '@othertongue/lang-te/text';
import { knownWords, plainWord, teluguWords, wordsOf } from './check-course.ts';
import { checkRecordRef } from './check-refs.ts';
import { noteById, resolveItem } from './lesson-model.ts';
import type { Corpus, Festival, Loaded } from './records.ts';
import type { Report } from './report.ts';

/** The English texts of a festival record (spec section 3, rule 5). */
const ENGLISH_FIELDS = ['name_en', 'summary_en', 'when_en', 'notice_en', 'look_en'] as const;
/** The texts of the notice and of the culture note that the app shows as its own words (rule 6). */
const APP_TEXT_FIELDS = ['notice_en', 'look_en'] as const;
/** Spec section 4, rule 6. */
export const MAX_ROW_DAYS = 3;
/** Spec section 3, rule 3. */
export const MAX_PARAGRAPHS = 3;

const MS_PER_DAY = 86_400_000;

/** The number of the day of a `YYYY-MM-DD` calendar date, or null if the calendar has no such date. */
export function dayNumber(date: string): number | null {
  const [year = NaN, month = NaN, day = NaN] = date.split('-').map(Number);
  const time = Date.UTC(year, month - 1, day);
  const back = new Date(time);
  const same =
    back.getUTCFullYear() === year && back.getUTCMonth() === month - 1 && back.getUTCDate() === day;
  return same ? time / MS_PER_DAY : null;
}

/** The local calendar date of this machine, as `YYYY-MM-DD`. */
export function localDate(now: Date = new Date()): string {
  const two = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
}

/** Rule 7 of section 3: `name`, `culture_note` and `greetings` name live records of the language. */
function checkLinks(corpus: Corpus, r: Report, { file, rec }: Loaded<Festival>): void {
  const at = (field: string) => ({ file, id: rec.id, field });
  const owner = corpus.formOwner.get(rec.name);
  if (owner && !corpus.byId.has(rec.name)) {
    r.error(
      file,
      rec.id,
      'name',
      `"${rec.name}" is a form of "${owner.lexeme.rec.id}"; this field needs a lexeme`,
    );
  } else checkRecordRef(corpus, r, at('name'), rec.name, 'lexeme', rec.language);
  checkRecordRef(corpus, r, at('culture_note'), rec.culture_note, 'note', rec.language);
  rec.greetings.forEach((id, i) =>
    checkRecordRef(corpus, r, at(`greetings[${i}]`), id, 'example', rec.language),
  );
}

/** Rules 5 and 6 of section 3, and rule 6 of section 7. */
function checkEnglish(
  corpus: Corpus,
  r: Report,
  known: Set<string>,
  { file, rec }: Loaded<Festival>,
): void {
  // The linked items: the `name` lexeme, the items of the note and the greetings.
  const note = noteById(corpus, rec.culture_note);
  const linked = new Set<string>();
  for (const ref of [rec.name, ...(note?.rec.items ?? []), ...rec.greetings]) {
    for (const spelling of resolveItem(corpus, ref)?.spellings ?? []) {
      for (const word of wordsOf(spelling)) linked.add(plainWord(word));
    }
  }
  for (const field of ENGLISH_FIELDS) {
    const text = rec[field];
    if (text === undefined) continue;
    if (hasTelugu(text)) {
      r.error(
        file,
        rec.id,
        field,
        'has Telugu characters; the Telugu text is in the name lexeme, the note items and the greetings',
      );
    }
    if (/[{}]/.test(text)) {
      r.error(file, rec.id, field, 'has a "{" or a "}"; a festival text has no placeholders');
    }
    for (const word of teluguWords(text, known, linked)) {
      r.warn(
        file,
        rec.id,
        field,
        `"${word}" looks like a Telugu word that the name lexeme, the note items and the greetings do not have`,
      );
    }
  }
  for (const field of APP_TEXT_FIELDS) {
    if (/\bhappy\b/i.test(rec[field] ?? '')) {
      r.error(
        file,
        rec.id,
        field,
        'has the word "Happy"; the app does not greet the learner (a greeting is an example record)',
      );
    }
  }
  const expected = rec.dates.some((row) => row.certainty === 'expected');
  if (expected && /\btoday\b/i.test(rec.notice_en ?? '')) {
    r.warn(
      file,
      rec.id,
      'notice_en',
      'has the word "today", and the festival has a date row with the certainty "expected"; say "about now"',
    );
  }
}

/** Rule 3 of section 3: the text of a culture note has 1 to 3 paragraphs. A line feed ends one. */
function checkParagraphs(corpus: Corpus, r: Report, { rec }: Loaded<Festival>): void {
  const note = noteById(corpus, rec.culture_note);
  if (!note) return;
  const paragraphs = note.rec.text_en.split('\n');
  if (paragraphs.some((paragraph) => paragraph.trim() === '')) {
    r.error(
      note.file,
      note.rec.id,
      'text_en',
      `is the culture note of "${rec.id}" and has an empty paragraph; one line feed ends a paragraph, and the text does not start or end with one`,
    );
  } else if (paragraphs.length > MAX_PARAGRAPHS) {
    r.error(
      note.file,
      note.rec.id,
      'text_en',
      `is the culture note of "${rec.id}" and has ${paragraphs.length} paragraphs; a culture note has 1 to ${MAX_PARAGRAPHS}`,
    );
  }
}

/** Section 4: the rules for the date rows of one festival. `today` is `YYYY-MM-DD`. */
function checkDates(r: Report, { file, rec }: Loaded<Festival>, today: string): void {
  const fail = (field: string, problem: string) => r.error(file, rec.id, field, problem);

  rec.dates.forEach((row, i) => {
    const start = dayNumber(row.start);
    const end = dayNumber(row.end);
    if (start === null) fail(`dates[${i}].start`, `"${row.start}" is not a calendar date`);
    if (end === null) fail(`dates[${i}].end`, `"${row.end}" is not a calendar date`);
    if (start === null || end === null) return;
    const days = end - start + 1;
    if (days < 1) fail(`dates[${i}].end`, `"${row.end}" is before the start "${row.start}"`);
    else if (days > MAX_ROW_DAYS) {
      fail(
        `dates[${i}].end`,
        `the row has ${days} days; a row has ${MAX_ROW_DAYS} days at most (a longer festival gets its main days)`,
      );
    }
  });

  // Rule 3: a `fixed` festival is on the same month and day in each year.
  const monthDay = (date: string) => date.slice(5);
  const firstFixed = rec.dates.findIndex((row) => row.certainty === 'fixed');
  rec.dates.forEach((row, i) => {
    const first = rec.dates[firstFixed];
    if (row.certainty !== 'fixed' || i === firstFixed || first === undefined) return;
    if (
      monthDay(row.start) !== monthDay(first.start) ||
      monthDay(row.end) !== monthDay(first.end)
    ) {
      fail(
        `dates[${i}]`,
        `a "fixed" row has the same month and day in each year; dates[${firstFixed}] has ${monthDay(first.start)} to ${monthDay(first.end)}, and this row has ${monthDay(row.start)} to ${monthDay(row.end)}`,
      );
    }
  });

  // Rule 7: the rows are in the order of `start`, and they do not overlap. The dates compare as
  // strings, because the schema gives each of them the form `YYYY-MM-DD`.
  // `latest` is the row that ends last so far. One error for each row is sufficient.
  let latest: { index: number; end: string } | undefined;
  rec.dates.forEach((row, index) => {
    const before = rec.dates[index - 1];
    if (before !== undefined && row.start < before.start) {
      fail(
        `dates[${index}].start`,
        `the rows are in the order of start, and this row starts before dates[${index - 1}]`,
      );
    } else if (latest !== undefined && row.start <= latest.end) {
      fail(
        `dates[${index}].start`,
        `the row overlaps dates[${latest.index}], which ends on ${latest.end}`,
      );
    }
    if (latest === undefined || row.end > latest.end) latest = { index, end: row.end };
  });

  // Rule 9: from 1 December, the dates of the next year must be on their way.
  const [year = '', month = ''] = today.split('-');
  if (month === '12' && rec.dates.length > 0 && rec.yearly !== false) {
    const next = String(Number(year) + 1);
    if (!rec.dates.some((row) => row.start.startsWith(`${next}-`))) {
      r.warn(
        file,
        rec.id,
        'dates',
        `no row starts in ${next}; enter the dates of ${next} when the orders come out (festival spec section 4, rule 9)`,
      );
    }
  }
}

/** `skin` and `list_order` are unique in a language (section 3, the field table). */
function checkUnique(corpus: Corpus, r: Report): void {
  for (const field of ['skin', 'list_order'] as const) {
    const first = new Map<string, string>();
    for (const { file, rec } of corpus.festivals) {
      const value = rec[field];
      if (value === undefined) continue;
      const key = `${rec.language}\u0000${value}`;
      const other = first.get(key);
      if (other === undefined) first.set(key, rec.id);
      else {
        r.error(
          file,
          rec.id,
          field,
          `${JSON.stringify(value)} is also the ${field} of "${other}"; 2 festivals of one language cannot have the same ${field}`,
        );
      }
    }
  }
}

/**
 * The festival checks. `today` is the local date of the run, as `YYYY-MM-DD`: only the warning of
 * section 4, rule 9, reads it. Rows of 2 `decorate` festivals can hold the same day: that is no
 * error and no warning (section 4, rule 8).
 */
export function checkFestivals(corpus: Corpus, r: Report, today: string = localDate()): void {
  const known = knownWords(corpus);
  for (const festival of corpus.festivals) {
    const { rec } = festival;
    checkLinks(corpus, r, festival);
    checkEnglish(corpus, r, known, festival);
    checkParagraphs(corpus, r, festival);
    checkDates(r, festival, today);
    // Section 3, rule 11: a festival has no stable ID, so a person can delete its record.
    if (corpus.shippedIds.has(rec.id)) {
      r.error(
        'shipped-ids.json',
        rec.id,
        'id',
        'a festival ID is not in shipped-ids.json: no event names a festival, and a person can delete its record',
      );
    }
  }
  checkUnique(corpus, r);
}
