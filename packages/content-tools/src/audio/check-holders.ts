/**
 * Rules 4.8.1 to 4.8.3, 4.8.6, 4.8.10, 4.8.12, 4.8.16 and 4.8.17 of ADR-0009 section 4: the keys
 * in the content, the entries they name, and the text groups. These checks need no base.
 * Rule 4.8.3 (the key equals the hash of the recipe) is in `manifest.ts`, with the file checks.
 *
 * A retired holder (a superseded record or form) is frozen by ADR-0008, `audio` too. So it cannot
 * move to a new key, and the rules that need such a move skip it. The rules that read only the
 * holder and its own entry still apply (rules 4.8.1 and 4.8.2).
 */
import type { Report } from '../report.ts';
import { groupKey } from './holders.ts';
import type { Holder } from './holders.ts';
import type { Entry, Manifest, Placed } from './manifest.ts';

export const CLOSED = new Set(['rejected', 'superseded', 'withdrawn']);

/** The identity of a recipe for a request: text, tts_text, seed and preset (rule 4.8.6). */
export const recipeKey = (
  text: string,
  ttsText: string | null,
  seed: number,
  preset: string,
): string => JSON.stringify([text, ttsText, seed, preset]);

/** The closed entries (rejected, superseded, withdrawn) by `recipeKey`. */
export function closedRecipes(manifest: Manifest): Map<string, Entry[]> {
  const out = new Map<string, Entry[]>();
  for (const { entry } of manifest.entries.values()) {
    if (!CLOSED.has(entry.status)) continue;
    const c = entry.recipe;
    const key = recipeKey(c.text, c.tts_text, c.seed, c.voice.preset);
    out.set(key, [...(out.get(key) ?? []), entry]);
  }
  return out;
}

export function checkHolders(holders: Holder[], manifest: Manifest, report: Report): void {
  const { entries } = manifest;

  // Rules 4.8.1, 4.8.2 and 4.8.6 (first part): one holder and its own entry.
  for (const h of holders) {
    const key = h.audio[0];
    if (key === undefined) continue;
    const fail = (problem: string) => report.error(h.file, h.id, h.field, problem);
    const placed = entries.get(key);
    if (!placed) {
      if (!manifest.broken.has(key))
        fail(`the key ${key} has no entry in content/audio (rule 4.8.1)`);
      continue;
    }
    const { recipe, status } = placed.entry;
    if (recipe.text !== h.script)
      fail(`the entry has another text than script, byte for byte (rule 4.8.2)`);
    if (recipe.tts_text !== h.ttsText) fail('the entry has another tts_text (rule 4.8.2)');
    if (recipe.language_id !== h.language) fail('the entry has another language (rule 4.8.2)');
    if ((status === 'superseded' || status === 'withdrawn') && !h.retired)
      fail(`the entry is ${status}; content must not refer to it (rule 4.8.6)`);
  }

  // Rule 4.8.6 (second part): no request matches the recipe of a closed entry.
  const closed = closedRecipes(manifest);
  for (const { file, requests } of manifest.requests) {
    requests.forEach((r, i) => {
      for (const entry of closed.get(recipeKey(r.text, r.tts_text, r.seed, r.preset)) ?? [])
        report.error(
          file,
          entry.id,
          `requests[${i}]`,
          `the request matches the recipe of a ${entry.status} entry; use another seed, preset or tts_text (rule 4.8.6)`,
        );
    });
  }

  // Rule 4.8.12: a master is in at most one entry.
  const masters = new Map<string, Placed>();
  for (const placed of entries.values()) {
    const other = masters.get(placed.entry.master.sha256);
    if (other)
      report.error(
        placed.file,
        placed.entry.id,
        'master.sha256',
        `the master is also in entry ${other.entry.id} (rule 4.8.12)`,
      );
    else masters.set(placed.entry.master.sha256, placed);
  }

  // Rule 4.8.17: the target of `superseded_by`.
  for (const { file, entry } of entries.values()) {
    if (entry.superseded_by === null) continue;
    const target = entries.get(entry.superseded_by)?.entry;
    const fail = (problem: string) => report.error(file, entry.id, 'superseded_by', problem);
    if (!target) fail(`the target ${entry.superseded_by} is not an entry (rule 4.8.17)`);
    else if (
      target.recipe.language_id !== entry.recipe.language_id ||
      groupKey('', target.recipe.text) !== groupKey('', entry.recipe.text)
    )
      fail('the target is not in the same language and text group (rule 4.8.17)');
    else if (!target.reviews.some((r) => r.verdict === 'approve'))
      fail('the target has no approve record (rule 4.8.17)');
  }

  // Rules 4.8.10 and 4.8.16: one text group, one text, one key.
  const groups = new Map<string, Holder[]>();
  for (const h of holders.filter((h) => !h.retired)) {
    const key = groupKey(h.language, h.script);
    groups.set(key, [...(groups.get(key) ?? []), h]);
  }
  const approved = new Map<string, Placed[]>();
  for (const placed of entries.values()) {
    if (placed.entry.status !== 'approved') continue;
    const key = groupKey(placed.entry.recipe.language_id, placed.entry.recipe.text);
    approved.set(key, [...(approved.get(key) ?? []), placed]);
  }
  for (const [key, list] of approved) {
    if (list.length < 2) continue;
    for (const { file, entry } of list)
      report.error(
        file,
        entry.id,
        'status',
        `${list.length} entries of one text group are approved; at most one can be (rule 4.8.10)`,
      );
    approved.delete(key);
  }
  for (const [key, group] of groups) {
    const first = group[0]!;
    for (const h of group.slice(1)) {
      const same =
        h.script === first.script &&
        h.ttsText === first.ttsText &&
        (h.audio[0] ?? null) === (first.audio[0] ?? null);
      if (!same)
        report.error(
          h.file,
          h.id,
          h.field,
          `the holders of one text (${first.id}, ${h.id}) must have the same script, tts_text and audio (rule 4.8.16)`,
        );
    }
    const win = approved.get(key)?.[0]?.entry;
    if (!win) continue;
    for (const h of group) {
      if (h.audio[0] !== win.id)
        report.error(
          h.file,
          h.id,
          h.field,
          `the text has the approved entry ${win.id}, so every holder must hold that key (rule 4.8.10)`,
        );
    }
  }
}
