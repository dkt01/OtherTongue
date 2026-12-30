import type { Base, Citation, Corpus, Loaded, Role, Verification } from './records.ts';
import type { Report } from './report.ts';

type Holder = Loaded<Base & { verification?: Verification; sources?: Citation[]; tags?: string[] }>;

/** The shipping state of the record that owns an ID (a form takes its lexeme's state). */
function stateOf(corpus: Corpus, id: string): string | null {
  const direct = corpus.byId.get(id);
  if (direct) return (direct.rec as { verification?: Verification }).verification?.state ?? null;
  return corpus.formOwner.get(id)?.lexeme.rec.verification.state ?? null;
}

/**
 * A reference to a record of `type` in the language `lang`. Reports a missing target, a wrong type,
 * a wrong language or a superseded target. Returns the target when the reference is good.
 */
export function checkRecordRef(
  corpus: Corpus,
  r: Report,
  at: { file: string; id: string; field: string },
  target: string,
  type: string,
  lang: string,
): Loaded | undefined {
  const { file, id, field } = at;
  const t = corpus.byId.get(target);
  if (!t) {
    if (!corpus.skippedIds.has(target)) r.error(file, id, field, `"${target}" does not exist`);
    return undefined;
  }
  if (t.rec.type !== type) {
    r.error(file, id, field, `"${target}" is a ${t.rec.type}; this field needs a ${type}`);
    return undefined;
  }
  if (t.rec.language !== lang) {
    r.error(file, id, field, `"${target}" is a ${t.rec.language} record; it must be ${lang}`);
    return undefined;
  }
  if (t.rec.superseded_by !== undefined) {
    r.error(
      file,
      id,
      field,
      `"${target}" is superseded by "${t.rec.superseded_by}"; refer to the new item`,
    );
    return undefined;
  }
  return t;
}

/** Check 4: references resolve to the right type and language (ADR-0008 section 14, check 4). */
export function checkRefs(corpus: Corpus, r: Report): void {
  const roleById = new Map<string, Role>(corpus.roles.map((x) => [x.id, x]));

  const ref = (
    file: string,
    id: string,
    field: string,
    target: string,
    type: string,
    lang: string,
  ): Loaded | undefined => checkRecordRef(corpus, r, { file, id, field }, target, type, lang);

  const parents = new Set<string>();
  for (const { file, rec } of corpus.sources) {
    if (rec.part_of === undefined) continue;
    const parent = ref(file, rec.id, 'part_of', rec.part_of, 'source', rec.language);
    if (parent === undefined) continue;
    if ('part_of' in parent.rec) {
      r.error(file, rec.id, 'part_of', `parent source "${rec.part_of}" must not have part_of`);
    } else {
      parents.add(rec.part_of);
    }
  }

  const role = (file: string, id: string, field: string, roleId: string | null): void => {
    if (roleId !== null && !roleById.has(roleId)) {
      r.error(file, id, field, `reviewer role "${roleId}" is not in reviewers.json`);
    }
  };

  const withVerification: Holder[] = [
    ...corpus.lexemes,
    ...corpus.examples,
    ...corpus.kinRules,
    ...corpus.notes,
    ...corpus.festivals,
  ];
  /** One citation: the source exists in the language, and it is not a parent (Amendment 4, V3). */
  const citation = (file: string, id: string, field: string, source: string, lang: string) => {
    if (ref(file, id, field, source, 'source', lang) && parents.has(source)) {
      r.error(file, id, field, `"${source}" is a parent source; cite a child source`);
    }
  };
  for (const { file, rec } of withVerification) {
    const id = rec.id;
    // A superseded record is frozen: its links are not checked, or it could not be fixed.
    const frozen = rec.superseded_by !== undefined;
    if (!frozen) {
      rec.sources?.forEach((c, i) =>
        citation(file, id, `sources[${i}].source`, c.source, rec.language),
      );
    }
    rec.tags?.forEach((t, i) => {
      if (!corpus.tags.has(t)) r.error(file, id, `tags[${i}]`, `tag "${t}" is not in tags.json`);
    });
    const v = rec.verification;
    if (v) {
      role(file, id, 'verification.reviewer', v.reviewer);
      role(file, id, 'verification.promoted_by', v.promoted_by);
      v.evidence.forEach((e, i) =>
        role(file, id, `verification.evidence[${i}].reviewer`, e.reviewer),
      );
    }
  }

  for (const { file, rec } of corpus.lexemes) {
    if (rec.superseded_by !== undefined) continue;
    rec.examples?.forEach((e, i) =>
      ref(file, rec.id, `examples[${i}]`, e, 'example', rec.language),
    );
    rec.synonyms?.forEach((s, i) => {
      const field = `synonyms[${i}]`;
      if (s === rec.id) {
        r.error(file, rec.id, field, 'a lexeme cannot be its own synonym');
      } else if (ref(file, rec.id, field, s, 'lexeme', rec.language)) {
        const back = corpus.lexemeById.get(s)?.rec.synonyms ?? [];
        if (!back.includes(rec.id)) {
          r.error(
            file,
            rec.id,
            field,
            `"${s}" does not list "${rec.id}" as a synonym; the link must exist in both lexemes`,
          );
        }
      }
    });
  }

  // The citations of the date rows of a festival (festival spec section 4).
  for (const { file, rec } of corpus.festivals) {
    rec.dates.forEach((row, i) =>
      row.sources?.forEach((c, j) =>
        citation(file, rec.id, `dates[${i}].sources[${j}].source`, c.source, rec.language),
      ),
    );
  }

  for (const { file, rec } of corpus.kinRules) {
    if (rec.superseded_by !== undefined) continue;
    rec.terms.forEach((t, i) => ref(file, rec.id, `terms[${i}].id`, t.id, 'lexeme', rec.language));
    rec.candidates?.forEach((c, i) =>
      ref(file, rec.id, `candidates[${i}]`, c, 'lexeme', rec.language),
    );
  }

  // superseded_by: the target exists, is not itself superseded (no chain) and is in a state that ships.
  const superseded = (
    file: string,
    id: string,
    field: string,
    from: string,
    fromType: string,
    target: string,
    lang: string,
  ): void => {
    if (target === from) {
      r.error(file, id, field, 'an item cannot supersede itself');
      return;
    }
    const t = corpus.byId.get(target);
    const f = t ? undefined : corpus.formOwner.get(target);
    if (!t && !f) {
      if (!corpus.skippedIds.has(target)) r.error(file, id, field, `"${target}" does not exist`);
      return;
    }
    // A form can replace a form or a lexeme, and a lexeme can be replaced by a form. Examples,
    // kin rules and sources are replaced by their own type only.
    if (t && t.rec.type !== fromType && !(field.startsWith('forms[') && t.rec.type === 'lexeme')) {
      r.error(file, id, field, `"${target}" is a ${t.rec.type}; it must be a ${fromType}`);
      return;
    }
    if (f && fromType !== 'lexeme') {
      r.error(
        file,
        id,
        field,
        `"${target}" is a form; only a lexeme or a form can be replaced by a form`,
      );
      return;
    }
    const targetLang = t ? t.rec.language : (f as NonNullable<typeof f>).lexeme.rec.language;
    if (targetLang !== lang)
      r.error(file, id, field, `"${target}" is a ${targetLang} item; it must be ${lang}`);
    // A form is retired also when its lexeme is retired (ADR-0008 section 2, rule 5).
    const next = t ? t.rec.superseded_by : (f?.form.superseded_by ?? f?.lexeme.rec.superseded_by);
    if (next !== undefined) {
      r.error(
        file,
        id,
        field,
        `"${target}" is itself superseded by "${next}"; no chains: point to the last item`,
      );
    }
    if (stateOf(corpus, target) === 'draft') {
      r.error(
        file,
        id,
        field,
        `"${target}" is a draft; the replacing item must be in a state that ships`,
      );
    }
  };
  const lists = [corpus.lexemes, corpus.examples, corpus.kinRules, corpus.sources, corpus.notes];
  for (const list of lists) {
    for (const { file, rec } of list) {
      if (rec.superseded_by === undefined) continue;
      superseded(file, rec.id, 'superseded_by', rec.id, rec.type, rec.superseded_by, rec.language);
    }
  }
  for (const { file, rec } of corpus.lexemes) {
    rec.forms?.forEach((f, i) => {
      if (f.superseded_by !== undefined) {
        superseded(
          file,
          rec.id,
          `forms[${i}].superseded_by`,
          f.id,
          'lexeme',
          f.superseded_by,
          rec.language,
        );
      }
    });
  }
}
