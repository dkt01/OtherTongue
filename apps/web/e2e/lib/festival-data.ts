// The festivals of the culture note tests and their screenshots, as rows of a built pack
// (docs/specs/festivals.md section 5). Synthetic data, not course content: no such festival
// exists, and no native speaker checked these texts.
import { rows, type Clips, type Row } from './course';
import { wav } from './entry-data';

const word = (id: string, script: string, roman: string, gloss: string, extra = {}): Row => ({
  id,
  type: 'lexeme',
  script,
  romanization_iso15919: `${roman}-iso`,
  romanization_casual: [roman],
  gloss_en: [gloss],
  part_of_speech: 'noun',
  register: 'neutral',
  verification: 'native-verified',
  ...extra,
});

const greeting = (id: string, script: string, roman: string, english: string, extra = {}): Row => ({
  id,
  type: 'example',
  script,
  romanization_iso15919: `${roman}-iso`,
  romanization_casual: [roman],
  translation_en: english,
  register: 'neutral',
  verification: 'native-verified',
  ...extra,
});

const festival = (id: string, nameEn: string, extra = {}): Row => ({
  id,
  type: 'festival',
  name_en: nameEn,
  name: `${id}-name`,
  decoration: false,
  state: 'native-verified',
  summary_en: `A test festival: ${nameEn}`,
  when_en: 'In spring',
  culture_note: `${id}-note`,
  greetings: [],
  dates: [],
  ...extra,
});

const note = (festivalId: string, text: string, items: string[] = []): Row => ({
  id: `${festivalId}-note`,
  type: 'note',
  text_en: text,
  items,
});

/** The ID of the festival that has each part of a culture note. */
export const HARVEST = 'te-fest-harvest';
/** A festival with the culture note only: no greeting, no word, no skin, and no check. */
export const LAMPS = 'te-fest-lamps';
/** A festival with an `expected` date row. */
export const SPRING = 'te-fest-spring';
export const BOATS = 'te-fest-boats';
/**
 * The skin of `HARVEST`. The app has no such skin: a test gives it with the key `otE2eSkins` of
 * `localStorage` (the option `skin` of `open` in culture.spec.ts), in the test build only.
 */
export const SKIN = 'harvest';

/** A time in the date row of `HARVEST`. The local date is in the row in each time zone. */
export const HARVEST_DAY = new Date('2027-01-15T12:00:00Z');
/** A time in the `expected` row of `SPRING`, in each time zone. */
export const SPRING_DAY = new Date('2027-03-21T12:00:00Z');
/** A time with no festival. `SPRING` is the next one, then `BOATS`. */
export const QUIET_DAY = new Date('2027-02-10T12:00:00Z');

export const LOOK = 'The app shows test drawings and test colors on these days.';

/**
 * The test course, 4 festivals and their notes and words. `change` gets a copy of each row, as
 * `rows` of course.ts.
 */
export function festivalRows(change: (row: Row) => void = () => {}): Row[] {
  const more: Row[] = [
    word(`${HARVEST}-name`, 'పంట పండుగ', 'panta panduga', 'harvest festival'),
    word('te-gaalipatam', 'గాలిపటం', 'gaalipatam', 'kite', { verification: 'agent-checked' }),
    word('te-muggu', 'ముగ్గు', 'muggu', 'door pattern'),
    greeting(
      'te-ex-greet-harvest',
      'పండుగ శుభాకాంక్షలు',
      'panduga shubhaakaankshalu',
      'Festival wishes',
      {
        audio: 'audio/greet-harvest.wav',
      },
    ),
    greeting('te-ex-greet-harvest-2', 'శుభం', 'shubham', 'Good things to you', {
      audio: 'audio/greet-harvest-2.wav',
      verification: 'agent-checked',
    }),
    greeting('te-ex-greet-harvest-3', 'మంచి రోజు', 'manchi roju', 'A good day'),
    festival(HARVEST, 'Harvest Days', {
      skin: SKIN,
      list_order: 1,
      decoration: true,
      when_en: 'January',
      summary_en: 'A test festival with kites and door patterns',
      greetings: ['te-ex-greet-harvest', 'te-ex-greet-harvest-2', 'te-ex-greet-harvest-3'],
      notice_en: 'It is Harvest Days, so the app looks different today.',
      look_en: LOOK,
      dates: [
        { start: '2026-01-14', end: '2026-01-16', certainty: 'fixed' },
        { start: '2027-01-14', end: '2027-01-16', certainty: 'fixed' },
      ],
    }),
    note(
      HARVEST,
      'Families fly kites from the roof on these days.\n\nThey draw patterns at the door before sunrise.',
      // A word that the pack does not have is not in the list.
      ['te-gaalipatam', 'te-muggu', 'te-gone'],
    ),

    word(`${LAMPS}-name`, 'దీపాల రాత్రి', 'deepaala raatri', 'night of lamps'),
    festival(LAMPS, 'Lamp Night', {
      state: 'agent-checked',
      when_en: 'October or November',
      summary_en: 'A test festival with rows of lamps',
    }),
    note(LAMPS, 'People put rows of small lamps at the door.'),

    word(`${SPRING}-name`, 'వసంత దినం', 'vasanta dinam', 'spring day'),
    festival(SPRING, 'Spring Day', {
      when_en: 'March or April',
      summary_en: 'A test festival for the new year',
      dates: [{ start: '2027-03-20', end: '2027-03-22', certainty: 'expected' }],
    }),
    note(SPRING, 'The new year starts with a dish that has six tastes.'),

    word(`${BOATS}-name`, 'పడవల పండుగ', 'padavala panduga', 'boat festival'),
    festival(BOATS, 'Boat Day', {
      when_en: 'August',
      summary_en: 'A test festival on the river',
      dates: [{ start: '2027-08-01', end: '2027-08-01', certainty: 'official' }],
    }),
    note(BOATS, 'Boats with lamps go down the river at night.'),
  ];
  return [...rows(), ...more].map((row) => {
    change(row);
    return row;
  });
}

/** The clips of the first 2 greetings of `HARVEST`. The third greeting has no clip. */
export const festivalFiles = (): Clips => ({
  'audio/greet-harvest.wav': wav(3),
  'audio/greet-harvest-2.wav': { body: wav(3), synthetic: false },
});
