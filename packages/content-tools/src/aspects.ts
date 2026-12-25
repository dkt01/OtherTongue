/** Which aspects a change touches (ADR-0008 section 10, aspect table, Amendments 1 and 5). */
import { isDeepStrictEqual } from 'node:util';

type Json = Record<string, unknown>;

export interface AspectChange {
  aspect: string;
  /** The lexeme ID, form ID or kin path of a per-target aspect. Null for the other aspects. */
  target: string | null;
}

const differs = (a: Json, b: Json, fields: string[]): boolean =>
  fields.some((field) => !isDeepStrictEqual(a[field], b[field]));

const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

/** The entries of an array that are objects. */
export const objects = (value: unknown): Json[] =>
  list(value).filter((x): x is Json => typeof x === 'object' && x !== null && !Array.isArray(x));

/**
 * The fields of each aspect (section 10, aspect table). `register`, `romanization` and `forms` are
 * also fields of a form. A change of `paths` adds a target of each kin aspect.
 */
const FIELDS: Record<string, string[]> = {
  script: ['script', 'accepted_spellings'],
  meaning: ['gloss_en', 'part_of_speech'],
  register: ['register'],
  romanization: ['romanization_casual'],
  forms: ['kind', 'features', 'script', 'accepted_spellings', 'gloss_en'],
  text: ['script', 'romanization_casual', 'translation_en', 'literal_en'],
  note: ['text_en', 'items'],
  festival: [
    'name_en',
    'name',
    'kind',
    'summary_en',
    'when_en',
    'greetings',
    'notice_en',
    'look_en',
  ],
  drawing: ['skin'],
  'kin-term': ['terms'],
  'kin-use': ['terms'],
  'kin-path': ['speaker', 'rel_age_to_speaker'],
};

const fieldsOf = (aspect: string): string[] => FIELDS[aspect] ?? [];

function lexemeChanges(base: Json, head: Json): AspectChange[] {
  const out: AspectChange[] = [];
  const whole = (aspect: string) => out.push({ aspect, target: null });
  const changed = (aspect: string, a = base, b = head) => differs(a, b, fieldsOf(aspect));
  if (changed('script')) whole('script');
  if (changed('meaning')) whole('meaning');
  if (changed('romanization')) out.push({ aspect: 'romanization', target: String(head.id) });
  let register = changed('register');
  const oldForms = new Map(objects(base.forms).map((form) => [form.id, form]));
  for (const form of objects(head.forms)) {
    const target = String(form.id);
    const old = oldForms.get(form.id);
    // A new form is a new target. Its own `register`, if it has one, is also new.
    register ||= old ? changed('register', old, form) : form.register !== undefined;
    if (!old || changed('romanization', old, form)) out.push({ aspect: 'romanization', target });
    if (!old || changed('forms', old, form)) out.push({ aspect: 'forms', target });
  }
  if (register) whole('register');
  return out;
}

function kinChanges(base: Json, head: Json): AspectChange[] {
  const terms = (rec: Json) => objects(rec.terms);
  const ids = (rec: Json) => terms(rec).map((term) => term.id);
  const termChanged = !isDeepStrictEqual(ids(base), ids(head));
  // A `use` value that the base does not have for that term. A new term has a new value. A new
  // order or a removed term gives no new value.
  const oldUses = new Set(terms(base).map((term) => JSON.stringify([term.id, term.use])));
  const useChanged = terms(head).some((term) => !oldUses.has(JSON.stringify([term.id, term.use])));
  const conditionChanged = differs(base, head, fieldsOf('kin-path'));
  const oldPaths = new Set(list(base.paths));
  return list(head.paths).flatMap((path) => {
    const added = !oldPaths.has(path);
    const target = String(path);
    return [
      ...(added || termChanged ? [{ aspect: 'kin-term', target }] : []),
      ...(added || useChanged ? [{ aspect: 'kin-use', target }] : []),
      ...(added || conditionChanged ? [{ aspect: 'kin-path', target }] : []),
    ];
  });
}

export interface FieldDiff {
  field: string;
  from: unknown;
  to: unknown;
}

/** The fields of one changed aspect (and target) that differ, for the verification report. */
export function aspectDiff(
  base: Json,
  head: Json,
  aspect: string,
  target: string | null,
): FieldDiff[] {
  const diff = (a: Json, b: Json, fields: string[], prefix = ''): FieldDiff[] =>
    fields
      .filter((field) => !isDeepStrictEqual(a[field], b[field]))
      .map((field) => ({ field: `${prefix}${field}`, from: a[field], to: b[field] }));
  const oldForms = new Map(objects(base.forms).map((form) => [form.id, form]));
  const formDiff = (form: Json, fields: string[]) =>
    diff(oldForms.get(form.id) ?? {}, form, fields, `forms[${String(form.id)}].`);
  const targetForm = objects(head.forms).find((form) => form.id === target);
  if (aspect === 'register') {
    return [
      ...diff(base, head, fieldsOf(aspect)),
      ...objects(head.forms).flatMap((form) => formDiff(form, fieldsOf(aspect))),
    ];
  }
  if (aspect === 'romanization') {
    return targetForm ? formDiff(targetForm, fieldsOf(aspect)) : diff(base, head, fieldsOf(aspect));
  }
  if (aspect === 'forms') return targetForm ? formDiff(targetForm, fieldsOf(aspect)) : [];
  const paths = aspect.startsWith('kin-') ? ['paths'] : [];
  return diff(base, head, [...fieldsOf(aspect), ...paths]);
}

/**
 * Each aspect, and each target that the head still has, whose fields differ between `base` and
 * `head`. A target that only the head has counts as changed in each of its per-target aspects. A
 * removed target gives nothing.
 */
export function changedAspects(base: Json, head: Json): AspectChange[] {
  const whole = (aspect: string) =>
    differs(base, head, fieldsOf(aspect)) ? [{ aspect, target: null }] : [];
  switch (head.type) {
    case 'lexeme':
      return lexemeChanges(base, head);
    case 'example':
      return [...whole('text'), ...whole('register')];
    case 'kin-rule':
      return kinChanges(base, head);
    case 'note':
      return whole('note');
    case 'festival':
      // A festival that has no `skin` now has no drawing to confirm, as a removed target has none.
      return [...whole('festival'), ...(head.skin === undefined ? [] : whole('drawing'))];
    default:
      return [];
  }
}
