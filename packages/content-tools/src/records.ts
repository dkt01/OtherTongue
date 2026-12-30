/** Loose shapes of the content records, after the JSON Schema check has passed. */
import type { AksharaKind } from '@othertongue/lang-te/akshara';
import type { KinTerm, RelAge, Speaker } from '@othertongue/lang-te/kinship';

export interface Citation {
  source: string;
  locator?: string;
  supports?: string[];
}
export interface Evidence {
  batch: string;
  item: string;
  reviewer: string;
  covers: string[];
  targets?: string[];
  revision: number;
}
export interface Reopened {
  aspect: string;
  targets?: string[];
  revision: number;
}
export interface Verification {
  state: 'draft' | 'agent-checked' | 'native-verified';
  reviewer: string | null;
  promoted_by: string | null;
  evidence: Evidence[];
  reopened: Reopened[];
}
export interface Form {
  id: string;
  kind: string;
  script: string;
  romanization_iso15919: string;
  romanization_casual: string[];
  search_spellings?: string[];
  accepted_spellings?: string[];
  gloss_en?: string[];
  register?: string;
  regions?: string[];
  region_notes?: string | null;
  audio?: string[];
  tts_text?: string | null;
  superseded_by?: string;
}
export interface Base {
  type: string;
  id: string;
  language: string;
  superseded_by?: string;
}
export interface Lexeme extends Base {
  script: string;
  romanization_casual: string[];
  romanization_iso15919: string;
  search_spellings?: string[];
  accepted_spellings?: string[];
  part_of_speech: string;
  akshara_kind?: AksharaKind;
  gloss_en: string[];
  register: string;
  audio?: string[];
  forms?: Form[];
  regions?: string[];
  region_notes?: string | null;
  examples?: string[];
  synonyms?: string[];
  tts_text?: string | null;
  tags?: string[];
  sources?: Citation[];
  questions?: string[];
  verification: Verification;
  revision: number;
}
export interface Example extends Base {
  translation_en: string;
  register: string;
  audio?: string[];
  script: string;
  romanization_casual: string[];
  romanization_iso15919: string;
  search_spellings?: string[];
  accepted_spellings?: string[];
  regions?: string[];
  region_notes?: string | null;
  tts_text?: string | null;
  tags?: string[];
  sources?: Citation[];
  questions?: string[];
  verification: Verification;
  revision: number;
}
export interface KinRule extends Base {
  paths: string[];
  speaker: Speaker | 'any';
  rel_age_to_speaker: RelAge | 'any';
  terms: KinTerm[];
  candidates?: string[];
  basis: 'native-answer' | 'seed' | 'agent-inferred' | 'open';
  sources?: Citation[];
  questions?: string[];
  verification: Verification;
  revision: number;
}
export interface Source extends Base {
  source_type: string;
  url: string | null;
  author?: string;
  byline?: string;
  part_of?: string;
  licence?: string;
}
export type Facet = 'script' | 'audio' | 'gloss' | 'romanization';
export type Quiz =
  | { type: 'recognition'; target: string; prompt: Facet; answer: Facet; choices: string[] }
  | { type: 'recall'; target: string; prompt: 'gloss' | 'audio'; accepts?: string[] }
  | { type: 'listening'; target: string; answer: Facet; choices: string[] }
  | { type: 'matching'; pairs: string[]; left: Facet; right: Facet }
  | { type: 'tracing'; target: string }
  | { type: 'typing'; target: string; prompt: 'gloss' | 'audio'; accepts?: string[] };
export type Step =
  | {
      kind: 'present';
      items: string[];
      say_aloud: boolean;
      romanization?: 'show' | 'fade' | 'hide';
      fonts?: string[];
    }
  | { kind: 'note'; note: string }
  | { kind: 'quiz'; quiz: Quiz };
export interface Track extends Base {
  title_en: string;
  units: string[];
}
export interface Unit extends Base {
  title_en: string;
  lessons: string[];
}
export interface Lesson extends Base {
  strand: 'speech' | 'script';
  title_en: string;
  new_items: string[];
  steps: Step[];
}
/** The record type `note`. It is not the free-text field `note` of ADR-0008. */
export interface Note extends Base {
  text_en: string;
  items: string[];
  tags?: string[];
  sources?: Citation[];
  questions?: string[];
  verification: Verification;
  revision: number;
}
/** One date row of a festival (festival spec section 4). */
export interface FestivalDate {
  /** The first and the last day, `YYYY-MM-DD`. */
  start: string;
  end: string;
  certainty: 'fixed' | 'official' | 'expected';
  sources?: Citation[];
}
/** The record type `festival` (ADR-0008 Amendment 5; festival spec section 3). */
export interface Festival extends Base {
  name_en: string;
  /** A lexeme ID. */
  name: string;
  kind: 'decorate' | 'note-only';
  skin?: string;
  list_order?: number;
  summary_en: string;
  when_en: string;
  /** A note ID. */
  culture_note: string;
  /** Example IDs. */
  greetings: string[];
  notice_en?: string;
  look_en?: string;
  dates: FestivalDate[];
  yearly?: boolean;
  tags?: string[];
  sources?: Citation[];
  questions?: string[];
  verification: Verification;
  revision: number;
}
export interface Role {
  id: string;
  kind: 'native-speaker' | 'agent' | 'maintainer';
  languages: string[];
}

export type AnyRecord = Lexeme | Example | KinRule | Source | Base;

/** A record that passed the schema, with its place in the content folder. */
export interface Loaded<T extends Base = Base> {
  file: string;
  rec: T;
}

export interface Corpus {
  lexemes: Loaded<Lexeme>[];
  examples: Loaded<Example>[];
  kinRules: Loaded<KinRule>[];
  sources: Loaded<Source>[];
  languages: Loaded<Base>[];
  tracks: Loaded<Track>[];
  units: Loaded<Unit>[];
  lessons: Loaded<Lesson>[];
  notes: Loaded<Note>[];
  festivals: Loaded<Festival>[];
  /** IDs that `shipped-ids.json` lists. An unlisted lesson with one of them is retired. */
  shippedIds: Set<string>;
  roles: Role[];
  tags: Set<string>;
  /** Every record by ID, across all types. */
  byId: Map<string, Loaded>;
  lexemeById: Map<string, Loaded<Lexeme>>;
  /** Each form ID with the lexeme that owns it. */
  formOwner: Map<string, { form: Form; lexeme: Loaded<Lexeme> }>;
  /** IDs of records that failed the structural checks. Cross checks do not report a missing target for them. */
  skippedIds: Set<string>;
  batches: import('./batches.ts').BatchSet;
}
