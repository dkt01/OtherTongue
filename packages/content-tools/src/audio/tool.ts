import {
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { audioId } from './key.ts';
import { parseBatch } from './batch.ts';

type Json = Record<string, unknown>;
type Holder = { script: string; tts_text?: string | null; audio?: string[] };
type Item = Holder & { id: string; language: string; forms?: Holder[] };
export type Entry = {
  id: string;
  recipe: Json;
  status: string;
  superseded_by: string | null;
  reviews: Json[];
  master: { sha256: string };
  renditions: { sha256: string }[];
};
export type Profile = { recipe: Json; default_preset: string; presets: Record<string, Json> };
type Request = { text: string; tts_text: string | null; seed: number; preset: string };
type Override = { text: string; seed: number; preset: string };
type File<T> = { path: string; value: T };

export const read = <T>(path: string): T => {
  if (!lstatSync(path).isFile()) throw new Error(`Not a regular file: ${path}`);
  return JSON.parse(readFileSync(path, 'utf8')) as T;
};
export const textGroup = (text: string) => text.replace(/[\u200c\u200d]/g, '');
const hint = (holder: Holder) => holder.tts_text ?? null;
const closed = new Set(['rejected', 'withdrawn', 'superseded']);
// Check each existing component, including the content root, before reads and writes.
/** The one entry of a master. */
export function entryOfMaster(entries: Entry[], master: string): Entry {
  const matches = entries.filter((e) => e.master.sha256 === master);
  if (matches.length !== 1) throw new Error(`Unknown or duplicate master: ${master}`);
  return matches[0]!;
}

export function safePath(root: string, path: string): void {
  const base = resolve(root);
  const target = resolve(path);
  const rel = relative(base, target);
  if (rel === '..' || rel.startsWith(`..${sep}`) || isAbsolute(rel))
    throw new Error(`Path outside content root: ${path}`);
  let current = base;
  for (const component of ['', ...rel.split(sep).filter(Boolean)]) {
    if (component) current = join(current, component);
    try {
      if (lstatSync(current).isSymbolicLink())
        throw new Error(`Unexpected symbolic link: ${current}`);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    }
  }
}
export const files = (dir: string): string[] => {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isSymbolicLink()) throw new Error(`Unexpected symbolic link: ${path}`);
    return entry.isDirectory() ? files(path) : entry.name.endsWith('.json') ? [path] : [];
  });
};

/** In-memory changes are flushed only after the whole operation succeeds. */
export class AudioTool {
  items: File<Item>[];
  private entries: File<Entry>[];
  requests: File<{ language_id: string; requests: Request[] }>;
  private overrides: Override[];
  private profile: Profile;
  private original = new Map<string, string>();
  private root: string;
  private language: string;

  constructor(root: string, language: string, profile: Profile) {
    if (!/^[a-z]{2,3}$/.test(language)) throw new Error('Invalid language ID');
    this.root = resolve(root);
    this.language = language;
    this.profile = profile;
    for (const path of [
      join(root, language, 'lexemes'),
      join(root, language, 'examples'),
      join(root, 'audio', language, 'entries'),
      join(root, 'audio', language, 'requests.json'),
      join(root, 'audio', language, 'overrides.json'),
    ])
      safePath(this.root, path);
    this.items = ['lexemes', 'examples'].flatMap((folder) =>
      files(join(root, language, folder)).map((path) => ({ path, value: read<Item>(path) })),
    );
    const audio = join(root, 'audio', language);
    this.entries = files(join(audio, 'entries')).map((path) => ({
      path,
      value: read<Entry>(path),
    }));
    const requestPath = join(audio, 'requests.json');
    this.requests = {
      path: requestPath,
      value: existsSync(requestPath) ? read(requestPath) : { language_id: language, requests: [] },
    };
    const overridePath = join(audio, 'overrides.json');
    this.overrides = existsSync(overridePath)
      ? read<{ overrides: Override[] }>(overridePath).overrides
      : [];
    for (const file of [...this.items, ...this.entries, this.requests]) {
      this.original.set(file.path, JSON.stringify(file.value));
    }
  }

  private holders(): Holder[] {
    return this.items.flatMap(({ value }) => [value, ...(value.forms ?? [])]);
  }

  private group(text: string): Holder[] {
    return this.holders().filter((h) => textGroup(h.script) === textGroup(text));
  }

  private entry(id: string): Entry | undefined {
    return this.entries.find(({ value }) => value.id === id)?.value;
  }

  recipe(
    holder: Holder,
    override: { seed: number; preset: string } | undefined = this.overrides.find(
      (o) => o.text === holder.script,
    ),
  ): Json {
    const preset = override?.preset ?? this.profile.default_preset;
    const voice = this.profile.presets[preset];
    if (!voice) throw new Error(`Unknown preset: ${preset}`);
    if (
      !Number.isInteger(override?.seed ?? 0) ||
      (override?.seed ?? 0) < 0 ||
      (override?.seed ?? 0) > 99
    ) {
      throw new Error('Seed must be an integer from 0 to 99');
    }
    return {
      ...this.profile.recipe,
      language_id: this.language,
      text: holder.script,
      tts_text: hint(holder),
      voice: { preset, ...voice },
      seed: override?.seed ?? 0,
    };
  }

  sync(): void {
    for (const holder of this.holders()) {
      const id = holder.audio?.[0];
      if (!id) continue;
      const entry = this.entry(id);
      if (
        entry &&
        (entry.status === 'withdrawn' ||
          entry.recipe.text !== holder.script ||
          (entry.recipe.tts_text ?? null) !== hint(holder))
      )
        holder.audio = [];
    }
  }

  request(ids: string[]): void {
    this.sync();
    for (const id of ids) {
      const item = this.items.find(({ value }) => value.id === id)?.value;
      if (!item) throw new Error(`Unknown item: ${id}`);
      for (const holder of [item, ...(item.forms ?? [])]) {
        if (holder.audio?.length) continue;
        const group = this.group(holder.script);
        if (group.some((h) => hint(h) !== hint(holder)))
          throw new Error(`Conflicting tts_text: ${holder.script}`);
        if (group.some((h) => h.script !== holder.script)) {
          throw new Error(`Text group has different joiners: ${holder.script}`);
        }
        const approvedEntries = this.entries.filter(
          ({ value }) =>
            value.status === 'approved' &&
            textGroup(String(value.recipe.text)) === textGroup(holder.script),
        );
        if (approvedEntries.length > 1)
          throw new Error(`More than one approved entry for: ${holder.script}`);
        const approved = approvedEntries[0]?.value;
        const existing = group.flatMap((h) => h.audio ?? [])[0];
        const key = approved?.id ?? existing ?? audioId(this.recipe(holder));
        const other = group.flatMap((h) => h.audio ?? []).find((id) => id !== key);
        if (other) throw new Error(`Run first: --replace ${other} --with ${key}`);
        const entry = this.entry(key);
        if (entry && closed.has(entry.status)) throw new Error(`Closed audio ID: ${key}`);
        if (entry && entry.recipe.text !== holder.script)
          throw new Error(`Audio recipe does not match holder: ${key}`);
        for (const h of group)
          if (!h.audio?.length) {
            h.audio = [key];
            if (entry) h.tts_text = (entry.recipe.tts_text as string | null) ?? null;
          }
      }
    }
  }

  regenerate(oldId: string): void {
    const old = this.entry(oldId);
    if (!old || old.status === 'approved') throw new Error(`Cannot regenerate: ${oldId}`);
    const holders = this.holders().filter((h) => h.audio?.[0] === oldId);
    if (!holders.length) throw new Error(`No holders for: ${oldId}`);
    if (
      holders.some(
        (holder) => holder.script !== old.recipe.text || hint(holder) !== hint(holders[0]!),
      )
    )
      throw new Error(`Conflicting holders for: ${oldId}`);
    const key = audioId(this.recipe(holders[0] as Holder));
    const replacement = this.entry(key);
    if (replacement && closed.has(replacement.status)) throw new Error(`Closed audio ID: ${key}`);
    for (const holder of holders) holder.audio = [key];
  }

  private dropRequests(entry: Entry): Request[] {
    const recipe = entry.recipe;
    const voice = recipe.voice as Json;
    const matches = (r: Request) =>
      r.text === recipe.text &&
      r.tts_text === (recipe.tts_text ?? null) &&
      r.seed === recipe.seed &&
      r.preset === voice.preset;
    const removed = this.requests.value.requests.filter(matches);
    this.requests.value.requests = this.requests.value.requests.filter((r) => !matches(r));
    return removed;
  }

  replace(oldId: string, candidateId: string): void {
    const old = this.entry(oldId);
    const candidate = this.entry(candidateId);
    if (
      !old ||
      !candidate ||
      old === candidate ||
      candidate.status !== 'approved' ||
      old.recipe.language_id !== candidate.recipe.language_id ||
      textGroup(String(old.recipe.text)) !== textGroup(String(candidate.recipe.text))
    ) {
      throw new Error('Replacement must be an approved entry in the same text group');
    }
    const holders = this.holders().filter((h) => h.audio?.[0] === oldId);
    if (holders.some((holder) => holder.script !== candidate.recipe.text))
      throw new Error('Replacement recipe does not match holder text');
    for (const holder of holders) {
      holder.audio = [candidateId];
      holder.tts_text = (candidate.recipe.tts_text as string | null) ?? null;
    }
    if (old.status === 'approved') {
      old.status = 'superseded';
      old.superseded_by = candidateId;
      this.dropRequests(old);
    }
  }

  record(batch: string, date: string): string[] {
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      Number.isNaN(Date.parse(date)) ||
      new Date(date).toISOString().slice(0, 10) !== date
    )
      throw new Error('Invalid review date');
    if (!/^[a-zA-Z0-9_-]+$/.test(batch)) throw new Error('Invalid batch name');
    const path = join(this.root, 'review', `${batch}.md`);
    safePath(this.root, path);
    const reviewersPath = join(this.root, 'reviewers.json');
    safePath(this.root, reviewersPath);
    const entries = this.entries.map(({ value }) => value);
    const entryFor = (master: string) => entryOfMaster(entries, master);
    const parsed = parseBatch(readFileSync(path, 'utf8'), (master) =>
      textGroup(String(entryFor(master).recipe.text)),
    );
    if (!existsSync(reviewersPath))
      throw new Error('reviewers.json not found; record needs a native-speaker reviewer list');
    const reviewers = read<{ reviewers: { id: string; kind: string; languages: string[] }[] }>(
      reviewersPath,
    );
    if (
      !reviewers.reviewers.some(
        (r) =>
          r.id === parsed.reviewer &&
          r.kind === 'native-speaker' &&
          r.languages.includes(this.language),
      )
    )
      throw new Error(`Invalid native speaker reviewer: ${parsed.reviewer}`);
    const masters = new Map<string, Set<string>>();
    for (const row of parsed.rows) {
      const group = textGroup(String(entryFor(row.master).recipe.text));
      masters.set(group, (masters.get(group) ?? new Set()).add(row.master));
    }
    for (const row of parsed.rows) {
      const entry = entryFor(row.master);
      if (entry.reviews.some((r) => r.batch === batch && r.item === row.id))
        throw new Error(`Record already exists: ${row.id}`);
      const same = masters.get(textGroup(String(entry.recipe.text)));
      if (same && same.size > 1 && row.choices !== 'pick / reject')
        throw new Error(`Several masters of one text group need pick / reject: ${row.id}`);
      if (!entry.renditions.some((r) => r.sha256 === row.rendition))
        throw new Error(`Unknown rendition in ${row.id}`);
      const approved = entry.status === 'approved';
      if ((row.choices === 'approve / withdraw') !== approved)
        throw new Error(`Invalid choices for ${row.id}: ${entry.status}`);
    }
    const output: string[] = [];
    let withdrew = false;
    for (const row of parsed.records) {
      const entry = entryFor(row.master);
      if (
        (row.verdict === 'withdraw' && entry.status !== 'approved') ||
        (row.verdict === 'reject' &&
          !['screened', 'screen-borderline', 'screen-failed'].includes(entry.status)) ||
        (row.verdict === 'approve' &&
          !['screened', 'screen-borderline', 'screen-failed', 'approved'].includes(entry.status))
      ) {
        throw new Error(`Invalid status for ${row.id}: ${entry.status}`);
      }
      const record: Json = {
        verdict: row.verdict,
        reviewer: parsed.reviewer,
        batch,
        item: row.id,
        date,
      };
      if (row.verdict !== 'withdraw') {
        record.scores = { correct_sounds: row.correct, natural: row.natural };
        record.wrong_sound = row.wrong;
      }
      record.master_sha256 = row.master;
      record.rendition_sha256 = row.rendition;
      entry.reviews.push(record);
      entry.status =
        row.verdict === 'approve'
          ? 'approved'
          : row.verdict === 'reject'
            ? 'rejected'
            : 'withdrawn';
      if (row.turned)
        output.push(
          `Turned negative: ${row.id}, correct=${row.correct}, natural=${row.natural}, wrong_sound=${row.wrong}`,
        );
      if (row.verdict !== 'approve') {
        if (row.verdict === 'withdraw') withdrew = true;
        for (const request of this.dropRequests(entry))
          output.push(`Removed request: ${JSON.stringify(request)}`);
        if (row.verdict === 'reject') {
          const holders = this.items
            .filter(({ value }) =>
              [value, ...(value.forms ?? [])].some((h) => h.audio?.[0] === entry.id),
            )
            .map(({ value }) => value.id);
          output.push(`--request --replace ${entry.id}; holders: ${holders.join(', ') || 'none'}`);
        }
      } else {
        const holders = this.group(String(entry.recipe.text));
        const otherApproved = this.entries
          .map(({ value }) => value)
          .filter(
            (other) =>
              other.status === 'approved' &&
              textGroup(String(other.recipe.text)) === textGroup(String(entry.recipe.text)),
          )
          .map((other) => other.id);
        for (const id of new Set([
          ...holders.flatMap((holder) => holder.audio ?? []),
          ...otherApproved,
        ])) {
          if (id !== entry.id) output.push(`--replace ${id} --with ${entry.id}`);
        }
        if (holders.some((holder) => !holder.audio?.length)) {
          const ids = this.items
            .filter(({ value }) =>
              [value, ...(value.forms ?? [])].some((h) => holders.includes(h) && !h.audio?.length),
            )
            .map(({ value }) => value.id);
          output.push(`--request ${ids.join(' ')}`);
        }
      }
    }
    if (withdrew) this.sync();
    return output;
  }

  save(): void {
    for (const file of [...this.items, ...this.entries, this.requests])
      safePath(this.root, file.path);
    for (const file of [...this.items, ...this.entries, this.requests]) {
      if (this.original.get(file.path) === JSON.stringify(file.value)) continue;
      const content = JSON.stringify(file.value, null, 2) + '\n';
      mkdirSync(dirname(file.path), { recursive: true });
      writeFileSync(file.path, content, 'utf8');
    }
  }
}
