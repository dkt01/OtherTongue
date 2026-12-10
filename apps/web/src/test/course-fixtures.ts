/** A small course in the shape of the rows of an installed pack. Test data, not course content. */
const lexeme = (id: string, script: string, romanization: string, gloss: string, extra = {}) => ({
  id,
  type: 'lexeme',
  script,
  romanization_iso15919: romanization,
  romanization_casual: [romanization],
  gloss_en: [gloss],
  part_of_speech: 'noun',
  verification: 'agent-checked',
  ...extra,
});
const letter = (id: string, script: string, romanization: string, name: string) =>
  lexeme(id, script, romanization, name, { part_of_speech: 'akshara' });

const lesson = (
  id: string,
  title: string,
  strand: 'speech' | 'script',
  items: string[],
  extra = {},
) => ({
  id,
  type: 'lesson',
  title_en: title,
  strand,
  new_items: items,
  steps: [{ kind: 'present', items, say_aloud: false }],
  draft: true,
  ...extra,
});

export const courseRows = [
  { id: 'te-track-core', type: 'track', title_en: 'Core', units: ['te-unit-1', 'te-unit-2'] },
  {
    id: 'te-unit-1',
    type: 'unit',
    title_en: 'Family',
    lessons: ['te-lesson-1', 'te-lesson-2', 'te-lesson-3'],
  },
  { id: 'te-unit-2', type: 'unit', title_en: 'More letters', lessons: ['te-lesson-4'] },
  lesson('te-lesson-1', 'Mother', 'speech', ['te-amma']),
  lesson('te-lesson-2', 'First letters', 'script', ['te-a', 'te-aa']),
  lesson('te-lesson-3', 'Older sister', 'speech', ['te-akka']),
  lesson('te-lesson-4', 'More letters', 'script', ['te-i'], { draft: false }),
  lexeme('te-amma', 'అమ్మ', 'amma', 'mother'),
  lexeme('te-akka', 'అక్క', 'akka', 'older sister'),
  letter('te-a', 'అ', 'a', 'short a'),
  letter('te-aa', 'ఆ', 'aa', 'long a'),
  letter('te-i', 'ఇ', 'i', 'short i'),
];
