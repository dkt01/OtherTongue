/**
 * What a festival gets in the pack (festival spec section 5, rule 2). The pack build and the
 * festival report both use it, so that the report shows what the pack build does.
 */
import type { Corpus, Festival, Verification } from './records.ts';

/** A record that a festival needs, with its state. `missing`: no record of the right type has the ID. */
export interface NeededRecord {
  id: string;
  state: Verification['state'] | 'missing';
}

export interface FestivalStatus {
  id: string;
  kind: Festival['kind'];
  /** The `state` of the pack row. Null: the pack leaves the festival out. */
  state: 'agent-checked' | 'native-verified' | null;
  /** The `decoration` of the pack row. */
  decoration: boolean;
  /** The festival record, its note or its `name` lexeme, if it does not ship (`draft` or missing). */
  leftOutBy: NeededRecord[];
  /**
   * For the kind `decorate`: each record that is not `native-verified`, so that the decoration
   * waits. They are the festival record, its note, its `name` lexeme and its greetings. A word of
   * the note does not block the decoration (the human, 2026-12-23, Q10).
   */
  blockedBy: NeededRecord[];
}

const ships = (record: NeededRecord): boolean =>
  record.state === 'agent-checked' || record.state === 'native-verified';
const verified = (record: NeededRecord): boolean => record.state === 'native-verified';

export function festivalStatus(corpus: Corpus, festival: Festival): FestivalStatus {
  const needed = (id: string, type: string): NeededRecord => {
    const found = corpus.byId.get(id);
    const state =
      found?.rec.type === type
        ? (found.rec as { verification?: Verification }).verification?.state
        : undefined;
    return { id, state: state ?? 'missing' };
  };
  const own: NeededRecord = { id: festival.id, state: festival.verification.state };
  const note = needed(festival.culture_note, 'note');
  const name = needed(festival.name, 'lexeme');
  const greetings = festival.greetings.map((id) => needed(id, 'example'));

  const leftOutBy = [own, note, name].filter((record) => !ships(record));
  const state =
    leftOutBy.length > 0
      ? null
      : verified(own) && verified(note)
        ? 'native-verified'
        : 'agent-checked';
  const blockedBy =
    festival.kind === 'decorate'
      ? [own, note, name, ...greetings].filter((record) => !verified(record))
      : [];
  return {
    id: festival.id,
    kind: festival.kind,
    state,
    decoration: festival.kind === 'decorate' && blockedBy.length === 0,
    leftOutBy,
    blockedBy,
  };
}
