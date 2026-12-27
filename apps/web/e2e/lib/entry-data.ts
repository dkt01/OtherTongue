// The test words of the entry page tests and its screenshots. Synthetic data, not course content.
import { rows, type Clips, type Row } from './course';

/** Silence as 8 kHz mono 8-bit WAV, long enough that a loaded machine still sees it play. */
export function wav(seconds: number): Buffer {
  const samples = 8000 * seconds;
  const data = Buffer.alloc(44 + samples, 128);
  data.write('RIFF', 0);
  data.writeUInt32LE(36 + samples, 4);
  data.write('WAVEfmt ', 8);
  data.writeUInt32LE(16, 16);
  data.writeUInt16LE(1, 20);
  data.writeUInt16LE(1, 22);
  data.writeUInt32LE(samples, 24);
  data.writeUInt32LE(samples, 28);
  data.writeUInt16LE(1, 32);
  data.writeUInt16LE(8, 34);
  data.write('data', 36);
  data.writeUInt32LE(samples, 40);
  return data;
}

const word = (id: string, script: string, roman: string, gloss: string[], extra = {}): Row => ({
  id,
  type: 'lexeme',
  script,
  romanization_iso15919: `${roman}-iso`,
  romanization_casual: [roman],
  gloss_en: gloss,
  part_of_speech: 'numeral',
  register: 'neutral',
  verification: 'native-verified',
  ...extra,
});

/** One agent-checked word with every part, and one native-verified word. */
export const words = (): Row[] => [
  ...rows(),
  word('te-nooru', 'నూరు', 'nooru', ['one hundred', 'hundred'], {
    verification: 'agent-checked',
    romanization_casual: ['nooru', 'nuru'],
    accepted_spellings: ['నూర్'],
    regions: ['telangana'],
    region_notes: 'Said in all regions.',
    audio: 'audio/nooru.wav',
    synonyms: ['te-vanda', 'te-akka-hidden'],
    examples: ['te-ex-1', 'te-ex-2', 'te-ex-gone'],
    forms: [
      {
        id: 'te-noota',
        kind: 'oblique',
        script: 'నూట',
        romanization_iso15919: 'nūṭa',
        romanization_casual: ['noota'],
        gloss_en: ['a hundred and'],
        audio: 'audio/noota.wav',
      },
      {
        id: 'te-nootu',
        kind: 'plural',
        script: 'నూర్లు',
        romanization_iso15919: 'nūrlu',
        romanization_casual: ['noorlu'],
      },
    ],
  }),
  word('te-vanda', 'వంద', 'vanda', ['one hundred'], {
    synonyms: ['te-nooru'],
    // An agent-checked example on a native-verified word.
    examples: ['te-ex-1'],
  }),
  { id: 'te-old', type: 'alias', superseded_by: 'te-vanda' },
  {
    id: 'te-ex-1',
    type: 'example',
    script: 'నూరు రూపాయలు',
    romanization_iso15919: 'nūru rūpāyalu',
    romanization_casual: ['nooru roopaayalu'],
    translation_en: 'One hundred rupees',
    literal_en: 'hundred rupees',
    register: 'neutral',
    verification: 'agent-checked',
  },
  {
    id: 'te-ex-2',
    type: 'example',
    script: 'వంద మంది',
    romanization_iso15919: 'vanda mandi',
    romanization_casual: ['vanda mandi'],
    translation_en: 'One hundred people',
    register: 'neutral',
    verification: 'native-verified',
  },
];
/** The clip of the main word is synthetic. The clip of the form is recorded by a native speaker. */
export const files = (): Clips => ({
  'audio/nooru.wav': wav(3),
  'audio/noota.wav': { body: wav(3), synthetic: false },
});
