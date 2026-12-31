// The open questions of the queue: the question record of a session, the answer
// that is too old for a newer question, and the view of `queue.mjs questions`
// (docs/factory-queue.md sections 4, 6 and 8).

import { BLOCKING, oneLine, shortId } from './queue-store.mjs';

/**
 * The text of the record note with this `result_at`, or null. The note ends at
 * the first `end result` line, so a later note is not part of it.
 */
export function readRecordNote(notes, at) {
  const lines = (notes ?? '').split(/\r?\n/);
  const start = lines.lastIndexOf(`result ${at}`);
  if (start === -1) return null;
  const found = { text: '', options: [], recommendation: '' };
  for (const line of lines.slice(start + 1)) {
    if (line === 'end result') return found.text ? found : null;
    const [, key, value] = line.match(/^(Question|Option \d+|Recommendation): (.*)$/) ?? [];
    if (key === 'Question') found.text = value;
    else if (key === 'Recommendation') found.recommendation = value;
    else if (key) found.options.push(value);
  }
  return null;
}

/** The `question` record that this session wrote on the bead, or null. */
export function questionRecord(bead, sessionId) {
  const { result, result_at: at, result_session: by, result_pr: pr } = bead?.metadata ?? {};
  if (!sessionId || by !== sessionId || result !== 'question' || typeof at !== 'string') {
    return null;
  }
  const note = readRecordNote(bead.notes, at);
  return note && { ...note, at, pr: Number(pr) || null };
}

/**
 * True if a question was asked after the answer was saved, so the answer is not
 * for it. A question with no record has no time, so it does not count.
 */
export function staleAnswer(answer, bead) {
  const { result, result_at: at } = bead?.metadata ?? {};
  return Boolean(answer?.at && result === 'question' && typeof at === 'string' && at > answer.at);
}

/** The record of the question that is open now for the entry, or null. */
export function openRecord(entry, bead) {
  const record = questionRecord(bead, entry.session?.sessionId);
  if (!record) return null;
  // `old`: a new turn started after it, for example because the human answered.
  if (entry.record?.at === record.at && entry.record.phase === 'old') return null;
  if (entry.answer?.at && record.at <= entry.answer.at) return null;
  return record;
}

/** The beads that wait for this bead. */
const unblocks = (id, beads) =>
  [...beads.values()]
    .filter(
      (bead) =>
        bead.status !== 'closed' &&
        (bead.dependencies ?? []).some((d) => BLOCKING.has(d.type) && d.depends_on_id === id),
    )
    .map((bead) => bead.id)
    .sort();

/** The question of one entry, or null if it has none. */
function questionOf(entry, bead) {
  const saved =
    entry.question?.sessionId === entry.session?.sessionId ? (entry.question ?? null) : null;
  const record = openRecord(entry, bead);
  if (entry.state === 'parked') return saved ?? record;
  if (entry.state === 'failed') return saved ?? record;
  // A waiting entry whose answer no session got is queued again by the runner.
  if (entry.answer && !entry.answer.got && !staleAnswer(entry.answer, bead)) return null;
  if (record) return { ...record, structured: true };
  return saved ?? { structured: false, at: entry.added, log: null };
}

/** The open questions of `waiting`, `parked` and `failed` entries, oldest first. */
export function openQuestions(queue, beads) {
  return queue.entries
    .filter((e) => ['waiting', 'parked', 'failed'].includes(e.state))
    .flatMap((entry) => {
      const bead = beads.get(entry.bead);
      const question = questionOf(entry, bead);
      if (!question) return [];
      return [
        {
          bead: entry.bead,
          title: bead?.title ?? '',
          state: entry.state,
          session: entry.session?.id ?? null,
          waitingFor: question.waitingFor ?? null,
          structured: question.structured !== false,
          at: question.at,
          text: question.text ?? null,
          options: question.options ?? [],
          recommendation: question.recommendation ?? null,
          log: question.log ?? null,
          pr: entry.pr ?? question.pr ?? null,
          unblocks: unblocks(entry.bead, beads),
        },
      ];
    })
    .sort((a, b) => String(a.at).localeCompare(String(b.at)));
}

function questionLines(q) {
  if (q.structured) {
    return [
      `  Question: ${q.text}`,
      ...q.options.map((option, i) => `  Option ${i + 1}: ${option}`),
      `  Recommendation: ${q.recommendation || 'none'}`,
    ];
  }
  let where = 'The session saved no log.';
  if (q.log) where = `The end of the session log (private, keep it local): ${q.log}`;
  else if (q.state === 'waiting' && q.session) where = `Read it with: claude logs ${q.session}`;
  return [`  Question: not structured. ${where}`, '  Options: none', '  Recommendation: none'];
}

/** The text of `queue.mjs questions`. */
export function formatQuestions(questions) {
  if (!questions.length) return 'No open question.';
  return questions
    .map((q) => {
      const answer =
        q.state === 'waiting'
          ? q.session && `claude attach ${q.session}`
          : `node scripts/queue.mjs answer ${shortId(q.bead)} --file <path>`;
      return [
        `${shortId(q.bead)} (${q.state}) ${q.title}`,
        ...questionLines(q),
        ...(q.waitingFor ? [`  Waits for: ${q.waitingFor}`] : []),
        `  PR: ${q.pr ? `#${q.pr}` : 'none'}`,
        `  The answer unblocks: ${q.unblocks.map(shortId).join(', ') || 'no other bead'}`,
        ...(answer ? [`  Answer: ${answer}`] : []),
      ]
        .map((line) => `${line.match(/^ */)[0]}${oneLine(line)}`)
        .join('\n');
    })
    .join('\n\n');
}
