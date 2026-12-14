/**
 * The plan step of the local render (ADR-0017 section 1; ADR-0009 sections 7.2 and 7.3).
 * It reads the JSON data of one PR head and lists the keys to render. It runs no PR code.
 */
import { TEXT_MODULES } from '../text-module.ts';
import type { ScriptKind } from '../text-module.ts';
import { audioId } from './key.ts';
import { AudioTool } from './tool.ts';
import type { Profile } from './tool.ts';

export const MAX_KEYS = 450;
const MAX_TEXT = 300;
const KEY = /^[a-f0-9]{64}$/;

export type RenderProfile = Profile & { seeds: { min: number; max: number } };
export type Recipe = {
  text: string;
  tts_text: string | null;
  seed: number;
  voice: { preset: string };
};
export interface PlanItem {
  id: string;
  recipe: Recipe;
}

/** ADR-0009 section 7.2, rule 1. `pr` is the pull request object of the GitHub API. */
export function checkPr(pr: unknown, sha: string): void {
  const p = pr as {
    head?: { ref?: string; sha?: string; repo?: { full_name?: string } | null };
    base?: { ref?: string; repo?: { full_name?: string } };
  };
  const repo = p.base?.repo?.full_name;
  if (!repo || p.head?.repo?.full_name !== repo)
    throw new Error('The PR head is not a branch of this repository (forks are refused)');
  if (p.base?.ref !== 'main') throw new Error('The PR base is not main');
  if (p.head.ref === 'main') throw new Error('The PR head is main');
  if (p.head.sha !== sha) throw new Error(`The PR head is ${p.head.sha}, not ${sha}`);
}

export type TreeFile = { oid: string; path: string };

/**
 * Sort the `git ls-tree -r -z` records of `content/` into the files to read, the entries and the
 * `stores/` files. A symbolic link or a submodule anywhere under `content/` is refused (rule 4).
 */
export function readTree(listing: string, language: string) {
  const source = `^content/${language}/(lexemes|examples)/.*\\.json$`;
  const data = new RegExp(
    `^content/(${language}/(lexemes|examples)(/[\\w-][\\w.-]*)+|audio/${language}/(requests|overrides))\\.json$`,
  );
  const entry = new RegExp(`^content/audio/${language}/entries/[a-f0-9]{2}/([a-f0-9]{64})\\.json$`);
  const store = new RegExp(
    `^content/audio/${language}/stores/audio-[a-z]{2,3}-[0-9]{8}-[0-9]{1,3}\\.json$`,
  );
  const files: TreeFile[] = [];
  const stores: TreeFile[] = [];
  const entries = new Map<string, TreeFile>();
  const folded = new Set<string>();
  for (const record of listing.split('\0').filter(Boolean)) {
    const tab = record.indexOf('\t');
    const [meta, path] = [record.slice(0, tab), record.slice(tab + 1)];
    const [mode, type, oid = ''] = meta.split(' ');
    if (type !== 'blob' || (mode !== '100644' && mode !== '100755'))
      throw new Error(`Not a regular file in the PR: ${JSON.stringify(path)} (mode ${mode})`);
    const key = entry.exec(path)?.[1];
    if (key) entries.set(key, { oid, path });
    else if (store.test(path)) stores.push({ oid, path });
    else if (data.test(path)) {
      // On Windows and macOS, the second file would overwrite the first.
      if (folded.has(path.toLowerCase()))
        throw new Error(`Two files in the PR differ only in case: ${JSON.stringify(path)}`);
      folded.add(path.toLowerCase());
      files.push({ oid, path });
    }
    // A source file with an odd name is refused, not skipped: it can hold a requested key.
    else if (new RegExp(source).test(path))
      throw new Error(`Unexpected file name in the PR: ${JSON.stringify(path)}`);
  }
  return { files, entries, stores };
}

/** ADR-0009 section 7.2, rule 6. The message never holds the refused text. */
export function checkText(language: string, text: unknown, kind: ScriptKind, where: string): void {
  const rules = TEXT_MODULES[language];
  if (!rules) throw new Error(`No text rules for ${language}`);
  if (
    typeof text !== 'string' ||
    text === '' ||
    !rules.isNfc(text) ||
    [...text].length > MAX_TEXT ||
    rules.findForbidden(text).length > 0 ||
    rules.disallowedScriptChars(text, kind).length > 0
  )
    throw new Error(
      `Refused text in ${where}: it must be NFC, at most ${MAX_TEXT} code points, with allowed characters only`,
    );
}

type Holder = { script: string; tts_text?: string | null; audio?: string[] };

/**
 * The requested keys (holders and `requests.json`) with no entry. `root` is the `content` folder
 * of the PR head. `hasEntry` looks at `main` and at the PR head.
 */
export function buildPlan(
  root: string,
  language: string,
  profile: RenderProfile,
  hasEntry: (id: string) => boolean,
): PlanItem[] {
  const tool = new AudioTool(root, language, profile);
  const plan = new Map<string, Recipe>();
  const mismatch = new Set<string>();

  const rebuild = (
    holder: Holder,
    kind: ScriptKind,
    where: string,
    choice?: { seed: number; preset: string },
  ): [string, Recipe] => {
    checkText(language, holder.script, kind, where);
    if ((holder.tts_text ?? null) !== null) checkText(language, holder.tts_text, 'tts', where);
    const refused = `Unknown preset or seed out of range in ${where}`;
    let recipe: Recipe;
    try {
      recipe = tool.recipe(holder, choice) as unknown as Recipe;
    } catch {
      throw new Error(refused); // The message of the key tool quotes the PR data.
    }
    const { seed, voice } = recipe;
    const { min, max } = profile.seeds;
    if (!Object.hasOwn(profile.presets, voice.preset) || seed < min || seed > max)
      throw new Error(refused);
    return [audioId(recipe), recipe];
  };

  for (const { path, value } of tool.items) {
    const item = value as typeof value & { type?: string; part_of_speech?: string };
    const file = path.slice(root.length + 1).replaceAll('\\', '/');
    if (item.language !== language) throw new Error(`Wrong language in ${file}`);
    const phrase = item.type === 'example' || item.part_of_speech === 'phrase';
    const holders: [Holder, ScriptKind][] = [
      [item, phrase ? 'sentence' : 'word'],
      ...(item.forms ?? []).map((form): [Holder, ScriptKind] => [form, 'word']),
    ];
    for (const [holder, kind] of holders) {
      const key = holder.audio?.[0];
      if (key === undefined) continue;
      if (typeof key !== 'string' || !KEY.test(key)) throw new Error(`Bad audio key in ${file}`);
      if (hasEntry(key)) continue;
      const [id, recipe] = rebuild(holder, kind, file);
      if (id !== key) mismatch.add(`${file}: ${key}`);
      else plan.set(key, recipe);
    }
  }
  if (tool.requests.value.language_id !== language)
    throw new Error('Wrong language in requests.json');
  for (const r of tool.requests.value.requests) {
    const holder = { script: r.text, tts_text: r.tts_text };
    const [id, recipe] = rebuild(holder, 'sentence', 'requests.json', r);
    if (!hasEntry(id)) plan.set(id, recipe);
  }

  if (mismatch.size > 0)
    throw new Error(
      'These keys differ from their rebuilt recipes. On the PR branch, set "audio" of each holder ' +
        `to [], then run: npm run content:audio -- --language ${language} --request <item-id>\n` +
        [...mismatch].join('\n'),
    );
  if (plan.size === 0) throw new Error('No requested key is without an entry. Nothing to render.');
  if (plan.size > MAX_KEYS)
    throw new Error(`${plan.size} keys to render. One import holds at most ${MAX_KEYS}.`);
  return [...plan].map(([id, recipe]) => ({ id, recipe }));
}

/** The number of keys first, then each text (ADR-0009 section 7.3). */
export function formatPlan(items: PlanItem[], action = 'render'): string {
  const rows = items.map(
    ({ id, recipe: r }, i) =>
      `${i + 1}. text: ${r.text}\n   tts_text: ${r.tts_text ?? '-'}  seed: ${r.seed}  preset: ${r.voice.preset}\n   key: ${id}`,
  );
  return [`Keys to ${action}: ${items.length}`, '', ...rows].join('\n');
}
