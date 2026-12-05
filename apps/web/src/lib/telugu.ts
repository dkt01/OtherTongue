/**
 * Split text into user-perceived characters (grapheme clusters).
 * Never split Telugu by UTF-16 code unit: a conjunct such as మ్మ is
 * several code points but one written unit.
 */
export function graphemes(text: string): string[] {
  const segmenter = new Intl.Segmenter('te', { granularity: 'grapheme' });
  return Array.from(segmenter.segment(text), (s) => s.segment);
}
