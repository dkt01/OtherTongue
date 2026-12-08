/** A row of a `kv` table (ADR-0002, "Local databases"). */
export interface KvRow {
  key: string;
  value: unknown;
}
