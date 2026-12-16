// Make the audio set file of one audio batch file (docs/specs/review-portal.md section 13.4;
// ADR-0019 sections 1 and 2). Pure: the command (set-cli.ts) reads git and the files.
import { randomInt } from 'node:crypto';
import type { ValidateFunction } from 'ajv';
import { parseBatch as parseAudioBatch, splitBatch, type AudioRow } from '../audio/batch.ts';
import { listeningOrder } from '../audio/bundle.ts';
import { holdersOf } from '../audio/holders.ts';
import { textGroup, type Entry } from '../audio/tool.ts';
import { parseBatch as checkBatch } from '../batches.ts';
import type { Example, Lexeme, Loaded } from '../records.ts';
import { newAjv } from '../schemas.ts';

/** The one rendition profile is WebM (ADR-0017 section 2, rule 3). */
const EXTENSION = 'webm';
/** The first cell of an audio batch row that holds an answer. */
const FIRST_ANSWER_CELL = 5;

export interface AudioSetInput {
  /** Path from the repository root. */
  path: string;
  /** The text of the file at `commit`. */
  text: string;
  sha256: string;
  /** The last commit that changed the file. */
  commit: string;
  /** The audio entries of every language. */
  entries: Entry[];
  lexemes: Lexeme[];
  examples: Example[];
  /** The parsed `content/schema/review/v1/review-set.json`, which holds shared definitions. */
  setSchema: object;
  /** The parsed `content/schema/review/v1/review-audio-set.json`. */
  schema: object;
  /** Returns an integer from 0 to n - 1. Tests replace it. */
  random?: (n: number) => number;
}

export interface AudioClip {
  row_id: string;
  position: number;
  group: number | null;
  text: string;
  rendition_sha256: string;
  extension: typeof EXTENSION;
}

export interface AudioSet {
  format: 'othertongue-review-audio-set';
  version: 1;
  language: string;
  batch: string;
  batch_number: string;
  reviewer: string;
  source: { path: string; sha256: string; commit: string };
  bars: { correct_sounds: number; natural: number };
  clips: AudioClip[];
}

export type AudioSetResult = { set: AudioSet } | { refusal: string };

interface Clip {
  row: AudioRow;
  entry: Entry;
  language: string;
  text: string;
}

const nfc = (s: string) => s.normalize('NFC');
/** The text group of a script (ADR-0009 section 4, rule 1), in one normal form. */
const groupOfText = (text: string) => textGroup(nfc(text));

/** The audio entry of each row, or why the rows cannot make one set. */
function clipsOf(rows: AudioRow[], entries: Entry[]): { clips: Clip[] } | { refusal: string } {
  const byMaster = new Map<string, Entry[]>();
  for (const e of entries)
    byMaster.set(e.master.sha256, [...(byMaster.get(e.master.sha256) ?? []), e]);
  const clips: Clip[] = [];
  for (const row of rows) {
    const [entry, second] = byMaster.get(row.master) ?? [];
    if (!entry) return { refusal: `row ${row.id}: no audio entry has the master of the row` };
    if (second)
      return { refusal: `row ${row.id}: more than one audio entry has the master of the row` };
    if (!entry.renditions.some((r) => r.sha256 === row.rendition))
      return { refusal: `row ${row.id}: its audio entry does not list the rendition of the row` };
    const language = String(entry.recipe.language_id);
    const first = clips[0];
    if (first && first.language !== language)
      return {
        refusal: `row ${row.id}: its audio entry has the language ${language}, but row ${first.row.id} has ${first.language}`,
      };
    clips.push({ row, entry, language, text: nfc(String(entry.recipe.text)) });
  }
  return { clips };
}

/** The load rules of spec section 13.4 that the batch parser does not check. */
function loadRuleProblem(clips: Clip[]): string | undefined {
  const groups = new Map<string, Clip[]>();
  const renditions = new Map<string, Clip>();
  for (const clip of clips) {
    const { row } = clip;
    if (row.choices === 'pick / reject') {
      const key = groupOfText(clip.text);
      groups.set(key, [...(groups.get(key) ?? []), clip]);
    }
    const first = renditions.get(row.rendition);
    if (first && first.row.repeat !== row.id)
      return `row ${row.id}: it has the rendition of row ${first.row.id}, and the two are not a repeat pair`;
    renditions.set(row.rendition, clip);
  }
  const alone = [...groups.values()].find((members) => members.length < 2);
  if (alone)
    return `row ${alone[0]!.row.id}: it is the only "pick / reject" row of its text, and a group needs two clips`;
  return undefined;
}

/**
 * ADR-0019 section 1, rule 2: no vulgar audio. A clip is vulgar when its text group is the one of
 * a vulgar holder, or when a vulgar holder lists its key, also with other text.
 */
function vulgarProblem(input: AudioSetInput, clips: Clip[]): string | undefined {
  const loaded = <T extends Lexeme | Example>(records: T[]): Loaded<T>[] =>
    records.map((rec) => ({ file: '', rec }));
  const lexemes = loaded(input.lexemes);
  const holders = holdersOf({
    lexemes,
    examples: loaded(input.examples),
    lexemeById: new Map(lexemes.map((l) => [l.rec.id, l])),
  }).filter((h) => h.register === 'vulgar');
  for (const { row, entry, language, text } of clips) {
    const group = groupOfText(text);
    const holder = holders.find(
      (h) =>
        h.audio.includes(entry.id) || (h.language === language && groupOfText(h.script) === group),
    );
    if (holder)
      return `row ${row.id}: its clip belongs to ${holder.id}, which has the register vulgar (ADR-0019 section 1, rule 2)`;
  }
  return undefined;
}

/** The clips in a random listening order, with a number for each group of alternatives. */
function ordered(clips: Clip[], random: (n: number) => number): AudioClip[] {
  const order = listeningOrder(
    clips.map((clip) => ({
      id: clip.row.id,
      repeat: clip.row.repeat,
      clip: { choices: clip.row.choices, group: groupOfText(clip.text) },
      source: clip,
    })),
    random,
  );
  const numbers = new Map<string, number>();
  return order.map(({ clip, source }, i) => {
    let group: number | null = null;
    if (clip.choices === 'pick / reject') {
      group = numbers.get(clip.group) ?? numbers.size + 1;
      numbers.set(clip.group, group);
    }
    return {
      row_id: source.row.id,
      position: i + 1,
      group,
      text: source.text,
      rendition_sha256: source.row.rendition,
      extension: EXTENSION,
    };
  });
}

/** One compiled validator for each schema object, so that many sets do not compile it again. */
const validators = new WeakMap<object, ValidateFunction>();

function validatorOf({ setSchema, schema }: AudioSetInput): ValidateFunction {
  let validate = validators.get(schema);
  if (!validate) {
    validate = newAjv().addSchema(setSchema).compile(schema);
    validators.set(schema, validate);
  }
  return validate;
}

function schemaProblems(input: AudioSetInput, set: AudioSet): string[] {
  const validate = validatorOf(input);
  const data: unknown = set; // Ajv's type guard would else narrow `set` to never.
  if (validate(data)) return [];
  return (validate.errors ?? []).map((e) => {
    const index = /^\/clips\/(\d+)/.exec(e.instancePath)?.[1];
    const row = index === undefined ? '' : ` (row ${set.clips[Number(index)]?.row_id})`;
    return `${e.instancePath || '/'}${row}: ${e.message}`;
  });
}

/** The open rows of the batch file, or why the file cannot make a set (spec section 3.5). */
function openRows(name: string, input: AudioSetInput) {
  const { problems } = checkBatch(name, input.path, input.text);
  if (problems.length > 0)
    return {
      refusal: `the batch file fails the checks (npm run content:validate):\n${problems.map((p) => `  ${p.field}: ${p.problem}`).join('\n')}`,
    };
  // Before the parser, which would report a mix of open and answered rows with no row ID.
  const { rows } = splitBatch(input.text);
  const filled = rows.filter((cells) => cells.slice(FIRST_ANSWER_CELL).some((c) => c !== ''));
  if (rows.length > 0 && filled.length === rows.length)
    return { refusal: 'the batch file has no open row' };
  if (filled.length > 0) return { refusal: `row ${filled[0]![0]} has a filled answer cell` };
  try {
    // The text group of a master matters only for answered rows, and there are none.
    return parseAudioBatch(input.text, () => '');
  } catch (error) {
    return { refusal: `the batch file fails the checks: ${(error as Error).message}` };
  }
}

/** Make the audio set of a committed audio batch file, or say why not. */
export function buildAudioSet(input: AudioSetInput): AudioSetResult {
  const name = input.path.replace(/^.*\//, '').replace(/\.md$/, '');
  const batch = openRows(name, input);
  if ('refusal' in batch) return batch;
  const found = clipsOf(batch.rows, input.entries);
  if ('refusal' in found) return found;
  const { clips } = found;
  const problem = loadRuleProblem(clips) ?? vulgarProblem(input, clips);
  if (problem !== undefined) return { refusal: problem };

  const set: AudioSet = {
    format: 'othertongue-review-audio-set',
    version: 1,
    language: clips[0]!.language,
    batch: name,
    batch_number: batch.batch,
    reviewer: batch.reviewer,
    source: { path: input.path, sha256: input.sha256, commit: input.commit },
    bars: { correct_sounds: batch.bars.correct, natural: batch.bars.natural },
    clips: ordered(clips, input.random ?? ((n) => randomInt(n))),
  };
  const problems = schemaProblems(input, set);
  if (problems.length > 0)
    return { refusal: `the set fails its schema:\n${problems.map((p) => `  ${p}`).join('\n')}` };
  return { set };
}
