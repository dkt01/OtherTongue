/**
 * The real-world fonts of a lesson example (ADR-0003, "Real-world lesson fonts"; ADR-0010 section
 * 11). No CSS declares them, so the app shell loads none. A font comes from the installed pack in
 * Cache Storage when a lesson first shows it. So it needs no network and no service worker rule. If
 * it is missing or broken, the text stays in the primary font stack.
 */
import { PACK_ID } from '../packs/id';
import { readPackFont } from '../packs/packs';

export interface LessonFont {
  /** What the learner reads above the example. */
  label: string;
  /** The `size-adjust` of the font face. */
  sizeAdjust?: string;
}

/** The closed list of font IDs (docs/specs/lessons.md section 4). */
export const LESSON_FONTS: Readonly<Record<string, LessonFont>> = {
  ntr: { label: 'Poster lettering' },
  timmana: { label: 'Sign lettering' },
  suravaram: { label: 'Newspaper text' },
  'lakki-reddy': { label: 'Handwriting' },
  // Chathura has a small body. At 130 % its letters are still 20 % lower than the primary font,
  // and ADR-0003 ("Chathura size") allows at most 15 %.
  chathura: { label: 'Film title lettering', sizeAdjust: '150%' },
};

/** A name that no font of the device has. */
const family = (id: string) => `ot-lesson-${id}`;

/** The primary font stack: the script font of the skin (tokens/skin-te.css). */
export const PRIMARY_STACK = 'var(--s-script-font)';

export const fontStack = (id: string) => `'${family(id)}', ${PRIMARY_STACK}`;

const loads = new Map<string, Promise<boolean>>();

async function load(id: string, { sizeAdjust }: LessonFont): Promise<boolean> {
  const bytes = await readPackFont(PACK_ID, id);
  if (!bytes) return false;
  // The DOM types of TypeScript do not have `sizeAdjust` yet. Chromium and Firefox apply it.
  const descriptors: FontFaceDescriptors & { sizeAdjust?: string } = { sizeAdjust };
  const face = new FontFace(family(id), bytes, sizeAdjust ? descriptors : {});
  await face.load();
  document.fonts.add(face);
  return true;
}

/**
 * Adds the font to the page, one time. False if the pack has no usable copy of it: a later call
 * then tries again.
 */
export function loadLessonFont(id: string): Promise<boolean> {
  const known = loads.get(id);
  if (known) return known;
  const font = LESSON_FONTS[id];
  if (!font) return Promise.resolve(false);
  const result = load(id, font)
    .catch(() => false)
    .then((loaded) => {
      if (!loaded) loads.delete(id);
      return loaded;
    });
  loads.set(id, result);
  return result;
}
