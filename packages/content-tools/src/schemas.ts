import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import Ajv2020 from 'ajv/dist/2020.js';
import type { ErrorObject, ValidateFunction } from 'ajv/dist/2020.js';
import type { ContentError } from './errors.ts';

/** Schema names, equal to the file names in `content/schema/v1/` without `.json`. */
export const RECORD_SCHEMAS = [
  'lexeme',
  'example',
  'kin-rule',
  'source',
  'language',
  'track',
  'unit',
  'lesson',
  'note',
  'festival',
] as const;
export const SINGLETON_SCHEMAS = ['reviewers', 'tags'] as const;
export type SchemaName = (typeof RECORD_SCHEMAS)[number] | (typeof SINGLETON_SCHEMAS)[number];

export interface SchemaSet {
  validate(name: SchemaName, data: unknown): Omit<ContentError, 'file' | 'id'>[];
}

// Ajv ships CommonJS. Under Node ESM the default import is the class itself.
const AjvClass = Ajv2020 as unknown as typeof Ajv2020.default;

/** The Ajv options of every schema check: the content schemas and the review portal schemas. */
export function newAjv(): InstanceType<typeof AjvClass> {
  return new AjvClass({ allErrors: true, strict: true, strictRequired: false });
}

export function loadSchemas(schemaDir: string): SchemaSet {
  const ajv = newAjv();
  for (const f of readdirSync(schemaDir).filter((n) => n.endsWith('.json'))) {
    ajv.addSchema(JSON.parse(readFileSync(join(schemaDir, f), 'utf8')) as object);
  }
  const validators = new Map<SchemaName, ValidateFunction>();
  for (const name of [...RECORD_SCHEMAS, ...SINGLETON_SCHEMAS]) {
    const v = ajv.getSchema(`${name}.json`);
    if (!v) throw new Error(`Schema ${name}.json is missing in ${schemaDir}`);
    validators.set(name, v);
  }
  return {
    validate(name, data) {
      const v = validators.get(name);
      if (!v) throw new Error(`Unknown schema ${name}`);
      if (v(data)) return [];
      return toProblems(v.errors ?? []);
    },
  };
}

/** Turn an Ajv instance path (`/forms/0/kind`) into `forms[0].kind`. */
export function fieldPath(instancePath: string, extra?: string): string {
  const parts = instancePath === '' ? [] : instancePath.slice(1).split('/');
  let out = '';
  for (const raw of [...parts, ...(extra === undefined ? [] : [extra])]) {
    const p = raw.replaceAll('~1', '/').replaceAll('~0', '~');
    out += /^[0-9]+$/.test(p) ? `[${p}]` : out === '' ? p : `.${p}`;
  }
  return out;
}

function describe(e: ErrorObject): { field: string; problem: string } | null {
  const p = e.params as Record<string, unknown>;
  switch (e.keyword) {
    case 'if':
      return null; // the `then` branch already reports the real problem
    case 'required':
      return {
        field: fieldPath(e.instancePath, String(p.missingProperty)),
        problem: 'missing required field',
      };
    case 'additionalProperties':
      return {
        field: fieldPath(e.instancePath, String(p.additionalProperty)),
        problem: 'unknown field (the schema allows listed fields only)',
      };
    case 'enum':
      return {
        field: fieldPath(e.instancePath),
        problem: `value is not allowed; expected one of: ${(p.allowedValues as unknown[]).map(String).join(', ')}`,
      };
    case 'const':
      return {
        field: fieldPath(e.instancePath),
        problem: `must be ${JSON.stringify(p.allowedValue)}`,
      };
    case 'type':
      return { field: fieldPath(e.instancePath), problem: `must be of type ${String(p.type)}` };
    case 'pattern':
      return {
        field: fieldPath(e.instancePath),
        problem: `value does not match the pattern ${String(p.pattern)}`,
      };
    case 'false schema':
      // A field that an `if` rule forbids: today, 4 fields of a `note-only` festival.
      return {
        field: fieldPath(e.instancePath),
        problem:
          'the field is not allowed in this record: another field forbids it (a festival of the kind "note-only" has no skin, list_order, notice_en or look_en)',
      };
    default:
      return { field: fieldPath(e.instancePath), problem: e.message ?? e.keyword };
  }
}

function toProblems(errors: ErrorObject[]): Omit<ContentError, 'file' | 'id'>[] {
  const seen = new Set<string>();
  const out: Omit<ContentError, 'file' | 'id'>[] = [];
  for (const e of errors) {
    const d = describe(e);
    if (!d) continue;
    const key = `${d.field}\u0000${d.problem}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(d);
  }
  return out;
}
