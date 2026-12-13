// The fixed test list. The words and lines are copied from spikes/tts/clips.js (bundle
// TTS-20261205-MJJV), so that scores can be compared with spike 0001. items.test.ts checks the
// copy. Change ITEMS_VERSION when the list changes, so that old reports stay readable.

export const ITEMS_VERSION = 1;

export type ItemKind = 'letter' | 'word' | 'line';

export interface Item {
  id: string;
  kind: ItemKind;
  te: string;
  roman: string;
  en: string;
}

function item(id: string, kind: ItemKind, te: string, roman: string, en: string): Item {
  return { id, kind, te, roman, en };
}

export const ITEMS: readonly Item[] = [
  item('L1', 'letter', 'అ', 'a', 'vowel, short a'),
  item('L2', 'letter', 'ఆ', 'aa', 'vowel, long a'),
  item('L3', 'letter', 'క', 'ka', 'consonant ka'),
  item('L4', 'letter', 'ట', 'ṭa', 'consonant, t with the tongue curled back'),
  item('L5', 'letter', 'త', 'ta', 'consonant, t with the tongue on the teeth'),
  item('01', 'word', 'అమ్మ', 'amma', 'mother'),
  item('02', 'word', 'నాన్న', 'nanna', 'father'),
  item('04', 'word', 'చెల్లి', 'chelli', 'younger sister'),
  item('06', 'word', 'తమ్ముడు', 'thammudu', 'younger brother'),
  item('11', 'word', 'కళ్ళు', 'kallu', 'eyes'),
  item('14', 'word', 'చర్మం', 'charmam', 'skin'),
  item('16', 'word', 'ఒక్కటి', 'okkati', 'one'),
  item('18', 'word', 'ఎనిమిది', 'enimidi', 'eight'),
  item('21', 'word', 'పువ్వు', 'puvvu', 'flower'),
  item('22', 'word', 'బంగారం', 'bangaram', 'gold'),
  item(
    '23',
    'line',
    'నువ్వు అంటే నాకు చాలా ఇష్టం.',
    'nuvvu ante naaku chaala ishtam.',
    'I like you very much.',
  ),
  item('24', 'line', 'మీ పేరు ఏంటి?', 'mee peru enti?', 'What is your name?'),
  item('25', 'line', 'ఎలా ఉన్నారు?', 'ela unnaaru?', 'How are you? (polite)'),
  item(
    '26',
    'line',
    'నాకు తెలుగు కొంచెం వచ్చు.',
    'naaku telugu konchem vachchu.',
    'I know a little Telugu.',
  ),
  item('27', 'line', 'అమ్మా, నాకు ఆకలిగా ఉంది.', 'ammaa, naaku aakaligaa undi.', 'Mum, I am hungry.'),
];
