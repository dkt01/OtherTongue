import { readFileSync } from 'node:fs';
import { holdersOf } from '../audio/holders.ts';
import type { Manifest } from '../audio/manifest.ts';
import { lessonStates } from '../lesson-states.ts';
import { facetsByRef, lessonRefs } from '../lesson-model.ts';
import { clipStatusOf } from '../audio/check-status.ts';
import type { ClipStatus } from '../lesson-states.ts';
import { festivalStatus } from '../festivals.ts';
import { sha256 } from '../hash.ts';
import { clipsOf, CREDITS_PATH, creditsFile, entryCounts } from './audio.ts';
import type { AudioReport, NoAudio, PackClip } from './audio.ts';
import type { Corpus, Verification } from '../records.ts';
import {
  ITEM_ID,
  MAX_ASSET_BYTES,
  MAX_MANIFEST_BYTES,
  MAX_PACK_BYTES,
  MAX_PACK_FILES,
  MIN_APP_VERSION,
  PACK_ATTRIBUTION,
  PACK_LICENSE,
  PACK_SCHEMA_VERSION,
} from './format.ts';
import type {
  Pack,
  PackAlias,
  PackExample,
  PackFestival,
  PackFileEntry,
  PackForm,
  PackItem,
  PackKinRule,
  PackLesson,
  PackLexeme,
  PackManifest,
  PackMode,
  PackNote,
  PackRecord,
  PackTrack,
  PackUnit,
  ShippedState,
} from './format.ts';

/**
 * The source fields that go into a pack, for each record type. Everything else stays out, so a new
 * source field does not ship by accident. A test checks that each schema field is in `SHIPPED` or
 * in `NOT_SHIPPED`. The pack has its own `audio` field: the path of the clip that ships.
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
  track: ['title_en', 'units'] satisfies (keyof PackTrack)[],
  unit: ['title_en', 'lessons'] satisfies (keyof PackUnit)[],
  lesson: ['title_en', 'strand', 'new_items', 'steps'] satisfies (keyof PackLesson)[],
  note: ['text_en', 'items'] satisfies (keyof PackNote)[],
  // In the order of the pack row (festival spec section 5, rule 1). A date row ships without its
  // `sources`. The build adds `decoration` and `state`.
  festival: [
    'name_en',
    'name',
    'skin',
    'list_order',
    'summary_en',
    'when_en',
    'culture_note',
    'greetings',
    'notice_en',
    'look_en',
    'dates',
  ] satisfies (keyof PackFestival)[],
};

/** Source fields of a festival that the pack drops, next to `NOT_SHIPPED` (spec section 5, rule 1). */
export const FESTIVAL_NOT_SHIPPED = ['kind', 'yearly'] as const;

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
  /** Lexemes and examples ship their tags; notes do not. */
  'tags',
] as const;

/** A file that ships next to the pack file (audio or font). */
export interface PackAsset {
  path: string;
  bytes: Uint8Array;
  synthetic?: boolean;
  generator?: string;
}

/** The audio manifest, and the checked bytes of the clips by SHA-256. */
export interface PackAudio {
  manifest: Manifest;
  files: ReadonlyMap<string, Uint8Array>;
}

export interface BuildPackOptions {
  corpus: Corpus;
  language: string;
  version: number;
  assets?: PackAsset[];
  mode?: PackMode;
  audio?: PackAudio;
  /** Default: the status of the entry in `audio`, or no entry. */
  clipStatus?: ClipStatus;
  checkAudio?: boolean;
  /**
   * For a release check: also stop a strict pack on a dialogue line with no clip and above the
   * no-audio limit. Default: false, so that a lesson can be verified before its audio exists.
   */
  shipLimits?: boolean;
  /** The human accepts a strict pack above the no-audio limit (ADR-0006 D6 rule 4). */
  allowAudioGap?: boolean;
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
  /** The festivals that the pack leaves out. The pack build prints each ID. */
  festivalsLeftOut: FestivalLeftOut[];
  audio: AudioReport;
  /** Why a release check would stop this strict pack, when this build does not apply the limits. */
  releaseStop?: string;
}

/** A record that did not ship, and why. */
export interface LeftOut {
  id: string;
  reason: 'draft' | 'kin-term-not-shipped' | 'alias-target-not-shipped';
}

/** A festival that did not ship, with the records that keep it out (`draft`, or not in the pack). */
export interface FestivalLeftOut {
  id: string;
  because: string[];
}

/** A pack that cannot be built from this input. */
export class PackError extends Error {}

/** Code unit order. `localeCompare` depends on the machine, so it would break equal builds. */
export const compare = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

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

/** Every ID that a pack ships: items, forms, tracks, units, lessons and notes. */
export function shippedIdsOf(pack: Pack): string[] {
  const course = [...pack.tracks, ...pack.units, ...pack.lessons, ...pack.notes];
  return [...pack.items.flatMap(idsOf), ...course.map((record) => record.id)];
}

/** A strict pack never has a draft lesson (lesson spec section 7, "Modes" rule 4). */
export function assertNoDraft(mode: PackMode, lessons: Pick<PackLesson, 'id' | 'draft'>[]): void {
  const drafts = mode === 'strict' ? lessons.filter((lesson) => lesson.draft) : [];
  if (drafts.length > 0) {
    throw new PackError(
      `strict pack contains a draft lesson: ${drafts.map((l) => l.id).join(', ')}`,
    );
  }
}

/** ADR-0006 D6 rule 4: at most 1 in this many lesson items has no audio (5 %). */
export const NO_AUDIO_ONE_IN = 20;

/** True when the count is above the limit. Integer math, so exactly 5 % is not above it. */
export const aboveNoAudioLimit = ({ missing, total }: NoAudio): boolean =>
  missing * NO_AUDIO_ONE_IN > total;

/** The items of a pack that have an audio slot, and their forms: ID to clip path. */
export function audioSlots(items: PackItem[]) {
  const slots = new Map<string, { type: string; audio?: string; dictionary: boolean }>();
  for (const item of items) {
    if (item.type === 'example') {
      slots.set(item.id, { type: 'example', audio: item.audio, dictionary: true });
    } else if (item.type === 'lexeme') {
      // An akshara lexeme is not a dictionary entry (dictionary spec section 2, rule 2).
      const dictionary = item.part_of_speech !== 'akshara';
      for (const part of [item, ...(item.forms ?? [])]) {
        slots.set(part.id, { type: 'lexeme', audio: part.audio, dictionary });
      }
    }
  }
  return slots;
}

function countNoAudio(list: { audio?: string }[]): NoAudio {
  return { total: list.length, missing: list.filter((slot) => slot.audio === undefined).length };
}

/** The items and forms of the pack that kept lessons use, in ID order. */
export function lessonSlots(
  corpus: Corpus,
  slots: ReturnType<typeof audioSlots>,
  lessons: PackLesson[],
) {
  const used = new Set(lessons.flatMap((lesson) => [...lessonRefs(corpus, lesson)]));
  return [...used].sort(compare).flatMap((id) => {
    const slot = slots.get(id);
    return slot === undefined ? [] : [{ id, ...slot }];
  });
}

/** A strict pack stops on an audio quiz with no clip. */
function assertQuizAudio(slots: ReturnType<typeof audioSlots>, lessons: PackLesson[]): void {
  const steps = lessons.flatMap((lesson) =>
    lesson.steps.flatMap((step, i) => {
      const silent =
        step.kind === 'quiz' &&
        facetsByRef(step.quiz).some(
          ({ ref, facets }) => facets.includes('audio') && slots.get(ref)?.audio === undefined,
        );
      return silent ? [`${lesson.id} step ${i + 1}`] : [];
    }),
  );
  if (steps.length > 0) {
    throw new PackError(
      `strict pack cannot include an audio quiz without shipped clips: ${steps.join(', ')}`,
    );
  }
}

/**
 * The limits of a pack that ships: no dialogue line without a clip, and at most 5 % of lesson items
 * without one. A dialogue line is an example ref of a `present` step (ADR-0010 section 4).
 */
function assertShipLimits(
  inLessons: ReturnType<typeof lessonSlots>,
  lessons: PackLesson[],
  allowGap: boolean,
): void {
  const presented = new Set(
    lessons.flatMap((lesson) =>
      lesson.steps.flatMap((step) => (step.kind === 'present' ? step.items : [])),
    ),
  );
  const silent = inLessons.filter((slot) => slot.audio === undefined);
  const lines = silent.filter((slot) => slot.type === 'example' && presented.has(slot.id));
  if (lines.length > 0) {
    throw new PackError(
      `strict pack has a dialogue line with no audio: ${lines.map((s) => s.id).join(', ')}`,
    );
  }
  if (!allowGap && aboveNoAudioLimit({ missing: silent.length, total: inLessons.length })) {
    throw new PackError(
      `strict pack has ${silent.length} of ${inLessons.length} lesson items with no audio, above 5 %: ${silent.map((s) => s.id).join(', ')}`,
    );
  }
}

/** The IDs of the items and forms that a pack ships. An alias is not an item that a record can show. */
const liveIds = (items: PackItem[]): Set<string> =>
  new Set(items.filter((item) => item.type !== 'alias').flatMap(idsOf));

/**
 * The festivals of one language, in ID order (festival spec section 5). Both modes use the same
 * rules. `draft` records never ship: a festival with a `draft` record, note or name is left out,
 * and a `draft` greeting is removed from its festival.
 */
function buildFestivals(
  corpus: Corpus,
  language: string,
  items: PackItem[],
): { festivals: PackFestival[]; leftOut: FestivalLeftOut[] } {
  const itemIds = liveIds(items);
  const festivals: PackFestival[] = [];
  const leftOut: FestivalLeftOut[] = [];
  for (const { rec } of corpus.festivals) {
    if (rec.language !== language) continue;
    const status = festivalStatus(corpus, rec);
    // The name must be an item of this pack, or the row would point at nothing in the app.
    const because = [
      ...status.leftOutBy.map((record) => record.id),
      ...(status.leftOutBy.length === 0 && !itemIds.has(rec.name) ? [rec.name] : []),
    ];
    if (status.state === null || because.length > 0) {
      leftOut.push({ id: rec.id, because });
      continue;
    }
    const { name_en, name, skin, list_order, summary_en, when_en, culture_note } = rec;
    // The schema check has passed, and `SHIPPED.festival` is typed by the pack type. The keys are
    // in the order of the spec.
    festivals.push({
      id: rec.id,
      name_en,
      name,
      ...(skin === undefined ? {} : { skin }),
      ...(list_order === undefined ? {} : { list_order }),
      decoration: status.decoration,
      state: status.state,
      summary_en,
      when_en,
      culture_note,
      greetings: rec.greetings.filter((id) => itemIds.has(id)),
      ...(rec.notice_en === undefined ? {} : { notice_en: rec.notice_en }),
      ...(rec.look_en === undefined ? {} : { look_en: rec.look_en }),
      dates: rec.dates.map(({ start, end, certainty }) => ({ start, end, certainty })),
    });
  }
  festivals.sort((a, b) => compare(a.id, b.id));
  leftOut.sort((a, b) => compare(a.id, b.id));
  return { festivals, leftOut };
}

/**
 * The tracks, units, lessons and notes of one language. A lesson that the mode leaves out is also
 * removed from its unit, and an empty unit from its track. `festivalNotes` holds the culture notes
 * of the festivals that ship: the pack ships them too.
 */
function buildCourse(
  corpus: Corpus,
  language: string,
  items: PackItem[],
  mode: PackMode,
  clipStatus: ClipStatus | undefined,
  festivalNotes: readonly string[] = [],
): Pick<Pack, 'tracks' | 'units' | 'lessons' | 'notes'> {
  /** The shipped records of one course record type, in ID order. */
  const ship = <T extends { id: string }>(
    list: { rec: { id: string; language: string } }[],
    fields: readonly string[],
  ): T[] =>
    list
      .filter(({ rec }) => rec.language === language)
      // The schema check has passed, and `SHIPPED` is typed by the pack types.
      .map(({ rec }) => ({ id: rec.id, ...pick(rec, fields) }) as T)
      .sort((a, b) => compare(a.id, b.id));

  const states = new Map(lessonStates(corpus, clipStatus).map((s) => [s.id, s[mode]]));
  const lessons = ship<PackLesson>(corpus.lessons, SHIPPED.lesson).flatMap((lesson) => {
    const state = states.get(lesson.id);
    return state === undefined || state === 'left out'
      ? []
      : [{ ...lesson, draft: state === 'draft' }];
  });
  const lessonIds = new Set(lessons.map((lesson) => lesson.id));
  const units = ship<PackUnit>(corpus.units, SHIPPED.unit)
    .map((unit) => ({ ...unit, lessons: unit.lessons.filter((id) => lessonIds.has(id)) }))
    .filter((unit) => unit.lessons.length > 0);
  const unitIds = new Set(units.map((unit) => unit.id));
  const tracks = ship<PackTrack>(corpus.tracks, SHIPPED.track).map((track) => ({
    ...track,
    units: track.units.filter((id) => unitIds.has(id)),
  }));
  const noteIds = new Set([
    ...lessons.flatMap((lesson) =>
      lesson.steps.flatMap((step) => (step.kind === 'note' ? [step.note] : [])),
    ),
    ...festivalNotes,
  ]);
  const itemIds = liveIds(items);
  const notes = ship<PackNote>(corpus.notes, SHIPPED.note)
    .filter((note) => noteIds.has(note.id))
    .map((note) => ({ ...note, items: note.items.filter((id) => itemIds.has(id)) }));
  return { tracks, units, lessons, notes };
}

function buildItems(
  corpus: Corpus,
  language: string,
  clips: ReadonlyMap<string, PackClip> = new Map(),
): { items: PackItem[]; leftOut: LeftOut[] } {
  const clipPath = ({ audio }: { audio?: string[] }): { audio?: string } => {
    const clip = clips.get(audio?.[0] ?? '');
    return clip === undefined ? {} : { audio: clip.path };
  };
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
    const fields: Record<string, unknown> = { ...pick(r, SHIPPED.lexeme), ...clipPath(r) };
    if (forms !== undefined) {
      fields.forms = forms.map((f) => ({ ...pick(f, SHIPPED.form), ...clipPath(f) }));
    }
    // A link to an item that does not ship would point at nothing in the app.
    if (r.examples !== undefined) fields.examples = r.examples.filter((e) => exampleIds.has(e));
    if (r.synonyms !== undefined) fields.synonyms = r.synonyms.filter((s) => lexemeIds.has(s));
    add('lexeme', r.id, r.verification, fields);
  }

  for (const r of examples) {
    if (retired(r)) continue;
    add('example', r.id, r.verification, { ...pick(r, SHIPPED.example), ...clipPath(r) });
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
  return assets.map(({ path, bytes, synthetic, generator }) => {
    if (!ASSET_PATH.test(path)) throw new PackError(`bad file path: "${path}"`);
    if (seen.has(path)) throw new PackError(`file path used twice: "${path}"`);
    seen.add(path);
    return {
      path,
      byteLength: bytes.byteLength,
      sha256: sha256(bytes),
      ...(synthetic === undefined ? {} : { synthetic, generator }),
    };
  });
}

/** The app refuses a pack that passes one of these limits, so such a pack must not be built. */
function assertAssetLimits(packId: string, files: PackFileEntry[]): void {
  if (files.length > MAX_PACK_FILES) {
    throw new PackError(
      `pack "${packId}" has ${files.length} files; the app accepts at most ${MAX_PACK_FILES}`,
    );
  }
  const total = files.reduce((sum, file) => sum + file.byteLength, 0);
  if (total > MAX_ASSET_BYTES) {
    throw new PackError(
      `the files of pack "${packId}" are ${total} bytes; the app accepts at most ${MAX_ASSET_BYTES} (64 MiB)`,
    );
  }
}

/** The bytes of the manifest file. */
export function manifestBytesOf(manifest: PackManifest): Buffer {
  const bytes = Buffer.from(JSON.stringify(manifest), 'utf8');
  if (bytes.byteLength > MAX_MANIFEST_BYTES) {
    throw new PackError(
      `the manifest of pack "${manifest.packId}" is ${bytes.byteLength} bytes; the app accepts at most ${MAX_MANIFEST_BYTES} (2 MiB)`,
    );
  }
  return bytes;
}

/** The audio keys of the items and forms that the pack of one language ships. */
function audioKeys(corpus: Corpus, language: string): string[] {
  const shipped = new Set(buildItems(corpus, language).items.flatMap(idsOf));
  return holdersOf(corpus)
    .filter((h) => h.language === language && !h.retired && shipped.has(h.id))
    .flatMap((h) => h.audio);
}

/** The clips that the pack of this language ships, by key. The caller downloads their files. */
export function packClips(
  corpus: Corpus,
  language: string,
  manifest: Manifest,
): Map<string, PackClip> {
  try {
    return clipsOf(manifest, language, audioKeys(corpus, language));
  } catch (e) {
    throw new PackError((e as Error).message);
  }
}

/** One asset for each clip file, and the credits file if the pack has audio. */
function audioAssets(clips: ReadonlyMap<string, PackClip>, audio?: PackAudio): PackAsset[] {
  const byPath = new Map([...clips.values()].map((clip) => [clip.path, clip]));
  const assets = [...byPath.values()].map(({ path, sha256: hash, synthetic, generator }) => {
    const bytes = audio?.files.get(hash);
    if (bytes === undefined) throw new PackError(`no file for the clip ${path}`);
    return { path, bytes, synthetic, generator };
  });
  return assets.length > 0 ? [...assets, { path: CREDITS_PATH, bytes: creditsFile() }] : assets;
}

const LESSON_FONT_IDS = new Set(['ntr', 'timmana', 'suravaram', 'lakki-reddy', 'chathura']);
const LESSON_FONT_DIR = new URL('../../assets/lesson-fonts/', import.meta.url);

/** Include a font and its license once, based on the lessons that ship in this mode. */
function fontAssets(lessons: PackLesson[]): PackAsset[] {
  const ids = new Set<string>();
  for (const lesson of lessons) {
    for (const step of lesson.steps) {
      if (step.kind !== 'present') continue;
      for (const id of step.fonts ?? []) {
        if (!LESSON_FONT_IDS.has(id)) throw new PackError(`unknown lesson font: "${id}"`);
        ids.add(id);
      }
    }
  }

  return [...ids].flatMap((id) => {
    const font = `${id}.woff2`;
    const license = 'OFL.txt';
    return [font, license].map((file) => ({
      path: `fonts/${id}/${file.toLowerCase()}`,
      bytes: readFileSync(new URL(`${id}/${file}`, LESSON_FONT_DIR)),
    }));
  });
}

/**
 * Build the pack and the manifest of one language. The result depends only on the input and the
 * vendored font files: no clock, no locale and no file order.
 */
export function buildPack({
  corpus,
  language,
  version,
  assets = [],
  mode = 'strict',
  audio,
  clipStatus = audio && clipStatusOf(audio.manifest),
  checkAudio = true,
  allowAudioGap = false,
  shipLimits = false,
}: BuildPackOptions): BuiltPack {
  if (!Number.isSafeInteger(version) || version < 1) {
    throw new PackError(`pack version must be a positive integer, not ${version}`);
  }
  const packId = `${language}-core`;
  const clips = audio ? packClips(corpus, language, audio.manifest) : new Map<string, PackClip>();
  const { items, leftOut } = buildItems(corpus, language, clips);
  const festivals = buildFestivals(corpus, language, items);
  const course = buildCourse(
    corpus,
    language,
    items,
    mode,
    clipStatus,
    festivals.festivals.map((festival) => festival.culture_note),
  );
  const { lessons } = course;
  assertNoDraft(mode, lessons);
  const slots = audioSlots(items);
  const inLessons = lessonSlots(corpus, slots, lessons);
  const counts = {
    lesson: countNoAudio(inLessons),
    dictionary: countNoAudio([...slots.values()].filter((slot) => slot.dictionary)),
  };
  let releaseStop: string | undefined;
  if (mode === 'strict' && checkAudio) {
    assertQuizAudio(slots, lessons);
    try {
      assertShipLimits(inLessons, lessons, allowAudioGap);
    } catch (e) {
      if (shipLimits || !(e instanceof PackError)) throw e;
      releaseStop = e.message;
    }
  }
  const pack: Pack = {
    schemaVersion: PACK_SCHEMA_VERSION,
    packId,
    version,
    language,
    license: PACK_LICENSE,
    attribution: PACK_ATTRIBUTION,
    items,
    ...course,
    // No key for an empty list: a pack with no festival keeps the bytes that it had before.
    ...(festivals.festivals.length > 0 ? { festivals: festivals.festivals } : {}),
  };
  // JSON.stringify writes Telugu characters as they are. Do not normalize the text here.
  const packBytes = Buffer.from(JSON.stringify(pack), 'utf8');
  if (packBytes.byteLength >= MAX_PACK_BYTES) {
    throw new PackError(
      `pack "${packId}" is ${packBytes.byteLength} bytes; it must be below ${MAX_PACK_BYTES} (2 MiB). Split the pack (ADR-0002 "Content packs" item 16).`,
    );
  }
  const sorted = [...assets, ...audioAssets(clips, audio), ...fontAssets(lessons)].sort((a, b) =>
    compare(a.path, b.path),
  );
  const files = fileList(sorted);
  assertAssetLimits(packId, files);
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
    lessonIds: lessons.map((lesson) => lesson.id),
    // `recordOverrides` in release.ts fills this for a release.
    leftOutOverride: [],
    packId,
    version,
    byteLength: packBytes.byteLength,
    sha256: sha256(packBytes),
    itemCount: items.length,
    schemaVersion: PACK_SCHEMA_VERSION,
    minAppVersion: MIN_APP_VERSION,
    files,
  };
  const manifestBytes = manifestBytesOf(manifest);
  return {
    pack,
    manifest,
    packBytes,
    manifestBytes,
    assets: sorted,
    contentSha256,
    leftOut,
    festivalsLeftOut: festivals.leftOut,
    audio: { ...counts, ...entryCounts(audio?.manifest, language) },
    releaseStop,
  };
}
