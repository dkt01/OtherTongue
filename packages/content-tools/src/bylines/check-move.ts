/**
 * The before and after check of a byline move (ADR-0008 Amendment 4, data change 2, bead
 * OtherTongue-vjtr.6). It compares every source record and citation of the base with the head.
 *
 * It runs only when the change moves a writer name: an existing source record gets a `byline` that
 * it did not have, and its `author` changes. Other changes can add sources, correct a URL or remove
 * a byline on request. A change that moves a name must do only that, so make a separate PR for
 * other source and citation edits.
 */
import { isDeepStrictEqual } from 'node:util';
import type { BaseTree } from '../base.ts';
import type { Corpus, Source } from '../records.ts';
import type { Report } from '../report.ts';
import { resolveSource } from '../resolve-source.ts';

/** The fields that a move must not change or remove. */
const KEPT = ['url', 'accessed', 'title', 'published', 'locator', 'licence', 'note'] as const;

const CITING_FOLDERS = new Set(['lexemes', 'examples', 'kin']);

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

function movesByline(
  before: Entry,
  after: Entry,
  resolvedBefore: Source,
  resolvedAfter: Source,
): boolean {
  return (
    before.rec.byline === undefined &&
    after.rec.byline !== undefined &&
    resolvedBefore.author !== undefined &&
    resolvedBefore.author !== resolvedAfter.author
  );
}

export function checkBylineMove(corpus: Corpus, base: BaseTree, report: Report): void {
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
  if (!pairs.some((p) => p.now && p.is && movesByline(p.old, p.now, p.was, p.is))) return;

  const fail = (file: string, id: string, field: string, problem: string) =>
    report.error(file, id, field, `byline move: ${problem}`);

  for (const { id, old, now, was, is } of pairs) {
    if (!now || !is) {
      fail(old.file, id, 'id', 'the source of the base was removed or renamed');
      continue;
    }
    const [a, b] = [was, is] as unknown as Record<string, unknown>[];
    for (const field of KEPT) {
      if (a?.[field] !== undefined && b?.[field] !== a[field]) {
        fail(now.file, id, field, `the value of the base was changed or removed`);
      }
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
    [...corpus.lexemes, ...corpus.examples, ...corpus.kinRules].map(
      ({ file, rec }): [string, unknown] => [file, rec],
    ),
  );
  for (const file of new Set([...old.keys(), ...now.keys()])) {
    if (!isDeepStrictEqual(old.get(file), now.get(file))) {
      const id = file.slice(file.lastIndexOf('/') + 1, -'.json'.length);
      fail(file, id, 'sources', 'a move must not change a citation');
    }
  }
}
