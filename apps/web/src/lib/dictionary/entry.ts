/** What the entry page shows, as plain functions (spec dictionary.md section 11). */
import type { Clip } from '../packs/clip';
import type { Dictionary, Example, Word } from './data';

/** ADR-0006 D12, rule 3. The dictionary does not use the device voice. */
export const NO_AUDIO = 'No audio for this word';
/** ADR-0006 D12, rule 7. */
export const AUDIO_FAILED = 'Audio is not available on this device';

const FORM_KINDS: Record<string, string> = {
  plural: 'Plural',
  vocative: 'Calling the person',
  oblique: 'Before a noun or an ending',
  short: 'Short form',
  case: 'Case form',
  colloquial: 'Spoken form',
  finite: 'Finite verb',
  negative: 'Negative',
  imperative: 'Command',
  infinitive: 'Infinitive',
  'verbal-noun': 'Verbal noun',
  'conjunctive-participle': 'Conjunctive participle',
  'relative-participle': 'Relative participle',
  conditional: 'Conditional',
  hortative: 'Suggestion',
  purposive: 'Purpose form',
};

const PARTS_OF_SPEECH: Record<string, string> = {
  noun: 'Noun',
  pronoun: 'Pronoun',
  verb: 'Verb',
  adjective: 'Adjective',
  adverb: 'Adverb',
  numeral: 'Number',
  postposition: 'Postposition',
  conjunction: 'Conjunction',
  interjection: 'Interjection',
  particle: 'Particle',
  phrase: 'Phrase',
};

const REGISTERS: Record<string, string> = {
  colloquial: 'Colloquial',
  neutral: 'Neutral',
  formal: 'Formal',
  literary: 'Literary',
  'old-fashioned': 'Old-fashioned',
  slang: 'Slang',
  vulgar: 'Vulgar',
};

const REGIONS: Record<string, string> = {
  telangana: 'Telangana',
  'coastal-andhra': 'Coastal Andhra',
  rayalaseema: 'Rayalaseema',
};

/** An unknown value gets no label (spec section 2, rule 7). */
const known = (labels: Record<string, string>, value: string | undefined) =>
  value !== undefined && Object.hasOwn(labels, value) ? labels[value] : undefined;

/** One line of labels, for example "Noun · Neutral". Empty if no value is known. */
export function facts(word: Word): string {
  return [known(PARTS_OF_SPEECH, word.part_of_speech), known(REGISTERS, word.register)]
    .filter(Boolean)
    .join(' · ');
}

/** The regions of an item, for example "Telangana, Coastal Andhra". Empty if there are none. */
export function regions(item: { regions?: string[] }): string {
  return (item.regions ?? [])
    .map((region) => known(REGIONS, region))
    .filter(Boolean)
    .join(', ');
}

export const formKind = (kind: string | undefined) => known(FORM_KINDS, kind) ?? 'Form';

/** The unverified label of an item. Only a lexeme or an example has a state (spec 11.1). */
export const unverified = (item: { verification?: string }) =>
  item.verification === 'agent-checked';

export interface Playable {
  script: string;
  romanization: string;
  clip?: Clip;
}

export interface FormView extends Playable {
  id: string;
  kind: string;
  /** English meaning, if the form has one. */
  meaning: string;
  /** The register, if it differs from the register of the lexeme. */
  register: string;
}

export interface ExampleView extends Playable {
  id: string;
  translation: string;
  literal: string;
  unverified: boolean;
}

export interface SynonymView {
  id: string;
  script: string;
  romanization: string;
  gloss: string;
}

export interface EntryView extends Playable {
  /** The other romanizations, then the other spellings in Telugu script (spec section 11). */
  also: { text: string; script: boolean }[];
  meanings: string[];
  facts: string;
  regions: string;
  regionNotes: string;
  iso: string;
  forms: FormView[];
  examples: ExampleView[];
  synonyms: SynonymView[];
  /**
   * The festival that has this word as its name: the entry links to its culture note
   * (docs/specs/festivals.md section 8, rule 8). Null for each other word.
   */
  festival: { id: string; nameEn: string } | null;
  /** At least one item on the page has a clip. */
  hasClip: boolean;
}

/** The festival with this word as its `name`, if the read layer also returns its note. */
function festivalOf(dictionary: Dictionary, word: Word): EntryView['festival'] {
  const rows = dictionary.rows as {
    type?: string;
    id: string;
    name?: string;
    name_en?: string;
    culture_note?: string;
  }[];
  const festival = rows.find((row) => row.type === 'festival' && row.name === word.id);
  return festival && rows.some((row) => row.type === 'note' && row.id === festival.culture_note)
    ? { id: festival.id, nameEn: festival.name_en ?? '' }
    : null;
}

const main = (item: { romanization_casual: string[] }) => item.romanization_casual[0] ?? '';

/** Everything of the page. Items that the read layer did not return are left out, with no message. */
export function entryView(dictionary: Dictionary, word: Word): EntryView {
  const forms = (word.forms ?? []).map<FormView>((form) => ({
    id: form.id,
    kind: formKind(form.kind),
    script: form.script,
    romanization: main(form),
    meaning: form.gloss_en?.[0] ?? '',
    register:
      form.register && form.register !== word.register
        ? (known(REGISTERS, form.register) ?? '')
        : '',
    ...(form.clip ? { clip: form.clip } : {}),
  }));
  const examples = [...new Set(word.examples ?? [])].flatMap<ExampleView>((id) => {
    const example: Example | undefined = dictionary.examples.get(id);
    return example
      ? [
          {
            id,
            script: example.script,
            romanization: main(example),
            translation: example.translation_en,
            literal: example.literal_en ?? '',
            unverified: unverified(example),
            ...(example.clip ? { clip: example.clip } : {}),
          },
        ]
      : [];
  });
  const synonyms = [...new Set(word.synonyms ?? [])].flatMap<SynonymView>((id) => {
    const found = id === word.id ? undefined : dictionary.words.get(id);
    return found
      ? [
          {
            id,
            script: found.script,
            romanization: main(found),
            gloss: found.gloss_en?.[0] ?? '',
          },
        ]
      : [];
  });
  return {
    script: word.script,
    romanization: main(word),
    also: [
      ...word.romanization_casual.slice(1).map((text) => ({ text, script: false })),
      ...(word.accepted_spellings ?? []).map((text) => ({ text, script: true })),
    ],
    meanings: word.gloss_en ?? [],
    facts: facts(word),
    regions: regions(word),
    regionNotes: word.region_notes ?? '',
    iso: word.romanization_iso15919,
    forms,
    examples,
    synonyms,
    festival: festivalOf(dictionary, word),
    hasClip: !!word.clip || forms.some((f) => f.clip) || examples.some((e) => e.clip),
    ...(word.clip ? { clip: word.clip } : {}),
  };
}
