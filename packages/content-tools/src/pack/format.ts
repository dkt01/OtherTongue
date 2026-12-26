import type { Step } from '../records.ts';

/**
 * The content pack format (ADR-0002 "Content packs"). The app reads these types.
 * `schemaVersion` is the version of this format, not of the source files (ADR-0008 section 13,
 * rule 6). Bump it when a change would break an installed app.
 */

export const PACK_SCHEMA_VERSION = 1;
/** The oldest app version that can read this format. */
export const MIN_APP_VERSION = '0.1.0';
/** A pack file must be smaller than this (ADR-0002 "Content packs" item 16). */
export const MAX_PACK_BYTES = 2 * 1024 * 1024;
/**
 * The limits of the manifest and of its file list. A pack can be this large, but not larger. The
 * app has the same numbers (`apps/web/src/lib/packs/limits.ts`, which says where they come from),
 * and a test compares them.
 */
export const MAX_MANIFEST_BYTES = 2 * 1024 * 1024;
export const MAX_PACK_FILES = 4096;
export const MAX_ASSET_BYTES = 64 * 1024 * 1024;
/** ADR-0002 "Content packs" item 15. */
export const ITEM_ID = /^[a-z0-9-]{1,64}$/;

export const PACK_LICENSE = 'CC-BY-SA-4.0';
/** The credit text of `content/NOTICE.md`. A test keeps the two equal. */
export const PACK_ATTRIBUTION =
  '"Other Tongue Telugu corpus" by the Other Tongue contributors, https://github.com/dkt01/OtherTongue, licensed under CC BY-SA 4.0 (https://creativecommons.org/licenses/by-sa/4.0/). Seed vocabulary by a native Telugu speaker. Review by native Telugu speakers, who are not named.';

/** `draft` items never ship (ADR-0008 section 10, "What ships"). */
export type ShippedState = 'agent-checked' | 'native-verified';

/** The app must accept an enum value that it does not know (ADR-0008 section 13, rule 7). */
export interface PackSpelling {
  /** The path of the clip, in `files`. Absent when no clip ships. */
  audio?: string;
  script: string;
  romanization_iso15919: string;
  romanization_casual: string[];
  search_spellings?: string[];
  accepted_spellings?: string[];
  regions?: string[];
  region_notes?: string | null;
  tts_text?: string | null;
}

export interface PackForm extends PackSpelling {
  id: string;
  kind: string;
  features?: Record<string, string>;
  gloss_en?: string[];
  register?: string;
}

interface PackRecordBase {
  id: string;
  verification: ShippedState;
}

export interface PackLexeme extends PackRecordBase, PackSpelling {
  type: 'lexeme';
  gloss_en: string[];
  part_of_speech: string;
  /** Only on a script item (ADR-0010 section 4). */
  akshara_kind?: string;
  register: string;
  tags?: string[];
  forms?: PackForm[];
  examples?: string[];
  synonyms?: string[];
}

export interface PackExample extends PackRecordBase, PackSpelling {
  type: 'example';
  translation_en: string;
  literal_en?: string;
  register: string;
  tags?: string[];
}

export interface PackKinRule extends PackRecordBase {
  type: 'kin-rule';
  paths: string[];
  speaker: string;
  rel_age_to_speaker: string;
  terms: { id: string; use: string }[];
}

export type PackRecord = PackLexeme | PackExample | PackKinRule;

/** A retired ID. The app maps old events to the new item (ADR-0008 section 2, rule 8). */
export interface PackAlias {
  id: string;
  type: 'alias';
  superseded_by: string;
}

export type PackItem = PackRecord | PackAlias;

export type PackMode = 'strict' | 'alpha';
export interface PackTrack {
  id: string;
  title_en: string;
  units: string[];
}
export interface PackUnit {
  id: string;
  title_en: string;
  lessons: string[];
}
export interface PackLesson {
  id: string;
  title_en: string;
  strand: 'speech' | 'script';
  new_items: string[];
  steps: Step[];
  draft: boolean;
}
export interface PackNote {
  id: string;
  text_en: string;
  items: string[];
}

/** One date row of a festival. The app ignores a row with a `certainty` that it does not know. */
export interface PackFestivalDate {
  start: string;
  end: string;
  certainty: string;
}

/**
 * A festival (festival spec section 5). The pack build makes `decoration` and `state`: the app
 * has no state logic of its own. A row of the kind `note-only` has no `skin`, `list_order`,
 * `notice_en` or `look_en`, and its `decoration` is `false`.
 */
export interface PackFestival {
  id: string;
  name_en: string;
  /** The ID of the lexeme that is the name. It is in `items`. */
  name: string;
  skin?: string;
  list_order?: number;
  decoration: boolean;
  state: ShippedState;
  summary_en: string;
  when_en: string;
  /** The ID of the culture note. It is in `notes`. */
  culture_note: string;
  /** Example IDs. Each one is in `items`. */
  greetings: string[];
  notice_en?: string;
  look_en?: string;
  dates: PackFestivalDate[];
}

export interface Pack {
  schemaVersion: number;
  packId: string;
  version: number;
  language: string;
  license: string;
  attribution: string;
  items: PackItem[];
  tracks: PackTrack[];
  units: PackUnit[];
  lessons: PackLesson[];
  notes: PackNote[];
  /**
   * Absent when no festival ships, so that a pack with no festival keeps its bytes. An app from
   * before this list ignores it (a test in `apps/web` runs the installer of the last release).
   */
  festivals?: PackFestival[];
}

export interface PackFileEntry {
  /** Relative to the folder of the pack version, with forward slashes. */
  path: string;
  byteLength: number;
  sha256: string;
  /** Only on an audio file (ADR-0006 D10 rule 3). */
  synthetic?: boolean;
  generator?: string;
}

export interface PackManifest {
  mode: PackMode;
  lessonIds: string[];
  leftOutOverride: string[];
  packId: string;
  version: number;
  byteLength: number;
  sha256: string;
  itemCount: number;
  schemaVersion: number;
  minAppVersion: string;
  files: PackFileEntry[];
}
