/**
 * The festival skins that this build has drawings for (docs/specs/festivals.md section 6, rule 3,
 * and section 10). The build makes the list from the drawing files: one file
 * `skins/<language>/<skin>.svg` for each skin (`skins/README.md`). A festival whose skin is not
 * in the list has the culture note only. Each drawing file is a lazy chunk of its own.
 *
 * The files of `test-skins/` are the skins of the end-to-end tests. Only the `--mode e2e` build
 * has them, with their colors (`src/tokens/festival-<language>.e2e.css`). No festival record has
 * such a skin, and scripts/check-bundle-size.mjs proves that a release does not hold one.
 */
type Files = Record<string, () => Promise<unknown>>;

const E2E = import.meta.env.MODE === 'e2e';

const FILES: Files = {
  ...import.meta.glob('./skins/*/*.svg', { query: '?raw', import: 'default' }),
  ...(E2E ? import.meta.glob('./test-skins/*/*.svg', { query: '?raw', import: 'default' }) : {}),
};
/** The colors of the test skins. They load with the first drawing file. */
const TEST_TOKENS: Files = E2E ? import.meta.glob('../../tokens/festival-*.e2e.css') : {};

const PATH = /^\.\/[a-z-]+\/([a-z0-9-]+\/[a-z0-9-]{1,32})\.svg$/;

/** `<language>/<skin>` for the path of a drawing file. Undefined for each other path. */
export const skinKey = (path: string): string | undefined => PATH.exec(path)?.[1];

/** The load of each drawing file, by `<language>/<skin>`. */
const SKINS = new Map<string, () => Promise<unknown>>();
for (const [path, load] of Object.entries(FILES)) {
  const key = skinKey(path);
  if (key) SKINS.set(key, load);
}

/** True if the app has the drawings of the skin. */
export const hasSkin = (language: string, skin: string | undefined): boolean =>
  !!skin && SKINS.has(`${language}/${skin}`);

/** The loads that run or that ended. A failed load leaves the list, so the next call tries again. */
const loads = new Map<string, Promise<string>>();

/**
 * The drawing file of a skin: SVG text with the 3 symbols `card`, `badge` and `tile`. It rejects
 * if the file does not load, or if the app does not have the skin.
 */
export function loadSkin(language: string, skin: string): Promise<string> {
  const key = `${language}/${skin}`;
  let load = loads.get(key);
  if (!load) {
    const file = SKINS.get(key);
    load = file
      ? Promise.all([file(), ...Object.values(TEST_TOKENS).map((sheet) => sheet())]).then(
          ([text]) => text as string,
        )
      : Promise.reject(new Error(`No festival skin ${key}`));
    loads.set(key, load);
    load.catch(() => loads.delete(key));
  }
  return load;
}
