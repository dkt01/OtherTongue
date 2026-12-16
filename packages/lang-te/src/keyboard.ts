/**
 * The keyboard entry of `lang-te` (keyboard spec section 3.1). `apps/web` imports the engine
 * only through this file. It re-exports the engine and adds the Telugu composer, layout and
 * names table.
 */

export * from './engine/index.ts';
export { classify, teluguComposer, VOWEL_SIGN } from './keyboard/composer.ts';
export { teluguLayout } from './keyboard/layout.ts';
export { letterName } from './keyboard/letter-names.ts';
export { keyNames } from './keyboard/names.ts';
export type { KeyName, KeyNames, Verification } from './keyboard/names.ts';
