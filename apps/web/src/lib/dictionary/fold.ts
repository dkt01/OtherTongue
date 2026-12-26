/**
 * The normalization of spec section 4, rule 3. Search applies it to English text, and the word list
 * applies it to the romanization (section 16.2, rule 1). Digits and hyphens become spaces.
 */
export const fold = (s: string) =>
  s
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/['\u2019]/g, '')
    .replace(/[^a-z]+/g, ' ')
    .trim();
