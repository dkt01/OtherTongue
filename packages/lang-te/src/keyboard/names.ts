/**
 * Key names (keyboard spec section 8.2). English names are said by a screen reader in v1. Telugu
 * names exist for the native-speaker review (KB-12) and for a later setting. Every name is draft
 * until the native speaker verifies it (factory rule 7).
 */

export type Verification = 'draft' | 'native-verified';

export interface KeyName {
  text: string;
  verification: Verification;
}

export interface KeyNames {
  en: KeyName;
  te: KeyName;
}

const draft = (text: string): KeyName => ({ text, verification: 'draft' });
const entry = (en: string, te: string): KeyNames => ({ en: draft(en), te: draft(te) });

/** id suffix -> [English name, Telugu name]. Letters use the "-kāraṁ" naming of Telugu schools. */
const LETTERS: Readonly<Record<string, readonly [string, string]>> = {
  a: ['short a', 'అకారం'],
  aa: ['long aa', 'ఆకారం'],
  i: ['short i', 'ఇకారం'],
  ii: ['long ii', 'ఈకారం'],
  u: ['short u', 'ఉకారం'],
  uu: ['long uu', 'ఊకారం'],
  r: ['vocalic r', 'ఋకారం'],
  rr: ['long vocalic rr', 'ౠకారం'],
  e: ['short eh', 'ఎకారం'],
  ee: ['long eh', 'ఏకారం'],
  ai: ['vowel ai', 'ఐకారం'],
  o: ['short o', 'ఒకారం'],
  oo: ['long o', 'ఓకారం'],
  au: ['vowel au', 'ఔకారం'],
  ka: ['ka', 'కకారం'],
  kha: ['aspirated ka', 'ఖకారం'],
  ga: ['ga', 'గకారం'],
  gha: ['aspirated ga', 'ఘకారం'],
  nga: ['nga', 'ఙకారం'],
  ca: ['cha', 'చకారం'],
  cha: ['aspirated cha', 'ఛకారం'],
  ja: ['ja', 'జకారం'],
  jha: ['aspirated ja', 'ఝకారం'],
  nya: ['nya', 'ఞకారం'],
  tta: ['retroflex ta', 'టకారం'],
  ttha: ['retroflex aspirated ta', 'ఠకారం'],
  dda: ['retroflex da', 'డకారం'],
  ddha: ['retroflex aspirated da', 'ఢకారం'],
  nna: ['retroflex na', 'ణకారం'],
  ta: ['ta', 'తకారం'],
  tha: ['aspirated ta', 'థకారం'],
  da: ['da', 'దకారం'],
  dha: ['aspirated da', 'ధకారం'],
  na: ['na', 'నకారం'],
  pa: ['pa', 'పకారం'],
  pha: ['aspirated pa', 'ఫకారం'],
  ba: ['ba', 'బకారం'],
  bha: ['aspirated ba', 'భకారం'],
  ma: ['ma', 'మకారం'],
  ya: ['ya', 'యకారం'],
  ra: ['ra', 'రకారం'],
  la: ['la', 'లకారం'],
  va: ['va', 'వకారం'],
  sha: ['sha', 'శకారం'],
  ssa: ['retroflex sha', 'షకారం'],
  sa: ['sa', 'సకారం'],
  ha: ['ha', 'హకారం'],
  lla: ['retroflex la', 'ళకారం'],
  rra: ['alveolar ra', 'ఱకారం'],
};

/** Vowel-sign names. The Telugu names are draft, constructed names, not school names. */
const SIGNS: Readonly<Record<string, readonly [string, string]>> = {
  aa: ['vowel sign long aa', 'దీర్ఘం'],
  i: ['vowel sign i', 'ఇత్వం'],
  ii: ['vowel sign long ii', 'ఈత్వం'],
  u: ['vowel sign u', 'ఉత్వం'],
  uu: ['vowel sign long uu', 'ఊత్వం'],
  e: ['vowel sign eh', 'ఎత్వం'],
  ee: ['vowel sign long eh', 'ఏత్వం'],
  ai: ['vowel sign ai', 'ఐత్వం'],
  o: ['vowel sign o', 'ఒత్వం'],
  oo: ['vowel sign long o', 'ఓత్వం'],
  au: ['vowel sign au', 'ఔత్వం'],
};

const OTHERS: Readonly<Record<string, readonly [string, string]>> = {
  'te-virama': ['virama', 'పొల్లు'],
  'te-anusvara': ['anusvara (sunna)', 'సున్న'],
  'te-visarga': ['visarga', 'విసర్గ'],
  'te-candrabindu': ['candrabindu (arasunna)', 'అరసున్న'],
  'te-zwnj': ['zero width non-joiner', 'జీరో విడ్త్ నాన్ జాయినర్'],
  'te-zwj': ['zero width joiner', 'జీరో విడ్త్ జాయినర్'],
  'te-space': ['space', 'ఖాళీ'],
  'te-backspace': ['backspace', 'వెనుకకు తొలగించు'],
  'te-enter': ['enter', 'ఎంటర్'],
  'te-hide': ['hide keyboard', 'కీబోర్డ్ దాచు'],
  'te-tab-vowels': ['vowels', 'అచ్చులు'],
  'te-tab-consonants': ['consonants', 'హల్లులు'],
};

/** The names table. Key = `KeyDef.nameId` or `KeyboardPage.tabNameId`. */
export const keyNames: Readonly<Record<string, KeyNames>> = Object.freeze({
  ...Object.fromEntries(Object.entries(LETTERS).map(([k, [en, te]]) => [`te-${k}`, entry(en, te)])),
  ...Object.fromEntries(
    Object.entries(SIGNS).map(([k, [en, te]]) => [`te-sign-${k}`, entry(en, te)]),
  ),
  ...Object.fromEntries(Object.entries(OTHERS).map(([k, [en, te]]) => [k, entry(en, te)])),
});
