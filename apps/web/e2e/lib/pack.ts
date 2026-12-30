/**
 * Builds a content pack for the tests, in the shape of a built `pack.json`. The browser tests
 * (course.ts) and the TalkBack tests (screenreader/talkback/stub.ts) serve it to the installer.
 */
import { createHash } from 'node:crypto';
import { PACK_ID } from '../../src/lib/packs/id';

/** The lists that `pack.json` keeps next to `items`, by the row type that the installer adds. */
const LISTS = {
  track: 'tracks',
  unit: 'units',
  lesson: 'lessons',
  note: 'notes',
  festival: 'festivals',
} as const;

/** Clip files by path. A clip is synthetic unless it is given as `{ body, synthetic: false }`. */
export type Clips = Record<string, Buffer | { body: Buffer; synthetic: false }>;

/**
 * `manifest.json` and `pack.json` of one version of the pack: lexemes and examples in `items`, and
 * the course records in their own lists, with no `type`.
 */
export function buildPack(
  records: readonly { id: string; type?: unknown }[],
  version: number,
  files: Clips = {},
) {
  const items = records.filter((r) => !Object.hasOwn(LISTS, r.type as string));
  const lists = Object.entries(LISTS).map(([type, list]) => [
    list,
    records.filter((r) => r.type === type).map((record) => ({ ...record, type: undefined })),
  ]);
  const identity = { packId: PACK_ID, version, schemaVersion: 1 };
  const pack = JSON.stringify({ ...identity, items, ...Object.fromEntries(lists) });
  const manifest = JSON.stringify({
    ...identity,
    minAppVersion: '0.1.0',
    byteLength: Buffer.byteLength(pack),
    sha256: createHash('sha256').update(pack).digest('hex'),
    itemCount: items.length,
    files: Object.entries(files).map(([path, file]) => {
      const { body, synthetic } = 'body' in file ? file : { body: file, synthetic: true };
      return {
        path,
        byteLength: body.length,
        sha256: createHash('sha256').update(body).digest('hex'),
        ...(synthetic ? {} : { synthetic }),
      };
    }),
  });
  return { manifest, pack };
}
