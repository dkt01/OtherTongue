// npm run review:apply -- <export file> [--patch] [--write]
// Prints a proposed fill of the batch files that a portal export names. It changes them only with
// --write, and only the human runs that (ADR-0008 Amendment 2, rule P7).
import { existsSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { files as jsonFiles, read as readJson, safePath, textGroup } from '../audio/tool.ts';
import type { Entry } from '../audio/tool.ts';
import { sha256 } from '../hash.ts';
import { localDate, planAudioSet, type AudioExportSet, type AudioPlan } from './apply-audio.ts';
import {
  isAudioSet,
  planSet,
  readExport,
  tableCell,
  type ExportSet,
  type ReviewExport,
  type SetPlan,
} from './apply.ts';
import { fillAnswers, unifiedPatch } from './batch.ts';
import { git } from './git.ts';
import { repoRoot } from './map.ts';

const USAGE = 'Usage: npm run review:apply -- <export file> [--patch] [--write]';
const SCHEMAS = join(repoRoot, 'content/schema/review/v1');

/** Is the file in a git work tree (this one, another clone or a worktree)? */
function inGitWorkTree(file: string): boolean {
  // Both paths: a link in a work tree can point outside, and the other way round.
  return [resolve(file), realpathSync(file)].some((start) => {
    for (let dir = dirname(start); ; dir = dirname(dir)) {
      if (existsSync(join(dir, '.git'))) return true;
      if (dirname(dir) === dir) return false;
    }
  });
}

/** The same bytes as the set read, also in a checkout with CRLF line ends. */
const isSource = (text: string, hash: string) =>
  sha256(text) === hash || sha256(text.replaceAll('\r\n', '\n')) === hash;

/** The batch file of the set: the text now when it did not change, else from git. */
function sourceText(root: string, set: ExportSet | AudioExportSet, current: string): string | null {
  if (isSource(current, set.source.sha256)) return current;
  const bytes = git(root, 'show', `${set.source.commit}:${set.source.path}`);
  return bytes !== null && sha256(bytes) === set.source.sha256 ? bytes.toString('utf8') : null;
}

type Planned = { file: string; warnings: string[] } & (
  | { audio: false; set: ExportSet; plan: SetPlan }
  | { audio: true; set: AudioExportSet; plan: AudioPlan }
);

/** The text group of the entry of each master, as `--record` finds it. */
function audioGroups(root: string, language: string): (master: string) => string {
  const content = join(root, 'content');
  const dir = join(content, 'audio', language, 'entries');
  safePath(content, dir);
  const groups = new Map(
    jsonFiles(dir).map((path) => {
      const entry = readJson<Entry>(path);
      return [entry.master.sha256, textGroup(String(entry.recipe.text))];
    }),
  );
  return (master) => {
    const group = groups.get(master);
    if (group === undefined) throw new Error(`no audio entry has the master ${master}`);
    return group;
  };
}

function planAll(root: string, data: ReviewExport): Planned[] | { refusal: string } {
  const out: Planned[] = [];
  for (const set of data.sets) {
    const file = join(root, set.source.path);
    if (!existsSync(file))
      return { refusal: `the batch file ${set.source.path} is not in this checkout` };
    const current = readFileSync(file, 'utf8');
    const base = sourceText(root, set, current);
    const warnings: string[] = [];
    if (!isSource(current, set.source.sha256))
      warnings.push(
        'the batch file changed after the set was made (its SHA-256 differs). Each row is compared with the file of the set.',
      );
    if (base === null)
      warnings.push(
        `git cannot read the batch file of the set (commit ${set.source.commit}). No cell of this batch is filled. Run git fetch, then run again.`,
      );
    if (isAudioSet(set)) {
      const plan = planAudioSet(set, current, base, audioGroups(root, set.language));
      if ('refusal' in plan) return plan;
      out.push({ audio: true, set, plan, file, warnings });
    } else {
      const plan = planSet(set, current, base);
      if ('refusal' in plan) return plan;
      out.push({ audio: false, set, plan, file, warnings });
    }
  }
  return out;
}

function printList(title: string, items: string[]): void {
  if (items.length > 0) console.log(`\n${title}\n${items.map((i) => `  ${i}`).join('\n')}`);
}

function printAudio(set: AudioExportSet, plan: AudioPlan): void {
  if (plan.blocked !== undefined) {
    console.log(`NOTHING IS WRITTEN for this audio batch: ${plan.blocked}.`);
    return;
  }
  console.log(`Rows to fill: ${plan.fills.size} (correct sounds, natural, wrong sound, verdict)`);
  for (const [id, cells] of plan.fills) console.log(`  ${id}\t${cells.join(' | ')}`);
  printList(
    'CHECK THESE (read them twice):',
    plan.check.map((c) => `${c.rowId}: ${c.text}`),
  );
  printList('Rows with no answer in this export ("-" in each cell):', plan.noAnswer);
  console.log(
    `\nWhen the cells are in the file, record them with the date of the review set close:\n  npm run content:audio -- --language ${set.language} --record ${set.batch} --date ${localDate(set.closed_at)}`,
  );
}

function printReport(data: ReviewExport, planned: Planned[]): void {
  console.log(`Export: ${data.export_id} (made ${data.created_at})`);
  for (const p of planned) {
    const { set, plan, warnings } = p;
    console.log(`\nBatch: ${set.source.path} (reviewer ${plan.reviewer})`);
    for (const w of warnings) console.log(`WARNING: ${w}`);
    if (p.audio) {
      printAudio(p.set, p.plan);
      continue;
    }
    console.log(`Cells to fill: ${p.plan.fills.size}`);
    for (const [id, cell] of p.plan.fills) console.log(`  ${id}\t${tableCell(cell)}`);
    printList(
      'CHECK THESE (read them twice):',
      p.plan.check.map((c) => `${c.rowId} [${c.reviewer}]: ${tableCell(c.answer)}  [${c.reason}]`),
    );
    printList('Open rows with no answer in this export:', p.plan.noAnswer);
  }
}

/** Why --write must not run, or undefined when it may. */
function refuseWriteReason(root: string, planned: Planned[]): string | undefined {
  if (process.env['CLAUDECODE'])
    return '--write is for the human, not for an agent (ADR-0008 Amendment 2, rule P7).';
  for (const { set, plan } of planned) {
    if (plan.fills.size === 0) continue;
    const status = git(root, 'status', '--porcelain', '--', set.source.path);
    if (status === null || status.length > 0)
      return `${set.source.path} has uncommitted changes. Commit or stash them first.`;
  }
  return undefined;
}

function refused(reason: string): number {
  console.error(`Refused: ${reason}`);
  return 2;
}

const schema = (name: string) => JSON.parse(readFileSync(join(SCHEMAS, name), 'utf8')) as object;

function main(argv: string[]): number {
  const flags = argv.filter((a) => a.startsWith('--'));
  const files = argv.filter((a) => !a.startsWith('--'));
  const [exportFile] = files;
  if (
    exportFile === undefined ||
    files.length !== 1 ||
    flags.some((f) => f !== '--patch' && f !== '--write')
  ) {
    console.error(USAGE);
    return 2;
  }
  let text: string;
  try {
    if (inGitWorkTree(exportFile))
      return refused(
        'the export file is in a git work tree. It holds answer text: move it outside every repository (ADR-0008 Amendment 2, rule P7).',
      );
    text = readFileSync(exportFile, 'utf8');
  } catch (e) {
    console.error(`Cannot read the export file ${exportFile}: ${(e as Error).message}`);
    return 2;
  }
  const read = readExport(text, {
    set: schema('review-set.json'),
    export: schema('review-export.json'),
  });
  if ('refusal' in read) return refused(read.refusal);
  const root = git(process.cwd(), 'rev-parse', '--show-toplevel')?.toString('utf8').trim();
  if (!root) return refused('run the command in a checkout of the repository.');
  const planned = planAll(root, read.data);
  if ('refusal' in planned) return refused(planned.refusal);
  printReport(read.data, planned);

  const changes = planned.map((p) => {
    const lines = p.audio
      ? { before: p.plan.before, after: p.plan.after, eol: p.plan.eol }
      : {
          before: p.plan.batch.lines,
          after: fillAnswers(p.plan.batch, p.plan.fills),
          eol: p.plan.batch.eol,
        };
    return { ...p, ...lines };
  });
  if (flags.includes('--patch'))
    for (const c of changes)
      console.log(`\n${unifiedPatch(c.set.source.path, c.before, c.after, c.eol)}`);
  console.log(
    `\nThe export file holds answer text. Delete it when the answers PR merges, or 90 days after the export if the answers never merge. After the merge, run: docker exec <api container> /usr/local/bin/othertongue-api review export applied ${read.data.export_id} --date <merge date>`,
  );
  if (!flags.includes('--write')) {
    console.log('\nNothing was written. Use --patch to see a patch, or --write to fill the files.');
    return 0;
  }
  const refusal = refuseWriteReason(root, planned);
  if (refusal !== undefined) return refused(refusal);
  const filled = changes.filter((c) => c.plan.fills.size > 0);
  if (filled.length === 0) console.log('\nNothing to write.');
  for (const c of filled) {
    writeFileSync(c.file, c.after.join(c.eol), 'utf8');
    const what = c.audio ? 'row(s)' : 'answer(s)';
    console.log(
      `\nWrote ${c.plan.fills.size} ${what} into ${c.set.source.path}. Review with git diff.`,
    );
  }
  return 0;
}

process.exitCode = main(process.argv.slice(2));
