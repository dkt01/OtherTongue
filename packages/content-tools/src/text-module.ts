import { toIso15919 } from '@othertongue/lang-te/akshara';
import * as te from '@othertongue/lang-te/text';

/** What a text field holds: a word, a sentence or phrase, or a synthesis text (ADR-0008 section 12, rule 5). */
export type ScriptKind = 'word' | 'sentence' | 'tts';

/** The text rules of one language. Each language has one module, like `@othertongue/lang-te/text`. */
export interface TextModule {
  isNfc(s: string): boolean;
  findForbidden(s: string): string[];
  hasJoiner(s: string): boolean;
  hasBadSpacing(s: string): boolean;
  hasNativeScript(s: string): boolean;
  disallowedScriptChars(s: string, kind: ScriptKind): string[];
  scriptLetters(s: string): string;
  describeChar(ch: string): string;
  isCasualRomanization(s: string): boolean;
  normalizeLatin(s: string): string;
  /** The canonical romanization (ISO 15919) that the rules give for a script text. */
  toCanonical(s: string): string;
  /** True for digits only. A digit item reads as a number word, so its ISO form is not a transliteration. */
  isDigits(s: string): boolean;
}

/** Text modules by language code. A language with no module is an error (ADR-0008 section 12). */
export const TEXT_MODULES: Record<string, TextModule> = {
  te: {
    isNfc: te.isNfc,
    findForbidden: te.findForbidden,
    hasJoiner: te.hasJoiner,
    hasBadSpacing: te.hasBadSpacing,
    hasNativeScript: te.hasTelugu,
    disallowedScriptChars: te.disallowedScriptChars,
    scriptLetters: te.teluguLetters,
    describeChar: te.describeChar,
    isCasualRomanization: te.isCasualRomanization,
    normalizeLatin: te.normalizeLatin,
    toCanonical: toIso15919,
    isDigits: (s) => /^[\u0c66-\u0c6f]+$/u.test(s),
  },
};
