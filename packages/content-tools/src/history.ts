/**
 * The report items that need git history beyond the base commit (ADR-0008 section 10): the warning
 * of question H13 and, for a re-promotion, the last `native-verified` version of a record. "Before"
 * and "after" are positions on the first-parent history of the base.
 */
import { isDeepStrictEqual } from 'node:util';
import { git, parseJson, readBlobs, repoPath } from './base.ts';
import type { BaseTree } from './base.ts';
import { parseBatch } from './batches.ts';
import { isNewEvidence } from './check-added.ts';
import type { RecordChange } from './check-changes.ts';
import { reopenedText, verificationOf } from './check-states.ts';
import { migrateRecord } from './migrate.ts';
import type { Report } from './report.ts';

type Json = Record<string, unknown>;

/** A content file after one commit that changed it. */
interface Version {
  commit: string;
  /** The position of the commit on the first-parent history: 0 is the base. */
  age: number;
  /** Undefined if the commit deleted the file. */
  text: string | undefined;
}

export interface History {
  /** The versions of a file, newest first. `path` is relative to the content root. */
  versions(path: string): Version[];
}

/**
 * The first-parent history of the content folder `root` up to `commit`. Undefined in a shallow
 * checkout, where the history is not complete.
 *
 * Known gap (bead OtherTongue-i3w.63): the history is read by the current file path and row ID, so
 * it starts again at the commit that renames a record file or a row ID.
 */
export function readHistory(commit: string, root: string, cwd: string): History | undefined {
  const lines = (args: string[]) => git(cwd, args).toString('utf8').split('\n');
  if (lines(['rev-parse', '--is-shallow-repository'])[0] === 'true') return undefined;
  const prefix = repoPath(root, cwd) || '.';
  let ages: Map<string, number> | undefined;
  const cache = new Map<string, Version[]>();
  return {
    versions(path) {
      let found = cache.get(path);
      if (found) return found;
      ages ??= new Map(lines(['rev-list', '--first-parent', commit]).map((hash, i) => [hash, i]));
      const changes: { commit: string; oid: string }[] = [];
      let at = '';
      const log = ['log', '--first-parent', '--diff-merges=first-parent', '--no-renames'];
      const format = ['--raw', '--no-abbrev', '--format=%H'];
      for (const line of lines([...log, ...format, commit, '--', `${prefix}/${path}`])) {
        const raw = /^:\d+ \d+ [0-9a-f]+ ([0-9a-f]+) /.exec(line);
        if (raw) changes.push({ commit: at, oid: raw[1] as string });
        else if (line !== '') at = line;
      }
      // A deleted file has an object ID of zeros.
      const deleted = (oid: string) => /^0+$/.test(oid);
      const texts = readBlobs(
        changes.map((c) => c.oid).filter((oid) => !deleted(oid)),
        cwd,
      );
      let next = 0;
      found = changes.map(({ commit: hash, oid }) => {
        const age = ages?.get(hash);
        if (age === undefined) throw new Error(`commit ${hash} is not in the first-parent history`);
        return { commit: hash, age, text: deleted(oid) ? undefined : texts[next++] };
      });
      cache.set(path, found);
      return found;
    },
  };
}

/** The age of the commit since which `holds` is true without a break, up to the base. */
function since(versions: Version[], holds: (text: string) => boolean): number | undefined {
  let age: number | undefined;
  for (const version of versions) {
    if (version.text === undefined || !holds(version.text)) break;
    age = version.age;
  }
  return age;
}

/** The record of one version, in the schema version of the head. Undefined if it cannot be read. */
function recordOf(text: string, schema: unknown, migrationsDir?: string): Json | undefined {
  let data: unknown;
  try {
    data = parseJson(text);
  } catch {
    return undefined;
  }
  if (typeof data !== 'object' || data === null || Array.isArray(data)) return undefined;
  try {
    const migrated = migrateRecord(data as Json, schema, migrationsDir);
    return 'record' in migrated ? migrated.record : undefined;
  } catch {
    // These checks only warn. A script that fails on an old version does not fail the run.
    return undefined;
  }
}

/** The newest version of the record that was `native-verified`, or undefined if there is none. */
export function lastVerified(
  history: History,
  { file, rec }: RecordChange,
  migrationsDir?: string,
): { commit: string; record: Json } | undefined {
  for (const { commit, text } of history.versions(file)) {
    if (text === undefined) continue;
    const record = recordOf(text, rec.schema_version, migrationsDir);
    if (record && verificationOf(record).state === 'native-verified') return { commit, record };
  }
  return undefined;
}

/**
 * Question H13: warn when new evidence cites a row that was answered before a `reopened` item of
 * the base, for an aspect and target that the evidence covers. A `reopened` item that the change
 * adds is not in the base, so it does not count.
 */
export function checkOldAnswers(
  history: History,
  changes: RecordChange[],
  base: BaseTree,
  report: Report,
  migrationsDir?: string,
): void {
  for (const { file, rec, base: old } of changes) {
    const reopened = verificationOf(old).reopened ?? [];
    if (reopened.length === 0) continue;
    const isNew = isNewEvidence(old);
    rec.verification.evidence.forEach((e, i) => {
      if (!isNew(e) || !base.batches.files.get(e.batch)?.rows.get(e.item)?.answered) return;
      const covered = reopened.filter(
        (x) =>
          e.covers.includes(x.aspect) &&
          (!x.targets || x.targets.some((target) => e.targets?.includes(target))),
      );
      if (covered.length === 0) return;
      const rel = `review/${e.batch}.md`;
      const answered = since(
        history.versions(rel),
        (text) => parseBatch(e.batch, rel, text).file.rows.get(e.item)?.answered === true,
      );
      const later = covered.filter((item) => {
        const added = since(history.versions(file), (text) =>
          (verificationOf(recordOf(text, rec.schema_version, migrationsDir)).reopened ?? []).some(
            (candidate) => isDeepStrictEqual(candidate, item),
          ),
        );
        // A higher age is an older commit.
        return answered !== undefined && added !== undefined && answered > added;
      });
      if (later.length === 0) return;
      report.anomaly(
        file,
        rec.id,
        `verification.evidence[${i}]`,
        `the reviewer answered row ${e.item} of batch ${e.batch} before a change reopened ${later.map(reopenedText).join(' and ')}. Check that the old answer fits the current text (H13)`,
      );
    });
  }
}
