/** What counts as a content change (ADR-0008 section 10, change rule 1). */
import { isDeepStrictEqual } from 'node:util';

type Json = Record<string, unknown>;

const isObject = (v: unknown): v is Json =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/** The fields of a record that are not content. `audio` and `tts_text` are also skipped in forms. */
const NOT_CONTENT = ['revision', 'verification', 'audio', 'tts_text'];
const NOT_FORM_CONTENT = ['audio', 'tts_text'];

const without = (value: Json, keys: string[]): Json =>
  Object.fromEntries(Object.entries(value).filter(([key]) => !keys.includes(key)));

const formId = (form: unknown): string => (isObject(form) ? String(form.id) : '');

/**
 * The part of a record whose change is a content change: all but `revision`, `verification`,
 * `audio`, `tts_text`, and the `audio` and `tts_text` of each form. The forms are sorted by ID,
 * so that their position does not count.
 */
export function contentOf(record: Json): Json {
  const content = without(record, NOT_CONTENT);
  if (Array.isArray(content.forms)) {
    content.forms = content.forms
      .map((form: unknown) => (isObject(form) ? without(form, NOT_FORM_CONTENT) : form))
      .sort((a, b) => formId(a).localeCompare(formId(b)));
  }
  return content;
}

/**
 * True if `head` has a content change against `base`. Both are parsed JSON, so format and key
 * order do not count. Migrate `base` first if its schema version differs (`migrate.ts`).
 */
export function isContentChange(base: Json, head: Json): boolean {
  return !isDeepStrictEqual(contentOf(base), contentOf(head));
}
