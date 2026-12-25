/**
 * Question IDs (ADR-0008 section 3) and the rules for closing and replacing a question
 * (section 10, change rules 9 and 10). The syntax of an ID tells its kind: batch, spec or
 * `pending-*`. The schema already checks the syntax.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { BATCH_ID, isInGroup, splitRow } from './batches.ts';
import type { BatchRow, BatchSet } from './batches.ts';
import type { VersionedFile } from './check-states.ts';
import type { Corpus } from './records.ts';
import type { Report } from './report.ts';

const SPEC_ID = /^spec-(rom|kin|kbd)-(.+)$/;
const SPEC_FILES: Record<string, string> = {
  rom: 'romanization.md',
  kin: 'kinship.md',
  kbd: 'keyboard.md',
};

const isBatchId = (id: string): boolean => BATCH_ID.test(id);

/** The key of one row: its batch file and row ID, as an evidence item cites it. */
export const rowKey = (batch: string, item: string): string => `${batch}/${item}`;

/**
 * The rows that a batch question ID names: the row with that ID, and for an ID with no letter also
 * every row with that ID plus one letter. `batch` is the name of the batch file of the row.
 */
export function namedRows(id: string, batches: BatchSet): (BatchRow & { batch: string })[] {
  const out: (BatchRow & { batch: string })[] = [];
  for (const file of batches.files.values()) {
    for (const row of file.rows.values()) {
      if (row.id === id || isInGroup(row.id, id)) out.push({ ...row, batch: file.name });
    }
  }
  return out;
}

/** The batch question IDs of the planned-question table: kinship spec section 9. */
export function plannedIds(kinshipSpec: string): Set<string> {
  const ids = new Set<string>();
  let inside = false;
  for (const line of kinshipSpec.split(/\r?\n/)) {
    if (line.startsWith('## ')) inside = line.startsWith('## 9.');
    else if (inside && line.startsWith('|')) {
      const id = splitRow(line)[0] ?? '';
      if (isBatchId(id)) ids.add(id);
    }
  }
  return ids;
}

/** The text of a spec document in the folder `specsDir`. */
export function readSpec(specsDir: string, name: string): string {
  const path = join(specsDir, name);
  try {
    return readFileSync(path, 'utf8');
  } catch (cause) {
    // Not an error of the content: the tool cannot do the check (exit code 2).
    throw new Error(`cannot read the spec document ${path}`, { cause });
  }
}

/**
 * True if `text` holds `part` as a whole word, so that `R1` is not found in `R13`. A `-` is a part
 * of a word, so that `K` is not found in `K-2`.
 */
function hasWord(text: string, part: string): boolean {
  return new RegExp(`(?<![A-Za-z0-9-])${part}(?![A-Za-z0-9-])`).test(text);
}

/** The head check of each question ID. `specsDir` is the folder of the spec documents. */
export function checkQuestions(corpus: Corpus, specsDir: string, report: Report): void {
  const texts = new Map<string, string>();
  const spec = (name: string): string => {
    let text = texts.get(name);
    if (text === undefined) {
      text = readSpec(specsDir, name);
      texts.set(name, text);
    }
    return text;
  };
  const batchNumbers = new Set([...corpus.batches.files.values()].map((file) => file.batch));
  let planned: Set<string> | undefined;

  const records = [
    ...corpus.lexemes,
    ...corpus.examples,
    ...corpus.kinRules,
    ...corpus.notes,
    ...corpus.festivals,
  ];
  for (const { file, rec } of records) {
    (rec.questions ?? []).forEach((id, i) => {
      const field = `questions[${i}]`;
      const error = (problem: string) => report.error(file, rec.id, field, problem);

      const batch = BATCH_ID.exec(id);
      if (batch) {
        const number = String(Number(batch[1]));
        if (batchNumbers.has(number)) {
          if (namedRows(id, corpus.batches).length === 0) {
            error(`batch ${number} has no question row for "${id}"`);
          }
        } else if ((planned ??= plannedIds(spec('kinship.md'))).has(id)) {
          report.warn(
            file,
            rec.id,
            field,
            `"${id}" is a planned question: no batch file has batch number ${number} yet`,
          );
        } else {
          error(
            `no batch file has batch number ${number}, and "${id}" is not in the planned questions (docs/specs/kinship.md section 9)`,
          );
        }
        return;
      }

      const [, kind, part = ''] = SPEC_ID.exec(id) ?? [];
      if (kind === undefined) return; // A `pending-*` ID: the schema pattern is its only check.
      const name = SPEC_FILES[kind] as string;
      if (isBatchId(part)) {
        error(`"${part}" is a batch question ID; use it without the spec-${kind}- prefix`);
      } else if (!hasWord(spec(name), part)) {
        error(`"${part}" does not appear in docs/specs/${name}`);
      }
    });
  }
}

/** A batch question ID that a change replaces, with the new IDs that can stand for it. */
export interface Replaced {
  id: string;
  by: string[];
}

/**
 * Change rules 9 and 10: each batch question ID that a change removes from `questions` is closed
 * (every row of it is answered, and evidence of the record cites one) or replaced by a new batch
 * or `pending-*` ID (the old ID names no row, or a row that is not answered). The removal of a spec
 * or `pending-*` ID is always allowed. Returns the keys (`rowKey`) of the rows of the closed
 * questions (only they can have new evidence with an empty `covers`), and the replaced IDs for
 * the verification report.
 *
 * The rows that an ID names are those of `batches` (the head), so that a new open row keeps its
 * group open. `renames` holds the row IDs that the repair of a duplicate changed: the new ID can
 * replace the old one, also if the old ID still names an answered row of the other file.
 * A row is answered only if `baseBatches` has it answered: an answer and the close of
 * its question are never in one change.
 */
export function checkQuestionChanges(
  { file, rec }: VersionedFile,
  base: Record<string, unknown>,
  batches: BatchSet,
  baseBatches: BatchSet,
  report: Report,
  renames: ReadonlyMap<string, ReadonlySet<string>> = new Map(),
): { closed: Set<string>; replaced: Replaced[] } {
  const { questions = [], verification } = rec as VersionedFile['rec'] & { questions?: string[] };
  const before = (Array.isArray(base.questions) ? base.questions : []) as string[];
  const replacements = questions.filter(
    (id) => !before.includes(id) && (isBatchId(id) || id.startsWith('pending-')),
  );
  const cited = new Set(verification.evidence.map((e) => rowKey(e.batch, e.item)));
  const closed = new Set<string>();
  const replaced: Replaced[] = [];

  for (const id of new Set(before)) {
    if (!isBatchId(id) || questions.includes(id)) continue;
    const renamed = replacements.filter((next) => renames.get(id)?.has(next));
    if (renamed.length > 0) {
      replaced.push({ id, by: renamed });
      continue;
    }
    const rows = namedRows(id, batches);
    const open = rows.filter(
      (row) => !baseBatches.files.get(row.batch)?.rows.get(row.id)?.answered,
    );
    const answered = rows.length > 0 && open.length === 0;
    const keys = rows.map((row) => rowKey(row.batch, row.id));
    if (answered && keys.some((key) => cited.has(key))) {
      for (const key of keys) closed.add(key);
      continue;
    }
    if (!answered && replacements.length > 0) {
      replaced.push({ id, by: replacements });
      continue;
    }

    let problem: string;
    if (rows.length === 0) {
      problem = `"${id}" names no batch row, so it cannot close; replace it with a batch question ID or a pending-* ID (change rule 10)`;
    } else if (!answered) {
      const ids = open.map((row) => row.id).join(', ');
      problem = `"${id}" cannot close: not answered at the base: ${ids}; merge the answer first and close the question in a later change, or keep it, or replace it with a batch question ID or a pending-* ID (change rules 9 and 10)`;
    } else {
      problem = `"${id}" cannot close: add an evidence item for one of its rows (${rows.map((row) => row.id).join(', ')}); an answered question cannot be replaced (change rules 9 and 10)`;
    }
    report.error(file, rec.id, 'questions', problem);
  }
  return { closed, replaced };
}
