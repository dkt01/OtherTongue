import type { ContentRecord, DueReviewStep, Lesson } from '../lesson/types';
import type { Clip } from '../packs/clip';
import type { KinRule } from './disambiguator';

/** The English fields that the player shows. The engine does not read them. */
export interface EnglishFields {
  /** Lexemes and forms. The first value is the main meaning. */
  gloss_en?: string[];
  /** Examples. */
  translation_en?: string;
  /** Notes. */
  text_en?: string;
  /** Lexemes, forms and examples. Shown beside an English prompt. */
  register?: string;
}

/** What the installed pack adds to an item or a form (`readActivePack`). */
export interface PackFields {
  clip?: Clip;
}

export type PlayerRecord = ContentRecord & EnglishFields & PackFields;

/** One lesson with every record that it needs, read from the installed pack. */
export interface LoadedLesson {
  lesson: Lesson;
  records: PlayerRecord[];
  /** The kin rules of the pack. The line beside an English prompt reads them. */
  kinRules?: KinRule[];
  dueReviews?: DueReviewStep[];
  /** The pack flag of ADR-0012 section 3. A draft lesson shows a banner. No value means draft. */
  draft?: boolean;
}
