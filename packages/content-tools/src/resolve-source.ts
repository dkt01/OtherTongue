import type { Source } from './records.ts';

type InheritedFields = 'author' | 'licence';
type ResolvedSource<T extends Source> = Omit<T, InheritedFields> & Pick<Source, InheritedFields>;

/** Apply the author and licence defaults from a valid parent (ADR-0008, rule S2). */
export function resolveSource<T extends Source>(
  source: T,
  sourcesById: ReadonlyMap<string, Source>,
): { record: ResolvedSource<T>; parent: Source | undefined } {
  const parent = source.part_of === undefined ? undefined : sourcesById.get(source.part_of);
  if (parent === undefined || parent.language !== source.language || parent.part_of !== undefined) {
    return { record: source, parent: undefined };
  }

  const record = { ...source };
  if (record.author === undefined && parent.author !== undefined) record.author = parent.author;
  if (record.licence === undefined && parent.licence !== undefined) record.licence = parent.licence;
  return { record, parent };
}
