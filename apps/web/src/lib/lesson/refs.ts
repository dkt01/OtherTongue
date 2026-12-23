/** Resolves the refs of lesson steps. A ref is a lexeme, form or example ID (ADR-0010 section 3). */
import type {
  ContentRecord,
  ExampleRecord,
  FormRecord,
  LexemeRecord,
  NoteRecord,
  Quiz,
  Step,
} from './types';

export type Item =
  | { kind: 'lexeme'; lexeme: LexemeRecord; spellings: LexemeRecord }
  | { kind: 'form'; lexeme: LexemeRecord; spellings: FormRecord }
  | { kind: 'example'; spellings: ExampleRecord };

export interface RecordIndex {
  items: Map<string, Item>;
  notes: Map<string, NoteRecord>;
}

export function indexRecords(records: readonly ContentRecord[]): RecordIndex {
  const items = new Map<string, Item>();
  const notes = new Map<string, NoteRecord>();
  for (const record of records) {
    if (record.type === 'note') {
      notes.set(record.id, record);
    } else if (record.type === 'example') {
      items.set(record.id, { kind: 'example', spellings: record });
    } else {
      items.set(record.id, { kind: 'lexeme', lexeme: record, spellings: record });
      for (const form of record.forms ?? []) {
        items.set(form.id, { kind: 'form', lexeme: record, spellings: form });
      }
    }
  }
  return { items, notes };
}

/** The refs that a quiz asks for: its target, or each item of its pairs. Choices do not count. */
export function askedRefs(quiz: Quiz): string[] {
  return quiz.type === 'matching' ? quiz.pairs : [quiz.target];
}

/** The item refs that a step names. A note step names its note, not an item. */
export function stepItemRefs(step: Step): string[] {
  if (step.kind === 'present') return step.items;
  if (step.kind === 'note') return [];
  const quiz = step.quiz;
  switch (quiz.type) {
    case 'recognition':
    case 'listening':
      return [quiz.target, ...quiz.choices];
    case 'recall':
    case 'typing':
      return [quiz.target, ...(quiz.accepts ?? [])];
    case 'matching':
      return quiz.pairs;
    case 'tracing':
      return [quiz.target];
  }
}

/**
 * The IDs that a step needs and the records do not have, each named once. For a missing lesson ref,
 * the caller refuses to start. For a missing due-review ref, the caller drops that step.
 */
export function missingRefs(step: Step, index: RecordIndex): string[] {
  let refs = stepItemRefs(step);
  if (step.kind === 'note') {
    const note = index.notes.get(step.note);
    if (!note) return [step.note];
    refs = note.items;
  }
  return [...new Set(refs.filter((ref) => !index.items.has(ref)))];
}
