/** Bring a record of the base to the schema version of the head (ADR-0008 section 13, rule 5). */
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';

type Json = Record<string, unknown>;

/** The folder of the migration scripts. It does not exist until the first breaking change. */
export const MIGRATIONS_DIR = fileURLToPath(new URL('../migrations', import.meta.url));

// `require` loads an ES module synchronously, so the validator can stay synchronous.
const load = createRequire(import.meta.url);

const pad = (version: number) => String(version).padStart(4, '0');

/**
 * Apply the forward scripts, one version at a time, until `record` has the schema version `to`.
 * Each script is `<from>-to-<to>.ts` and exports `migrate(record)`, which returns the new record,
 * with its new `schema_version`. `problem` says why this is not possible.
 */
export function migrateRecord(
  record: Json,
  to: unknown,
  dir: string = MIGRATIONS_DIR,
): { record: Json } | { problem: string } {
  const from = record.schema_version;
  if (from === to) return { record };
  const change = `the base has schema_version ${JSON.stringify(from)} and the head has ${JSON.stringify(to)}`;
  if (!Number.isSafeInteger(from) || !Number.isSafeInteger(to) || (from as number) > (to as number))
    return { problem: `${change}; no forward migration script can do this` };
  let current = structuredClone(record);
  for (let v = from as number; v < (to as number); v++) {
    const name = `${pad(v)}-to-${pad(v + 1)}.ts`;
    const path = join(dir, name);
    // Messages go into CI logs, so they do not show where the repository is on the machine.
    const shown = `${basename(dir)}/${name}`;
    if (!existsSync(path)) {
      return {
        problem: `${change}; the forward migration script ${shown} does not exist`,
      };
    }
    const { migrate } = load(path) as { migrate?: (record: Json) => Json };
    if (typeof migrate !== 'function') throw new Error(`${name} does not export "migrate"`);
    current = migrate(current);
    const got = (current as Json | undefined)?.schema_version;
    if (got !== v + 1) {
      return {
        problem: `${change}; the forward migration script ${shown} returned schema_version ${JSON.stringify(got)}, not ${v + 1}`,
      };
    }
  }
  return { record: current };
}
