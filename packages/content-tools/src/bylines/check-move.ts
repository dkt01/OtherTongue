/**
 * The before and after check of a byline move (ADR-0008 Amendment 4, data change 2, bead
 * OtherTongue-vjtr.6). It compares every source record and citation of the base with the head.
 *
 * The check runs only when the change moves a writer name. A name moves when the resolved `author`
 * of an existing source record changes, and one of these is true:
 *
 * - The new `author` is a publisher in `byline-moves.json`.
 * - The record gets a `byline` that it did not have.
 *
 * Other changes can add sources, correct a URL or remove a byline on request. A change that moves a
 * name must do only that. Make other source and citation edits in a separate PR.
 */
import { isDeepStrictEqual } from 'node:util';
import type { BaseTree } from '../base.ts';
import type { Corpus, Source } from '../records.ts';
import type { Report } from '../report.ts';
import { resolveSource } from '../resolve-source.ts';

/** The fields that a move must not remove, or change if the base has them. */
const KEPT = ['url', 'accessed', 'title', 'published', 'locator', 'licence', 'note'] as const;

/** The fields that a move must not add, change or remove. */
const SAME = ['source_type', 'language', 'part_of'] as const;

const CITING_FOLDERS = new Set(['lexemes', 'examples', 'kin', 'notes', 'festivals']);

const folderOf = (file: string) => file.split('/')[1] ?? '';

/** Every `sources` list in a record, at any depth, with its field path. */
function citations(value: unknown, path = ''): [string, unknown][] {
  if (typeof value !== 'object' || value === null) return [];
  return Object.entries(value).flatMap(([key, child]): [string, unknown][] => {
    const here = path === '' ? key : `${path}.${key}`;
    return key === 'sources' ? [[here, child]] : citations(child, here);
  });
}

interface Entry {
  file: string;
  rec: Source;
}

/** True if the change of one resolved record moves a writer name out of `author`. */
function isNameMove(was: Source, is: Source, publishers: ReadonlySet<string>): boolean {
  if (was.author === undefined || was.author === is.author) return false;
  const toPublisher = is.author !== undefined && publishers.has(is.author);
  return toPublisher || (was.byline === undefined && is.byline !== undefined);
}

export function checkBylineMove(
  corpus: Corpus,
  base: BaseTree,
  report: Report,
  publishers: readonly string[],
): void {
  const before = new Map<string, Entry>();
  for (const [file, record] of base.records) {
    if (folderOf(file) !== 'sources') continue;
    const rec = record as unknown as Source;
    before.set(rec.id, { file, rec });
  }
  const after = new Map<string, Entry>(corpus.sources.map((entry) => [entry.rec.id, entry]));
  const beforeRecords = new Map([...before].map(([id, { rec }]) => [id, rec]));
  const afterRecords = new Map([...after].map(([id, { rec }]) => [id, rec]));

  const pairs = [...before].map(([id, old]) => {
    const now = after.get(id);
    return {
      id,
      old,
      now,
      was: resolveSource(old.rec, beforeRecords).record,
      is: now && resolveSource(now.rec, afterRecords).record,
    };
  });
  const known = new Set(publishers);
  if (!pairs.some((p) => p.is && isNameMove(p.was, p.is, known))) return;

  const fail = (file: string, id: string, field: string, problem: string) =>
    report.error(
      file,
      id,
      field,
      `writer name move: ${problem}; make other edits in a separate PR`,
    );

  for (const { id, old, now, was, is } of pairs) {
    if (!now || !is) {
      fail(old.file, id, 'id', 'the source of the base was removed or renamed');
      continue;
    }
    const a: Record<string, unknown> = { ...was };
    const b: Record<string, unknown> = { ...is };
    for (const field of KEPT) {
      if (a[field] !== undefined && b[field] !== a[field]) {
        fail(now.file, id, field, 'the value of the base was changed or removed');
      }
    }
    for (const field of SAME) {
      if (b[field] !== a[field]) fail(now.file, id, field, 'the value of the base was changed');
    }
    for (const name of [was.author, was.byline]) {
      if (name !== undefined && is.author !== name && is.byline !== name) {
        fail(now.file, id, 'byline', `the name "${name}" of the base is not in author or byline`);
      }
    }
  }
  for (const [id, { file }] of after) {
    if (!before.has(id)) fail(file, id, 'id', 'a move must not add or rename a source');
  }

  const cited = (records: Iterable<[string, unknown]>) =>
    new Map(
      [...records]
        .filter(([file]) => CITING_FOLDERS.has(folderOf(file)))
        .map(([file, record]) => [file, citations(record)] as const)
        .filter(([, list]) => list.length > 0),
    );
  const old = cited(base.records);
  const now = cited(
    [
      ...corpus.lexemes,
      ...corpus.examples,
      ...corpus.kinRules,
      ...corpus.notes,
      ...corpus.festivals,
    ].map(({ file, rec }): [string, unknown] => [file, rec]),
  );
  for (const file of new Set([...old.keys(), ...now.keys()])) {
    if (!isDeepStrictEqual(old.get(file), now.get(file))) {
      const id = file.slice(file.lastIndexOf('/') + 1, -'.json'.length);
      fail(file, id, 'sources', 'a move must not change a citation');
    }
  }
}
