/**
 * The dictionary module of spec section 9: the index, the search, the English words and the order
 * of the word list, with the Telugu rules. Load it only with `import()`: scripts/check-bundle-size.mjs checks that.
 */
export * as lang from '@othertongue/lang-te/text';
export { search } from './search';
export { buildIndexInSlices } from './slices';
export { wordList } from './word-list';
