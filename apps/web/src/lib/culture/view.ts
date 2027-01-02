/** What the list and the page of culture notes show, as plain functions (festivals.md section 8). */
import type { Dictionary, Example, Word } from '../dictionary/data';
import type { Playable } from '../dictionary/entry';
import { knownRows, rowOn } from '../festival/day';
import { festivalOfDay, type Device } from '../festival/rule';
import { LANGUAGE_NAME } from '../packs/id';
import { cultureOf, type Festival } from './data';

/*
 * `../dictionary/entry.ts` is in the chunk of the entry body, which a culture note does not load.
 * So the 3 items below are the same as there, and view.test.ts compares them.
 */
/** The texts for the audio of a greeting (dictionary.md section 11.2). */
export const NO_AUDIO = 'No audio for this word';
export const AUDIO_FAILED = 'Audio is not available on this device';
/** No native speaker has checked the item. */
export const unverified = (item: { verification?: string }) =>
  item.verification === 'agent-checked';

/** The title of the list (spec section 8, rule 10). */
export const LIST_TITLE = 'Culture notes';
/**
 * The text above the list (docs/design-standard/components/content.md). It names the language
 * with `name_en` of the language record (spec section 12, rule 7).
 */
export const LIST_INTRO = `Short notes about the festivals of ${LANGUAGE_NAME} families. Each note is open on any day of the year.`;
export const NOTE_UNVERIFIED = 'A native speaker has not checked this note yet.';
export const NAME_UNVERIFIED = 'A native speaker has not checked this name yet.';
export const WORDS_HINT = 'Each word opens its page in the dictionary.';
/** In the part "Why the app looks different" with the setting off (spec section 8, rule 4). */
export const DECORATIONS_OFF =
  'Festival decorations are off on this device. The app does not change on the days of this festival.';
export const TURN_OFF = 'Turn festival decorations off in Settings';
export const TURN_ON = 'Turn festival decorations on in Settings';
export const READ_AGAIN =
  'This note stays in the Dictionary, under “Culture notes”. You can read it on any day of the year.';

/**
 * In the part "Why the app looks different" of a festival that is on, when another festival is
 * the festival of the day (spec section 8, rule 4). The link below it opens the note of that
 * festival.
 */
export const otherLook = (nameEn: string) => `The app shows the festival look of ${nameEn} now.`;
export const aboutOther = (nameEn: string) => `About ${nameEn}`;

/**
 * The pages that open a culture note, as the mark `NOTE_FROM` of its history entry names them,
 * with the text of the way back. A note with no mark goes back to the list. `learn` and `script`
 * are the notice and the last line of a Home page (../festival/store.svelte.ts). `note` is the
 * link of another culture note.
 */
export const BACK_LABELS: Record<string, string> = {
  list: 'Back to culture notes',
  word: 'Back',
  note: 'Back',
  learn: 'Back to Learn',
  script: 'Back to Script',
};
export const backLabel = (from: unknown) =>
  (typeof from === 'string' && Object.hasOwn(BACK_LABELS, from) && BACK_LABELS[from]) ||
  BACK_LABELS.list!;

/** The name of a festival in the script, from its `name` lexeme. */
interface NameView {
  nameEn: string;
  /** Empty if the read layer does not return the lexeme. */
  script: string;
  romanization: string;
}

export interface ListRow extends NameView {
  id: string;
  summary: string;
  when: string;
  /** The festival is on: "Today", or "About now" for an expected date. Else empty. */
  tag: string;
  /** No native speaker has checked the note or the name. */
  unverified: boolean;
}

const main = (item: { romanization_casual: string[] }) => item.romanization_casual[0] ?? '';

/** The order of `name_en`: code unit order of the lower-case name, as the dictionary categories. */
const byName = (a: Festival, b: Festival) => {
  const [x, y] = [a.name_en.toLowerCase(), b.name_en.toLowerCase()];
  return x < y ? -1 : x > y ? 1 : 0;
};

function nameView(festival: Festival, name: Word | undefined): NameView {
  return {
    nameEn: festival.name_en,
    script: name?.script ?? '',
    romanization: name ? main(name) : '',
  };
}

const isUnverified = (festival: Festival, name: Word | undefined) =>
  festival.state === 'agent-checked' || (!!name && unverified(name));

/**
 * The rows of the list, in the order of spec section 8, rule 2: the festivals that are on, then
 * the festivals with a later date row by its start, then the other festivals. `ofDay` is the ID
 * of the festival of the day (`ofDayId`): it is the first of the festivals that are on. The other
 * festivals that are on are in the order of `name_en`.
 */
export function listRows(dictionary: Dictionary, day: string, ofDay?: string): ListRow[] {
  const festivals = [...cultureOf(dictionary).festivals.values()];
  /** The start of the first row after the day. */
  const next = (festival: Festival) =>
    knownRows(festival.dates)
      .map((row) => row.start)
      .filter((start) => start > day)
      .sort()[0];
  const group = (festival: Festival) =>
    rowOn(festival.dates, day) ? 0 : next(festival) !== undefined ? 1 : 2;
  const order = (a: Festival, b: Festival) => {
    const [groupA, groupB] = [group(a), group(b)];
    if (groupA !== groupB) return groupA - groupB;
    if (groupA === 0 && (a.id === ofDay) !== (b.id === ofDay)) return a.id === ofDay ? -1 : 1;
    if (groupA === 1 && next(a) !== next(b)) return next(a)! < next(b)! ? -1 : 1;
    return byName(a, b);
  };
  return festivals.sort(order).map((festival) => {
    const name = dictionary.words.get(festival.name);
    const on = rowOn(festival.dates, day);
    return {
      id: festival.id,
      ...nameView(festival, name),
      summary: festival.summary_en,
      when: festival.when_en,
      tag: !on ? '' : on.certainty === 'expected' ? 'About now' : 'Today',
      unverified: isUnverified(festival, name),
    };
  });
}

/** The ID of the festival of the day, or undefined (spec section 6, rules 3 and 4). */
export const ofDayId = (dictionary: Dictionary, day: string, device: Device) =>
  festivalOfDay(cultureOf(dictionary).festivals.values(), day, device)?.festival.id;

export interface GreetingView extends Playable {
  id: string;
  translation: string;
  unverified: boolean;
}

export interface WordRow {
  id: string;
  script: string;
  romanization: string;
  gloss: string;
  unverified: boolean;
}

export interface NoteView extends NameView {
  id: string;
  when: string;
  /** The line below the tag "Unverified", or an empty string for a checked note and name. */
  unverified: string;
  /** "What it is": 1 to 3 paragraphs. */
  paragraphs: string[];
  /** "What people say". Empty: the page has no such part. */
  greetings: GreetingView[];
  /** "Words for the festival". Empty: the page has no such part. */
  words: WordRow[];
  /** The skin of the drawing beside the name. Null: the page has no drawing. */
  drawing: string | null;
  /**
   * "Why the app looks different". Null: the page has no such part. The text is `look_en`, or 1
   * of 2 fixed texts (spec section 8, rule 4):
   * - `off` is true with the setting off: the text says that.
   * - `other` is the festival of the day, on a day when this festival is on and does not
   *   decorate the app: the text names that festival, and a link opens its note.
   */
  why: { text: string; off: boolean; other?: { id: string; nameEn: string } } | null;
  /** At least one greeting has a clip. */
  hasClip: boolean;
}

export type { Device };

/**
 * The culture note of a festival ID, or null if the read layer does not return it. `day` is the
 * day of the page view.
 */
export function noteView(
  dictionary: Dictionary,
  id: string,
  device: Device,
  day: string,
): NoteView | null {
  const culture = cultureOf(dictionary);
  const festival = culture.festivals.get(id);
  const note = culture.notes.get(id);
  if (!festival || !note) return null;
  const name = dictionary.words.get(festival.name);
  const greetings = [...new Set(festival.greetings)].flatMap<GreetingView>((greetingId) => {
    const example: Example | undefined = dictionary.examples.get(greetingId);
    return example
      ? [
          {
            id: greetingId,
            script: example.script,
            romanization: main(example),
            translation: example.translation_en,
            unverified: unverified(example),
            ...(example.clip ? { clip: example.clip } : {}),
          },
        ]
      : [];
  });
  const words = [...new Set(note.items)].flatMap<WordRow>((wordId) => {
    const word = dictionary.words.get(wordId);
    return word
      ? [
          {
            id: wordId,
            script: word.script,
            romanization: main(word),
            gloss: word.gloss_en?.[0] ?? '',
            unverified: unverified(word),
          },
        ]
      : [];
  });
  // The app decorates for this festival: the pack allows it, and the app has the drawings.
  const decorates = festival.decoration && device.hasSkin(festival.skin);
  // This festival is on, and another festival is the festival of the day.
  const ofDay = rowOn(festival.dates, day)
    ? festivalOfDay(culture.festivals.values(), day, device)?.festival
    : undefined;
  const other = ofDay && ofDay.id !== id ? { id: ofDay.id, nameEn: ofDay.name_en } : undefined;
  return {
    id,
    ...nameView(festival, name),
    when: festival.when_en,
    unverified:
      festival.state === 'agent-checked'
        ? NOTE_UNVERIFIED
        : name && unverified(name)
          ? NAME_UNVERIFIED
          : '',
    paragraphs: note.text_en.split('\n').filter((paragraph) => paragraph.trim() !== ''),
    greetings,
    words,
    drawing: decorates && device.decorations ? festival.skin! : null,
    why: !decorates
      ? null
      : !device.decorations
        ? { text: DECORATIONS_OFF, off: true }
        : other
          ? { text: otherLook(other.nameEn), off: false, other }
          : { text: festival.look_en ?? '', off: false },
    hasClip: greetings.some((greeting) => greeting.clip),
  };
}
