/** One shared segmenter: creating it is costly on low-end phones. */
const segmenter = new Intl.Segmenter('te', { granularity: 'grapheme' });

/**
 * Split text into user-perceived characters (grapheme clusters).
 * Never split Telugu by UTF-16 code unit: a conjunct such as మ్మ is
 * several code points but one written unit.
 */
export function graphemes(text: string): string[] {
  return Array.from(segmenter.segment(text), (s) => s.segment);
}

/** The `lang` of a text that can be in Telugu script, for example a username. */
export const teluguLang = (text: string): 'te' | undefined =>
  /\p{Script=Telugu}/u.test(text) ? 'te' : undefined;
