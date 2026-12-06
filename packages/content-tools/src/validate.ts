import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ContentError } from './errors.ts';
import { discover, TYPE_FOLDERS } from './layout.ts';
import type { RecordFile } from './layout.ts';
import { loadSchemas, RECORD_SCHEMAS } from './schemas.ts';
import type { SchemaName } from './schemas.ts';

export interface ValidateOptions {
  /** The `content/` folder. */
  root: string;
  /** Folder with the JSON Schema files. Default: `<root>/schema/v1`. */
  schemaDir?: string;
}

export interface ValidateResult {
  errors: ContentError[];
  filesChecked: number;
}

/** Find `\uXXXX` escapes of code points above U+007F in raw JSON text (ADR-0008 section 1, rule 3). */
export function findUnicodeEscapes(raw: string): string[] {
  const found: string[] = [];
  // Consume backslash pairs so that `\\u00e9` (an escaped backslash) is not a false hit.
  for (const m of raw.matchAll(/\\(?:u([0-9a-fA-F]{4})|[\s\S])/g)) {
    const hex = m[1];
    if (hex !== undefined && parseInt(hex, 16) > 0x7f) found.push(`\\u${hex}`);
  }
  return found;
}

function stem(rel: string): string {
  return (rel.split('/').pop() ?? rel).replace(/\.json$/, '');
}

function asRecord(v: unknown): Record<string, unknown> | null {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
    ? (v as Record<string, unknown>)
    : null;
}

function schemaFor(file: RecordFile, data: Record<string, unknown> | null): SchemaName {
  const known: readonly string[] = RECORD_SCHEMAS;
  if (file.folder === 'root') return stem(file.rel) as SchemaName;
  if (data && typeof data.type === 'string' && known.includes(data.type)) {
    return data.type as SchemaName;
  }
  return file.folder === 'language' ? 'language' : (TYPE_FOLDERS[file.folder] as SchemaName);
}

export function validateContent(opts: ValidateOptions): ValidateResult {
  const schemas = loadSchemas(opts.schemaDir ?? join(opts.root, 'schema', 'v1'));
  const errors: ContentError[] = [];
  const { files, problems } = discover(opts.root);
  for (const p of problems) {
    errors.push({ file: p.rel, id: stem(p.rel), field: '', problem: p.problem });
  }

  const versions: { file: string; id: string; version: unknown }[] = [];

  for (const file of files) {
    const fail = (id: string, field: string, problem: string) =>
      errors.push({ file: file.rel, id, field, problem });
    const buf = readFileSync(file.abs);
    const raw = buf.toString('utf8');
    let id = stem(file.rel);

    if (buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf) {
      fail(id, '', 'file starts with a byte order mark; use UTF-8 without BOM');
    }
    const escapes = findUnicodeEscapes(raw);
    if (escapes.length > 0) {
      fail(
        id,
        '',
        `contains ${escapes.length} escaped non-ASCII character(s) such as ${escapes[0]}; write the characters as they are`,
      );
    }

    let data: unknown;
    try {
      data = JSON.parse(raw);
    } catch (e) {
      fail(id, '', `invalid JSON: ${(e as Error).message}`);
      continue;
    }
    const rec = asRecord(data);
    if (rec && typeof rec.id === 'string') id = rec.id;
    if (rec && 'schema_version' in rec)
      versions.push({ file: file.rel, id, version: rec.schema_version });

    for (const p of schemas.validate(schemaFor(file, rec), data)) {
      fail(id, p.field, p.problem);
    }

    // Layout checks that need the parsed record (ADR-0008 section 1, rules 2 and 6).
    if (rec && file.folder !== 'root') {
      if (file.folder === 'language') {
        if (typeof rec.language === 'string' && rec.language !== file.language) {
          fail(id, 'language', `must equal the folder name "${file.language}"`);
        }
        if (typeof rec.id === 'string' && rec.id !== file.language) {
          fail(id, 'id', `language record ID must equal the folder name "${file.language}"`);
        }
      } else {
        if (typeof rec.id === 'string' && rec.id !== stem(file.rel)) {
          fail(id, 'id', `must equal the file name "${stem(file.rel)}"`);
        }
        const want = TYPE_FOLDERS[file.folder];
        if (typeof rec.type === 'string' && rec.type !== want) {
          fail(id, 'type', `a file in ${file.folder}/ must have type "${want}"`);
        }
        if (typeof rec.language === 'string' && rec.language !== file.language) {
          fail(id, 'language', `must equal the folder name "${file.language}"`);
        }
      }
    }
  }

  // One schema version for all files (ADR-0008 section 13, rule 2).
  const counts = new Map<string, number>();
  for (const v of versions) {
    const k = JSON.stringify(v.version);
    counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  if (counts.size > 1) {
    const [common] =
      [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0] ?? [];
    for (const v of versions) {
      if (JSON.stringify(v.version) !== common) {
        errors.push({
          file: v.file,
          id: v.id,
          field: 'schema_version',
          problem: `mixed schema versions: this file has ${JSON.stringify(v.version)}, most files have ${common}`,
        });
      }
    }
  }

  return { errors, filesChecked: files.length };
}
