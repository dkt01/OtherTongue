import { lessonStates } from '../lesson-states.ts';
import type { ClipStatus } from '../lesson-states.ts';
import { sha256 } from '../hash.ts';
import type { Corpus, Verification } from '../records.ts';
import {
  ITEM_ID,
  MAX_PACK_BYTES,
  MIN_APP_VERSION,
  PACK_ATTRIBUTION,
  PACK_LICENSE,
  PACK_SCHEMA_VERSION,
} from './format.ts';
import type {
  Pack,
  PackAlias,
  PackExample,
  PackFileEntry,
  PackForm,
  PackItem,
  PackKinRule,
  PackLexeme,
  PackManifest,
  PackMode,
  PackRecord,
  ShippedState,
} from './format.ts';

/**
 * The source fields that go into a pack, for each record type. Everything else stays out, so a new
 * source field does not ship by accident. A test checks that each schema field is in `SHIPPED` or
 * in `NOT_SHIPPED`. `audio` joins `SHIPPED` when the pack gets audio files.
 */
export const SHIPPED = {
  lexeme: [
    'script',
    'romanization_iso15919',
    'romanization_casual',
    'search_spellings',
    'accepted_spellings',
    'gloss_en',
    'part_of_speech',
    'akshara_kind',
    'register',
    'regions',
    'region_notes',
    'tts_text',
    'tags',
    'forms',
    'examples',
    'synonyms',
  ] satisfies (keyof PackLexeme)[],
  form: [
    'id',
    'kind',
    'features',
    'script',
    'romanization_iso15919',
    'romanization_casual',
    'search_spellings',
    'accepted_spellings',
    'gloss_en',
    'register',
    'regions',
    'region_notes',
    'tts_text',
  ] satisfies (keyof PackForm)[],
  example: [
    'script',
    'romanization_iso15919',
    'romanization_casual',
    'translation_en',
    'literal_en',
    'register',
    'regions',
    'region_notes',
    'tts_text',
    'tags',
  ] satisfies (keyof PackExample)[],
  'kin-rule': ['paths', 'speaker', 'rel_age_to_speaker', 'terms'] satisfies (keyof PackKinRule)[],
};

/** Source fields that the pack drops, or writes in another shape (`id`, `type`, `verification`). */
export const NOT_SHIPPED = [
  'schema_version',
  'type',
  'id',
  'language',
  'audio',
  'sources',
  'questions',
  'note',
  'superseded_by',
  'verification',
  'revision',
  'candidates',
  'basis',
] as const;

/** A file that ships next to the pack file (audio or font). */
export interface PackAsset {
  path: string;
  bytes: Uint8Array;
}

export interface BuildPackOptions {
  corpus: Corpus;
  language: string;
  version: number;
  assets?: PackAsset[];
  mode?: PackMode;
  clipStatus?: ClipStatus;
  lessonOverrides?: string[];
  checkAudio?: boolean;
}

export interface BuiltPack {
  pack: Pack;
  manifest: PackManifest;
  packBytes: Buffer;
  manifestBytes: Buffer;
  assets: PackAsset[];
  /** Hash of everything that ships, except the version. `content/pack-version.json` records it. */
  contentSha256: string;
  leftOut: LeftOut[];
}

/** A record that did not ship, and why. */
export interface LeftOut {
  id: string;
  reason: 'draft' | 'kin-term-not-shipped' | 'alias-target-not-shipped';
}

/** A pack that cannot be built from this input. */
export class PackError extends Error {}

/** Code unit order. `localeCompare` depends on the machine, so it would break equal builds. */
const compare = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

function pick(source: object, fields: readonly string[]): Record<string, unknown> {
  const from = source as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const f of fields) if (from[f] !== undefined) out[f] = from[f];
  return out;
}

function shippedState(v: Verification): ShippedState | null {
  return v.state === 'agent-checked' || v.state === 'native-verified' ? v.state : null;
}

/** The ID of an item and the IDs of its forms. */
export function idsOf(item: PackItem): string[] {
  const forms = item.type === 'lexeme' ? (item.forms ?? []) : [];
  return [item.id, ...forms.map((f) => f.id)];
}

function buildItems(corpus: Corpus, language: string): { items: PackItem[]; leftOut: LeftOut[] } {
  const records: PackRecord[] = [];
  const aliases: PackAlias[] = [];
  const leftOut: LeftOut[] = [];
  const mine = <T extends { rec: { language: string } }>(list: T[]): T[] =>
    list.filter((x) => x.rec.language === language);

  const lexemes = mine(corpus.lexemes).map((x) => x.rec);
  const examples = mine(corpus.examples).map((x) => x.rec);
  const kinRules = mine(corpus.kinRules).map((x) => x.rec);

  const live = <T extends { superseded_by?: string; verification: Verification }>(r: T): boolean =>
    r.superseded_by === undefined && shippedState(r.verification) !== null;
  const lexemeIds = new Set(lexemes.filter(live).map((r) => r.id));
  const exampleIds = new Set(examples.filter(live).map((r) => r.id));

  /** Keep a retired ID for later. Returns true if the item is retired. */
  const retired = (from: { id: string; superseded_by?: string }): boolean => {
    if (from.superseded_by === undefined) return false;
    aliases.push({ id: from.id, type: 'alias', superseded_by: from.superseded_by });
    return true;
  };

  const add = (
    type: PackRecord['type'],
    id: string,
    verification: Verification,
    fields: Record<string, unknown>,
  ): void => {
    const state = shippedState(verification);
    if (state === null) leftOut.push({ id, reason: 'draft' });
    // The schema check has passed, and `SHIPPED` is typed by the pack types.
    else records.push({ id, type, verification: state, ...fields } as PackRecord);
  };

  for (const r of lexemes) {
    const forms = r.forms?.filter((f) => !retired(f));
    if (retired(r)) continue;
    const fields = pick(r, SHIPPED.lexeme);
    if (forms !== undefined) fields.forms = forms.map((f) => pick(f, SHIPPED.form));
    // A link to an item that does not ship would point at nothing in the app.
    if (r.examples !== undefined) fields.examples = r.examples.filter((e) => exampleIds.has(e));
    if (r.synonyms !== undefined) fields.synonyms = r.synonyms.filter((s) => lexemeIds.has(s));
    add('lexeme', r.id, r.verification, fields);
  }

  for (const r of examples) {
    if (!retired(r)) add('example', r.id, r.verification, pick(r, SHIPPED.example));
  }

  for (const r of kinRules) {
    if (retired(r)) continue;
    // A kin rule with a term removed would say something else, so the whole rule waits.
    const complete = r.terms.length > 0 && r.terms.every((t) => lexemeIds.has(t.id));
    if (!complete && shippedState(r.verification) !== null) {
      leftOut.push({ id: r.id, reason: 'kin-term-not-shipped' });
    } else add('kin-rule', r.id, r.verification, pick(r, SHIPPED['kin-rule']));
  }

  const present = new Set(records.flatMap(idsOf));
  const items: PackItem[] = [...records];
  for (const alias of aliases) {
    if (present.has(alias.superseded_by)) items.push(alias);
    else leftOut.push({ id: alias.id, reason: 'alias-target-not-shipped' });
  }

  for (const id of items.flatMap(idsOf)) {
    if (!ITEM_ID.test(id)) throw new PackError(`item ID "${id}" does not match ${ITEM_ID.source}`);
  }
  items.sort((a, b) => compare(a.id, b.id));
  leftOut.sort((a, b) => compare(a.id, b.id));
  return { items, leftOut };
}

/** Lower-case path segments, so that a path cannot leave the folder of the pack version. */
const ASSET_PATH = /^[a-z0-9][a-z0-9._-]*(\/[a-z0-9][a-z0-9._-]*)*$/;

function fileList(assets: PackAsset[]): PackFileEntry[] {
  const seen = new Set<string>(['pack.json']);
  return assets.map(({ path, bytes }) => {
    if (!ASSET_PATH.test(path)) throw new PackError(`bad file path: "${path}"`);
    if (seen.has(path)) throw new PackError(`file path used twice: "${path}"`);
    seen.add(path);
    return { path, byteLength: bytes.byteLength, sha256: sha256(bytes) };
  });
}

/**
 * Build the pack and the manifest of one language. The result depends only on the input: no clock,
 * no locale and no file order.
 */
export function buildPack({
  corpus,
  language,
  version,
  assets = [],
  mode = 'strict',
  clipStatus,
  lessonOverrides = [],
  checkAudio = true,
}: BuildPackOptions): BuiltPack {
  if (!Number.isSafeInteger(version) || version < 1) {
    throw new PackError(`pack version must be a positive integer, not ${version}`);
  }
  const packId = `${language}-core`;
  const { items, leftOut } = buildItems(corpus, language);
  const states = new Map(lessonStates(corpus, clipStatus).map((state) => [state.id, state]));
  const lessons = corpus.lessons
    .filter(
      ({ rec }) =>
        rec.language === language &&
        states.get(rec.id)?.[mode] !== undefined &&
        states.get(rec.id)?.[mode] !== 'left out',
    )
    .map(({ rec }) => ({
      id: rec.id,
      title_en: rec.title_en,
      strand: rec.strand,
      new_items: rec.new_items,
      steps: rec.steps,
      draft: states.get(rec.id)?.[mode] === 'draft',
    }))
    .sort((a, b) => compare(a.id, b.id));
  const lessonIds = new Set(lessons.map((lesson) => lesson.id));
  const units = corpus.units
    .filter(({ rec }) => rec.language === language)
    .map(({ rec }) => ({
      id: rec.id,
      title_en: rec.title_en,
      lessons: rec.lessons.filter((id) => lessonIds.has(id)),
    }))
    .filter((unit) => unit.lessons.length > 0)
    .sort((a, b) => compare(a.id, b.id));
  const unitIds = new Set(units.map((unit) => unit.id));
  const tracks = corpus.tracks
    .filter(({ rec }) => rec.language === language)
    .map(({ rec }) => ({
      id: rec.id,
      title_en: rec.title_en,
      units: rec.units.filter((id) => unitIds.has(id)),
    }))
    .sort((a, b) => compare(a.id, b.id));
  const noteIds = new Set(
    lessons.flatMap((lesson) =>
      lesson.steps.flatMap((step) => (step.kind === 'note' ? [step.note] : [])),
    ),
  );
  const notes = corpus.notes
    .filter(({ rec }) => rec.language === language && noteIds.has(rec.id))
    .map(({ rec }) => ({ id: rec.id, text_en: rec.text_en, items: rec.items }))
    .sort((a, b) => compare(a.id, b.id));
  // The pack has no audio manifest reader yet. Strict mode must not ship a quiz
  // that needs audio until the build can prove that its clips ship.
  if (
    mode === 'strict' &&
    checkAudio &&
    lessons.some((lesson) =>
      lesson.steps.some((step) => {
        if (step.kind !== 'quiz') return false;
        const quiz = step.quiz;
        return (
          quiz.type === 'listening' ||
          (quiz.type === 'recognition' && (quiz.prompt === 'audio' || quiz.answer === 'audio')) ||
          (quiz.type === 'recall' && quiz.prompt === 'audio') ||
          (quiz.type === 'matching' && (quiz.left === 'audio' || quiz.right === 'audio'))
        );
      }),
    )
  )
    throw new PackError('strict pack cannot include an audio quiz without shipped clips');
  if (mode === 'strict' && lessons.some((lesson) => lesson.draft))
    throw new PackError('strict pack contains a draft lesson');
  const pack: Pack = {
    schemaVersion: PACK_SCHEMA_VERSION,
    packId,
    version,
    language,
    license: PACK_LICENSE,
    attribution: PACK_ATTRIBUTION,
    items,
    tracks,
    units,
    lessons,
    notes,
  };
  // JSON.stringify writes Telugu characters as they are. Do not normalize the text here.
  const packBytes = Buffer.from(JSON.stringify(pack), 'utf8');
  if (packBytes.byteLength >= MAX_PACK_BYTES) {
    throw new PackError(
      `pack "${packId}" is ${packBytes.byteLength} bytes; it must be below ${MAX_PACK_BYTES} (2 MiB). Split the pack (ADR-0002 "Content packs" item 16).`,
    );
  }
  const sorted = [...assets].sort((a, b) => compare(a.path, b.path));
  const files = fileList(sorted);
  const contentSha256 = sha256(
    JSON.stringify({
      ...pack,
      mode,
      version: undefined,
      minAppVersion: MIN_APP_VERSION,
      files,
    }),
  );
  const manifest: PackManifest = {
    mode,
    lessonIds: [...lessonIds].sort(compare),
    leftOutOverride: [...lessonOverrides].sort(compare),
    packId,
    version,
    byteLength: packBytes.byteLength,
    sha256: sha256(packBytes),
    itemCount: items.length,
    schemaVersion: PACK_SCHEMA_VERSION,
    minAppVersion: MIN_APP_VERSION,
    files,
  };
  const manifestBytes = Buffer.from(JSON.stringify(manifest), 'utf8');
  return { pack, manifest, packBytes, manifestBytes, assets: sorted, contentSha256, leftOut };
}
