import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readBase } from './base.ts';
import { checkBylineMove } from './bylines/check-move.ts';
import { readMoves } from './bylines/fix.ts';
import { loadBatches } from './batches.ts';
import { checkBatchFiles } from './check-batch-files.ts';
import { checkChanges } from './check-changes.ts';
import { checkOldAnswers, readHistory } from './history.ts';
import { readyItems } from './ready.ts';
import type { ReadyItem } from './ready.ts';
import { buildReport } from './verification-report.ts';
import type { VerificationReport } from './verification-report.ts';
import { checkIds } from './check-ids.ts';
import { checkKin } from './check-kin.ts';
import { checkQuestions } from './check-questions.ts';
import { checkRefs } from './check-refs.ts';
import { emptyRepairReport, findRepairs, listReferences } from './check-repair.ts';
import type { RepairReport } from './check-repair.ts';
import { checkSources, findQuoteKey } from './check-sources.ts';
import { checkText } from './check-text.ts';
import { checkVerification } from './check-verification.ts';
import type { ContentError } from './errors.ts';
import { discover, TYPE_FOLDERS } from './layout.ts';
import type { RecordFile } from './layout.ts';
import { loadSchemas, RECORD_SCHEMAS } from './schemas.ts';
import type { SchemaName } from './schemas.ts';
import { Report } from './report.ts';
import { summarize } from './summary.ts';
import type { Summary } from './summary.ts';
import type {
  Base,
  Corpus,
  Example,
  Festival,
  KinRule,
  Lesson,
  Lexeme,
  Loaded,
  Note,
  Role,
  Source,
  Track,
  Unit,
} from './records.ts';
import { checkAudio } from './audio/check-audio.ts';
import { clipStatusOf } from './audio/check-status.ts';
import type { Manifest } from './audio/manifest.ts';
import { checkAkshara } from './check-akshara.ts';
import { checkCourse } from './check-course.ts';
import { checkFestivals } from './check-festivals.ts';
import { buildFestivalReport } from './festival-report.ts';
import type { FestivalReport } from './festival-report.ts';
import { checkLessons } from './check-lessons.ts';
import { checkVowelLength } from './check-vowel-length.ts';
import { lessonStates } from './lesson-states.ts';
import type { ClipStatus, LessonState } from './lesson-states.ts';
import { readShippedIds } from './shipped-ids.ts';
import type { ShippedId } from './shipped-ids.ts';

export interface ValidateOptions {
  /** The `content/` folder. */
  root: string;
  /** Folder with the JSON Schema files. Default: `<root>/schema/v1`. */
  schemaDir?: string;
  /**
   * The status of the audio entry of a key. Default: the status in `content/audio`.
   */
  clipStatus?: ClipStatus;
  /** A git ref. With it, the rules that compare the content with that commit run too. */
  base?: string;
  /** The git working folder in which `base` is read. Default: `root`. */
  gitDir?: string;
  /**
   * The git working folder in which rule 4.8.7 of ADR-0009 looks for audio files outside `spikes/`.
   * Without it, that rule is skipped.
   */
  repoDir?: string;
  /** Publishers of the writer name move check. Default: the keys of `bylines/byline-moves.json`. */
  bylinePublishers?: string[];
  /** Folder of the schema migration scripts. Default: `packages/content-tools/migrations`. */
  migrationsDir?: string;
  /** Folder of the spec documents that question IDs name. Default: `docs/specs` of this repository. */
  specsDir?: string;
  /**
   * The day of the run, as `YYYY-MM-DD`. Default: the local date of this machine. Only the warning
   * for the festival dates of the next year reads it (festival spec section 4, rule 9).
   */
  today?: string;
}

export interface ValidateResult {
  errors: ContentError[];
  /** Problems that do not fail the run (ADR-0008 section 12, rules 3 and 7; section 7, B2-01). */
  warnings: ContentError[];
  filesChecked: number;
  summary: Summary;
  /** The records that passed the checks on each file. The pack build reads them. */
  corpus: Corpus;
  /** The state of each lesson in both pack modes (ADR-0012 section 1, rule 5). */
  lessons: LessonState[];
  /** The files of `content/audio` that passed their checks. */
  audio: Manifest;
  /** The commit of `base`, if the base rules ran. */
  baseCommit?: string;
  /** The repairs of duplicates in the change, for the verification report. Only with `base`. */
  repairs?: RepairReport;
  /** The verification report of the change. Only with `base`. It never adds an error. */
  verification?: VerificationReport;
  /**
   * The festival report. Only with `base`, and only if the change touches a festival record or a
   * record that a festival names (festival spec section 2, rule 6). It never adds an error.
   */
  festivalReport?: FestivalReport;
  /** The items that are ready for `native-verified`, sorted by ID. */
  ready: ReadyItem[];
}

const SPECS_DIR = fileURLToPath(new URL('../../../docs/specs', import.meta.url));

/** Find `\uXXXX` escapes of code points above U+007F in raw JSON text (ADR-0008 section 1, rule 3). */
export function findUnicodeEscapes(raw: string): string[] {
  const found: string[] = [];
  // Consume backslash pairs so that `\\u00e9` (an escaped backslash) is not a false hit.
  for (const m of raw.matchAll(/\\(?:u([0-9a-fA-F]{4})|[\s\S])/g)) {
    const hex = m[1];
    if (hex !== undefined && parseInt(hex, 16) > 0x7f) found.push(`\\u${hex}`);
  }
  return found;
}

function stem(rel: string): string {
  return (rel.split('/').pop() ?? rel).replace(/\.json$/, '');
}

function asRecord(v: unknown): Record<string, unknown> | null {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
    ? (v as Record<string, unknown>)
    : null;
}

function schemaFor(file: RecordFile, data: Record<string, unknown> | null): SchemaName {
  const known: readonly string[] = RECORD_SCHEMAS;
  if (file.folder === 'root') return stem(file.rel) as SchemaName;
  // `language.json` always uses the language schema. A record with another `type` in it is an error.
  if (file.folder === 'language') return 'language';
  // In a record folder, the record's own `type` picks the schema, so that the error names its
  // real problem. A wrong folder is reported separately below.
  if (data && typeof data.type === 'string' && known.includes(data.type)) {
    return data.type as SchemaName;
  }
  return TYPE_FOLDERS[file.folder] as SchemaName;
}

interface FileResult {
  file: RecordFile;
  id: string;
  rec: Record<string, unknown> | null;
  /** True when the file has no structural error. */
  clean: boolean;
}

/** Structural checks of one file (check 1, 2 and 11 and the `quote` key of check 8). */
function checkFile(
  file: RecordFile,
  schemas: ReturnType<typeof loadSchemas>,
  errors: ContentError[],
  versions: { file: string; id: string; version: unknown }[],
): FileResult {
  const before = errors.length;
  let id = stem(file.rel);
  const fail = (field: string, problem: string) =>
    errors.push({ file: file.rel, id, field, problem });
  const buf = readFileSync(file.abs);
  const raw = buf.toString('utf8');

  const hasBom = buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf;
  if (hasBom) fail('', 'file starts with a byte order mark; use UTF-8 without BOM');
  const escapes = findUnicodeEscapes(raw);
  if (escapes.length > 0) {
    fail(
      '',
      `contains ${escapes.length} escaped non-ASCII character(s) such as ${escapes[0]}; write the characters as they are`,
    );
  }

  let data: unknown;
  try {
    data = JSON.parse(hasBom ? raw.slice(1) : raw);
  } catch (e) {
    fail('', `invalid JSON: ${(e as Error).message}`);
    return { file, id, rec: null, clean: false };
  }
  const rec = asRecord(data);
  if (rec && typeof rec.id === 'string') id = rec.id;
  if (rec && 'schema_version' in rec)
    versions.push({ file: file.rel, id, version: rec.schema_version });

  const quote = findQuoteKey(data);
  for (const p of schemas.validate(schemaFor(file, rec), data)) {
    // A `quote` key gets its own message below (ADR-0007: the project writes every example).
    if (quote !== null && p.field === quote) continue;
    fail(p.field, p.problem);
  }
  if (quote !== null) {
    fail(
      quote,
      'no record has a "quote" key: the project writes every example sentence (ADR-0007)',
    );
  }

  // Layout checks that need the parsed record (ADR-0008 section 1, rules 2 and 6).
  if (rec && file.folder !== 'root') {
    if (file.folder === 'language') {
      if (typeof rec.language === 'string' && rec.language !== file.language) {
        fail('language', `must equal the folder name "${file.language}"`);
      }
      if (typeof rec.id === 'string' && rec.id !== file.language) {
        fail('id', `language record ID must equal the folder name "${file.language}"`);
      }
    } else {
      if (typeof rec.id === 'string' && rec.id !== stem(file.rel)) {
        fail('id', `must equal the file name "${stem(file.rel)}"`);
      }
      const want = TYPE_FOLDERS[file.folder];
      if (typeof rec.type === 'string' && rec.type !== want) {
        fail('type', `a file in ${file.folder}/ must have type "${want}"`);
      }
      if (typeof rec.language === 'string' && rec.language !== file.language) {
        fail('language', `must equal the folder name "${file.language}"`);
      }
    }
  }
  return { file, id, rec, clean: errors.length === before };
}

/** One schema version for all files (ADR-0008 section 13, rule 2). */
function checkVersions(
  versions: { file: string; id: string; version: unknown }[],
  errors: ContentError[],
): void {
  const counts = new Map<string, number>();
  for (const v of versions) {
    const k = JSON.stringify(v.version);
    counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  if (counts.size <= 1) return;
  const [common] =
    [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0] ?? [];
  for (const v of versions) {
    if (JSON.stringify(v.version) !== common) {
      errors.push({
        file: v.file,
        id: v.id,
        field: 'schema_version',
        problem: `mixed schema versions: this file has ${JSON.stringify(v.version)}, most files have ${common}`,
      });
    }
  }
}

/** Sort the clean files into a corpus for the cross-entry checks. */
function buildCorpus(results: FileResult[], batches: Corpus['batches']): Corpus {
  const corpus: Corpus = {
    lexemes: [],
    examples: [],
    kinRules: [],
    sources: [],
    languages: [],
    tracks: [],
    units: [],
    lessons: [],
    notes: [],
    festivals: [],
    shippedIds: new Set(),
    roles: [],
    tags: new Set(),
    byId: new Map(),
    lexemeById: new Map(),
    formOwner: new Map(),
    skippedIds: new Set(),
    batches,
  };
  for (const { file, id, rec, clean } of results) {
    if (!clean || rec === null) {
      corpus.skippedIds.add(id);
      continue;
    }
    const f = file.rel;
    if (file.folder === 'root') {
      if (Array.isArray(rec.reviewers)) corpus.roles.push(...(rec.reviewers as Role[]));
      if (Array.isArray(rec.tags)) {
        for (const t of rec.tags as { id: string }[]) corpus.tags.add(t.id);
      }
      continue;
    }
    const loaded = { file: f, rec } as unknown as Loaded<Base>;
    switch (rec.type) {
      case 'lexeme': {
        const lex = loaded as unknown as Loaded<Lexeme>;
        corpus.lexemes.push(lex);
        if (!corpus.lexemeById.has(lex.rec.id)) corpus.lexemeById.set(lex.rec.id, lex);
        for (const form of lex.rec.forms ?? []) {
          if (!corpus.formOwner.has(form.id)) corpus.formOwner.set(form.id, { form, lexeme: lex });
        }
        break;
      }
      case 'example':
        corpus.examples.push(loaded as unknown as Loaded<Example>);
        break;
      case 'kin-rule':
        corpus.kinRules.push(loaded as unknown as Loaded<KinRule>);
        break;
      case 'source':
        corpus.sources.push(loaded as unknown as Loaded<Source>);
        break;
      case 'track':
        corpus.tracks.push(loaded as unknown as Loaded<Track>);
        break;
      case 'unit':
        corpus.units.push(loaded as unknown as Loaded<Unit>);
        break;
      case 'lesson':
        corpus.lessons.push(loaded as unknown as Loaded<Lesson>);
        break;
      case 'note':
        corpus.notes.push(loaded as unknown as Loaded<Note>);
        break;
      case 'festival':
        corpus.festivals.push(loaded as unknown as Loaded<Festival>);
        break;
      case 'language':
        corpus.languages.push(loaded);
        continue;
    }
    if (!corpus.byId.has(loaded.rec.id)) corpus.byId.set(loaded.rec.id, loaded);
  }
  return corpus;
}

/** Throws if `base` is given and git cannot read it. */
export function validateContent(opts: ValidateOptions): ValidateResult {
  const base =
    opts.base === undefined ? undefined : readBase(opts.base, opts.root, opts.gitDir ?? opts.root);
  const schemas = loadSchemas(opts.schemaDir ?? join(opts.root, 'schema', 'v1'));
  const errors: ContentError[] = [];
  const { files, problems } = discover(opts.root);
  for (const p of problems) {
    errors.push({ file: p.rel, id: stem(p.rel), field: '', problem: p.problem });
  }

  const versions: { file: string; id: string; version: unknown }[] = [];
  const results = files.map((file) => checkFile(file, schemas, errors, versions));
  checkVersions(versions, errors);

  const { set, errors: batchErrors } = loadBatches(opts.root);
  errors.push(...batchErrors);

  // Cross-entry checks (ADR-0008 section 14, checks 3 to 8). Run on the files that passed.
  const corpus = buildCorpus(results, set);
  let shipped: ShippedId[] | null = null;
  try {
    shipped = readShippedIds(opts.root);
    corpus.shippedIds = new Set(shipped.map((entry) => entry.id));
    for (const id of corpus.shippedIds) {
      if (!corpus.byId.has(id) && !corpus.formOwner.has(id) && !corpus.skippedIds.has(id)) {
        errors.push({
          file: 'shipped-ids.json',
          id,
          field: 'id',
          problem: 'shipped ID has no record or form',
        });
      }
    }
  } catch (e) {
    errors.push({
      file: 'shipped-ids.json',
      id: 'shipped-ids.json',
      field: '',
      problem: (e as Error).message,
    });
  }
  const report = new Report();
  checkIds(corpus, report);
  checkRefs(corpus, report);
  checkText(corpus, report);
  checkKin(corpus, report);
  checkVerification(corpus, report);
  const specsDir = opts.specsDir ?? SPECS_DIR;
  checkQuestions(corpus, specsDir, report);
  checkSources(corpus, report);
  checkAkshara(corpus, report);
  checkCourse(corpus, report);
  checkLessons(corpus, report);
  checkFestivals(corpus, report, opts.today);
  const repairs = base && findRepairs(opts.root, set, base, specsDir, report);
  const changes =
    base && checkChanges(corpus, shipped, base, report, opts.migrationsDir, repairs?.renames);
  if (base) {
    checkBatchFiles(opts.root, set, base, report, repairs?.files);
    const publishers = opts.bylinePublishers ?? Object.keys(readMoves());
    checkBylineMove(corpus, base, report, publishers);
  }
  const audio = checkAudio({
    root: opts.root,
    corpus,
    batches: set,
    report,
    base,
    repoDir: opts.repoDir,
    repairs: repairs?.report,
  });
  // The vowel length check needs the clip states, so it comes after the audio checks.
  const clipStatus = opts.clipStatus ?? clipStatusOf(audio);
  checkVowelLength(corpus, report, clipStatus);
  if (repairs) listReferences(corpus, repairs.report);
  const history = base && readHistory(base.commit, opts.root, opts.gitDir ?? opts.root);
  if (history && changes) checkOldAnswers(history, changes, base, report, opts.migrationsDir);
  errors.push(...report.errors);

  const verification =
    base &&
    changes &&
    buildReport({
      root: opts.root,
      head: set,
      base,
      changes,
      headFiles: new Set(files.map((file) => file.rel)),
      anomalyWarnings: report.anomalies,
      repairs: repairs?.report ?? emptyRepairReport(),
      history,
      migrationsDir: opts.migrationsDir,
      unchecked: results.filter((r) => !r.clean && r.file.folder !== 'root').length,
    });
  const festivalReport =
    base &&
    changes &&
    buildFestivalReport({
      corpus,
      changes,
      base,
      headFiles: new Set(files.map((file) => file.rel)),
    });

  return {
    errors,
    warnings: report.warnings,
    filesChecked: files.length,
    summary: summarize(corpus),
    corpus,
    lessons: lessonStates(corpus, clipStatus),
    audio,
    baseCommit: base?.commit,
    repairs: repairs?.report,
    verification,
    festivalReport,
    ready: readyItems(corpus, new Set(errors.map((e) => e.file))),
  };
}
