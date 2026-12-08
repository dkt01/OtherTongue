/**
 * The keyboard engine, an internal module of `lang-te` (keyboard spec section 3.1).
 * Code outside the package gets it through the `./keyboard` export (bead 6l7.5).
 */

export { applyBackspace, applyEdit, applyKey } from './edit.ts';
export type {
  Composer,
  Composition,
  Edit,
  EditState,
  KeyboardLayout,
  KeyboardPage,
  KeyDef,
} from './types.ts';
