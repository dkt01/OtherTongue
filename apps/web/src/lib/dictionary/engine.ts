/**
 * The dictionary module of spec section 9: the index, the search and the English words, with the
 * Telugu rules. Load it only with `import()`: scripts/check-bundle-size.mjs checks that.
 */
export * as lang from '@othertongue/lang-te/text';
export { search } from './search';
export { buildIndexInSlices } from './slices';
export { wordList } from './word-list';
