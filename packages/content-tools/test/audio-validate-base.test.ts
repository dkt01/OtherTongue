/** The audio validator rules of ADR-0009 section 4 that compare with a base (bead OtherTongue-6l7.43). */
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import {
  addClip,
  APPROVE,
  batchFile,
  FILLERS,
  makeClip,
  masterOf,
  NAME,
  pairRows,
  REJECT,
  review,
  rowId,
  scenario,
  sha,
} from './audio-helpers.ts';
import type { Answer, Clip } from './audio-helpers.ts';
import { compare } from './base-helpers.ts';
import { FILES, rec } from './helpers.ts';
import type { Json, Tree } from './helpers.ts';

const path = (name = NAME) => `review/${name}.md`;
const text = (tree: Tree, name = NAME) => tree.get(path(name)) as string;
const entry = (tree: Tree, clip: Clip) => tree.get(clip.path) as Json;

function assertSome(lines: string[], pattern: RegExp) {
  assert.ok(
    lines.some((l) => pattern.test(l)),
    `no error matches ${pattern}:\n${lines.join('\n')}`,
  );
}

/** The base has the entries and an open batch file (the PR before the speaker answers). */
const open = (base: Tree) => void scenario(base);
/** The base has the answers and the records (the PR after the speaker answered). */
const approved = (base: Tree) => void scenario(base, { answers: APPROVE, records: true });

describe('new entries (rule 4.8.11)', () => {
  test('a new entry before review passes', () => {
    const result = compare((head) => void addClip(head, makeClip('చేప')));
    assert.deepEqual(result.errorLines, []);
  });

  test('a new entry that is approved, or has a record, fails', () => {
    const result = compare((head) => void addClip(head, makeClip('చేప', { status: 'approved' })));
    assertSome(result.errorLines, /a new entry has the status generated.*rule 4\.8\.11/);
  });

  test('a new entry that has a record fails, also with a before-review status (rule 4.8.11)', () => {
    const clip = makeClip('చేప');
    const result = compare((head) => {
      clip.entry.reviews = [review(clip, NAME, rowId('A1', 1))];
      addClip(head, clip);
    });
    assertSome(result.errorLines, /a new entry has the status generated.*rule 4\.8\.11/);
  });
});

describe('the machine part and the records (section 6, rules 1 and 2)', () => {
  test('a new rendition passes', () => {
    const clip = makeClip('చేప');
    const result = compare(
      (head) => {
        const e = head.get(clip.path) as Json;
        e.renditions = [
          ...(e.renditions as Json[]),
          { profile: 'aac-v1', sha256: sha('new'), bytes: 9 },
        ];
      },
      (base) => void base.set(clip.path, clip.entry),
    );
    assert.deepEqual(result.errorLines, []);
  });

  test('a screening result that is added to a generated entry passes', () => {
    const clip = makeClip('చేప');
    const result = compare(
      (head) => {
        head.set(clip.path, clip.entry);
      },
      (base) => {
        base.set(clip.path, { ...clip.entry, screening: null, status: 'generated' });
      },
    );
    assert.deepEqual(result.errorLines, []);
  });

  test('a changed master, recipe, rendition or screening fails', () => {
    const clip = makeClip('చేప');
    const base = (b: Tree) => void b.set(clip.path, clip.entry);
    const change = (edit: (e: Json) => void) =>
      compare((head) => edit(head.get(clip.path) as Json), base).errorLines;
    assertSome(
      change((e) => ((e.master as Json).bytes = 1)),
      /master of an entry does not change.*section 6, rule 1/,
    );
    assertSome(
      change((e) => ((e.rendered as Json).run_id = '2')),
      /rendered of an entry does not change/,
    );
    assertSome(
      change((e) => ((e.renditions as Json[])[0]!.bytes = 1)),
      /a rendition is never removed or changed/,
    );
    assertSome(
      change((e) => ((e.screening as Json).cer = '0.10')),
      /screening changes only from null to a result/,
    );
  });

  test('a record that is changed or removed fails', () => {
    const removed = compare((head) => {
      const [first] = scenarioClips(head);
      entry(head, first!).reviews = [];
    }, approved);
    assertSome(
      removed.errorLines,
      /a review record is never changed or removed.*section 6, rule 2/,
    );
    const changed = compare((head) => {
      const [first] = scenarioClips(head);
      ((entry(head, first!).reviews as Json[])[0]!.scores as Json).natural = 5;
    }, approved);
    assertSome(changed.errorLines, /a review record is never changed or removed/);
  });
});

/** The clips of a scenario tree, found by their entries. */
function scenarioClips(tree: Tree): Clip[] {
  return ['కన్ను', ...FILLERS.slice(0, 2)].flatMap((t) => {
    const text = t === 'కన్ను' ? String(rec(tree, FILES.kannu).script) : t;
    const clip = makeClip(text);
    return tree.has(clip.path) ? [{ ...clip, entry: tree.get(clip.path) as Json }] : [];
  });
}

describe('status changes (section 6, rule 3)', () => {
  test('answers and records that follow an open batch pass', () => {
    const result = compare(
      (head) => void scenario(head, { answers: APPROVE, records: true }),
      open,
    );
    assert.deepEqual(result.errorLines, []);
  });

  test('a reject that follows an open batch passes', () => {
    const result = compare((head) => void scenario(head, { answers: REJECT, records: true }), open);
    // te-kannu now holds a rejected clip, and the base held it too.
    assert.deepEqual(result.errorLines, []);
  });

  test('a status that skips a step fails', () => {
    const result = compare((head) => {
      const [first] = scenarioClips(head);
      entry(head, first!).status = 'rejected';
    }, approved);
    assertSome(result.errorLines, /cannot change from approved to rejected.*section 6, rule 3/);
  });

  test('a final entry gets no new record', () => {
    const result = compare(
      (head) => {
        const [first] = scenarioClips(head);
        (entry(head, first!).reviews as Json[]).push(
          review(first!, NAME, rowId('A1', 2), 'reject'),
        );
      },
      (base) => void scenario(base, { answers: REJECT, records: true }),
    );
    assertSome(result.errorLines, /a rejected entry is final and gets no new record/);
  });

  test('superseded_by must name an approved entry, and never changes', () => {
    const result = compare((head) => {
      const [first, second] = scenarioClips(head);
      entry(head, first!).status = 'superseded';
      entry(head, first!).superseded_by = second!.id;
      entry(head, second!).status = 'withdrawn';
    }, approved);
    assertSome(result.errorLines, /the target of a new superseded_by must be approved/);
    const changed = compare(
      (head) => {
        const [first, , third] = scenarioClips(head);
        entry(head, first!).superseded_by = third!.id;
      },
      (base) => {
        approved(base);
        const [first, second] = scenarioClips(base);
        entry(base, first!).status = 'superseded';
        entry(base, first!).superseded_by = second!.id;
      },
    );
    assertSome(changed.errorLines, /superseded_by never changes after it is set/);
  });
});

describe('a rejected recipe is never asked for again (rule 4.8.6, base part)', () => {
  const base = (b: Tree) => {
    scenario(b, { answers: REJECT, records: true });
    rec(b, FILES.kannu).audio = [];
  };

  test('an item that takes a rejected key that the base did not hold fails', () => {
    const result = compare((head) => {
      const [first] = scenarioClips(head);
      rec(head, FILES.kannu).audio = [first!.id];
    }, base);
    assertSome(result.errorLines, /the entry is rejected, and the base did not hold this key/);
  });
});

describe('entries are kept (section 6, rule 14)', () => {
  test('an entry with a record is not deleted', () => {
    const result = compare((head) => {
      const [, second] = scenarioClips(head);
      head.delete(second!.path);
    }, approved);
    assertSome(result.errorLines, /the entry is deleted, but it has a review record.*rule 14/);
  });

  test('an entry that a row names is not deleted', () => {
    const result = compare((head) => {
      const [, second] = scenarioClips(head);
      head.delete(second!.path);
    }, open);
    assertSome(result.errorLines, /a row of an audio batch names it/);
  });

  test('an entry that a request uses is not deleted, and an unused one is', () => {
    const clip = makeClip('చేప');
    const setup = (b: Tree) => {
      b.set(clip.path, clip.entry);
      b.set('audio/te/requests.json', {
        language_id: 'te',
        requests: [{ text: 'చేప', tts_text: null, seed: 0, preset: 'te-lalitha-v1' }],
      });
    };
    const used = compare((head) => void head.delete(clip.path), setup);
    assertSome(used.errorLines, /requests\.json uses it/);
    const free = compare((head) => {
      head.delete(clip.path);
      head.delete('audio/te/requests.json');
    }, setup);
    assert.deepEqual(free.errorLines, []);
  });
});

describe('a batch file of the base is frozen (rule 4.8.20)', () => {
  test('answers that fill an open file pass', () => {
    const result = compare(
      (head) => void scenario(head, { answers: APPROVE, records: true }),
      open,
    );
    assert.deepEqual(result.errorLines, []);
  });

  test('a file that is deleted, or has a new row, fails', () => {
    const deleted = compare((head) => void head.delete(path()), open);
    assertSome(deleted.errorLines, /a batch file of the base is not deleted.*rule 4\.8\.20/);
    const added = compare((head) => {
      const [first] = scenarioClips(head);
      head.set(
        path(),
        `${text(head)}| A1-007 | ${masterOf(first!)} | ${sha('r')} | | approve / reject |  |  |  |  |\n`,
      );
    }, open);
    assertSome(added.errorLines, /a row is added or removed/);
  });

  test('a changed cell, header line or filled answer fails', () => {
    const master = compare((head) => {
      const [first, second] = scenarioClips(head);
      head.set(path(), text(head).replaceAll(masterOf(first!), masterOf(second!)));
    }, open);
    assertSome(master.errorLines, /cell 2 of a row of the base does not change/);
    const reviewer = compare(
      (head) =>
        void head.set(path(), text(head).replace('Reviewer:** ns-1', 'Reviewer:** linguist')),
      open,
    );
    assertSome(
      reviewer.errorLines,
      /the Reviewer line of a batch file of the base does not change/,
    );
    const bars = compare(
      (head) =>
        void head.set(path(), text(head).replace('correct=4 natural=3', 'correct=1 natural=1')),
      open,
    );
    assertSome(bars.errorLines, /the Bars line of a batch file of the base does not change/);
    const answer = compare(
      (head) =>
        void head.set(
          path(),
          text(head).replace('| 5 | 4 | no | approve |', '| 4 | 4 | no | approve |'),
        ),
      approved,
    );
    assertSome(answer.errorLines, /an answer cell that is filled in the base does not change/);
  });

  test('an open file that is skipped with "-" passes and is reported', () => {
    const skip: Answer = ['-', '-', '-', '-'];
    const result = compare((head) => void scenario(head, { answers: skip }), open);
    assert.deepEqual(result.errorLines, []);
    assert.ok(result.warnings.some((w) => /open rows of this file are skipped/.test(w.problem)));
  });
});

describe('a new batch file (rule 4.8.20)', () => {
  test('a new open file with the current values passes', () => {
    assert.deepEqual(compare((head) => void scenario(head)).errorLines, []);
  });

  test('other bars, pair floor or noise values fail', () => {
    const result = compare((head) => {
      scenario(head);
      head.set(
        path(),
        text(head)
          .replace('correct=4 natural=3', 'correct=3 natural=3')
          .replace('**Pair floor:** 3', '**Pair floor:** 1')
          .replace('2/3', '1/2'),
      );
    });
    assertSome(result.errorLines, /a new batch has Bars correct=4 natural=3/);
    assertSome(result.errorLines, /a new batch has Pair floor 3/);
    assertSome(result.errorLines, /a new batch has Noise 2\/3/);
  });

  test('a new row with an answer fails', () => {
    const result = compare((head) => void scenario(head, { answers: APPROVE }));
    assertSome(result.errorLines, /A1-001: a new row has empty answer cells/);
  });

  test('an entry that cannot have a row, or the wrong Choices value, fails', () => {
    const closed = compare((head) => {
      const { clips } = scenario(head);
      entry(head, clips[1]!).status = 'rejected';
    });
    assertSome(closed.errorLines, /an entry that is rejected cannot have a row/);
    const choices = compare((head) => {
      scenario(head);
      head.set(path(), text(head).replaceAll('approve / reject', 'approve / withdraw'));
    });
    assertSome(choices.errorLines, /has the Choices value "approve \/ reject" here/);
  });

  test('two clips of one text need pick / reject', () => {
    const rows = (head: Tree, choices?: string) => {
      const a = addClip(head, makeClip('చేప'));
      const b = addClip(head, makeClip('చేప', { seed: 1 }));
      const others = FILLERS.slice(1, 4).map((t) => addClip(head, makeClip(t)));
      head.set(
        path(),
        batchFile('A1', [
          { id: 'A1-001', clip: a, choices },
          { id: 'A1-002', clip: b, choices },
          ...pairRows('A1', others, undefined, 2),
        ]),
      );
    };
    const wrong = compare((head) => rows(head));
    assertSome(
      wrong.errorLines,
      /A1-001: an entry that is screened has the Choices value "pick \/ reject"/,
    );
    assert.deepEqual(compare((head) => rows(head, 'pick / reject')).errorLines, []);
  });

  test('an approved clip with another clip of its text in the batch fails', () => {
    const result = compare((head) => {
      const a = addClip(head, makeClip('చేప', { status: 'approved' }));
      a.entry.reviews = [review(a, 'A0', 'A0-001')];
      head.set(a.path, a.entry);
      const b = addClip(head, makeClip('చేప', { seed: 1 }));
      const others = FILLERS.slice(1, 4).map((t) => addClip(head, makeClip(t)));
      const rows = [
        { id: 'A1-001', clip: a, choices: 'approve / withdraw' },
        { id: 'A1-002', clip: b, choices: 'pick / reject' },
        ...pairRows('A1', others, undefined, 2),
      ];
      head.set(path(), batchFile('A1', rows));
    });
    assertSome(
      result.errorLines,
      /an approved clip is not in a batch with another clip of the same text/,
    );
  });
});

describe('the repair of a duplicate batch number (rule 4.8.20)', () => {
  const first = '2026-12-27-audio-batch-1';
  const second = '2026-12-28-audio-batch-1';
  /** Two files with the batch number A1 on the base: the state after two PRs merged together. */
  const duplicate = (base: Tree) => {
    const clips = FILLERS.map((t) => addClip(base, makeClip(t)));
    base.set(path(first), batchFile('A1', pairRows('A1', clips.slice(0, 3))));
    base.set(path(second), batchFile('A1', pairRows('A1', clips.slice(3))));
  };
  const renumber = (head: Tree, name: string, to: string, ids = to) =>
    void head.set(
      path(name),
      text(head, name).replaceAll('A1-', `${ids}-`).replace('**Batch:** A1', `**Batch:** ${to}`),
    );

  test('the later file with a new unused batch number passes, and is reported', () => {
    const result = compare((head) => renumber(head, second, 'A2'), duplicate);
    assert.deepEqual(result.errorLines, []);
    assert.ok(
      result.warnings.some((w) => /repair of a duplicate: batch A1 is now A2/.test(w.problem)),
    );
  });

  test('the earlier file, or a file with no duplicate, fails', () => {
    const early = compare((head) => renumber(head, first, 'A2'), duplicate);
    assertSome(early.errorLines, /changes the later file, 2026-12-28-audio-batch-1/);
    const alone = compare(
      (head) => renumber(head, first, 'A2'),
      (base) => {
        const clips = FILLERS.slice(0, 3).map((t) => addClip(base, makeClip(t)));
        base.set(path(first), batchFile('A1', pairRows('A1', clips)));
      },
    );
    assertSome(alone.errorLines, /has no duplicate to repair/);
  });

  test('row IDs with the old prefix, a used number or a changed cell fail', () => {
    const prefix = compare((head) => renumber(head, second, 'A2', 'A1'), duplicate);
    assertSome(prefix.errorLines, /must start with A2-/);
    const taken = compare(
      (head) => renumber(head, second, 'A2'),
      (base) => {
        duplicate(base);
        const clips = ['కాకి', 'చెట్టు', 'పువ్వు'].map((t) => addClip(base, makeClip(t)));
        base.set(path('2026-12-29-audio-batch-2'), batchFile('A2', pairRows('A2', clips)));
      },
    );
    assertSome(taken.errorLines, /is not an unused A<n> value/);
    const cell = compare((head) => {
      renumber(head, second, 'A2');
      head.set(path(second), text(head, second).replace('approve / reject', 'pick / reject'));
    }, duplicate);
    assertSome(cell.errorLines, /cell 5 changes; the repair changes only the batch number/);
  });

  test('a file that a record names keeps its batch number', () => {
    const result = compare(
      (head) => renumber(head, second, 'A2'),
      (base) => {
        duplicate(base);
        const clip = addClip(base, makeClip('చేప'));
        clip.entry.reviews = [review(clip, second, 'A1-001')];
        clip.entry.status = 'approved';
        base.set(clip.path, clip.entry);
      },
    );
    assertSome(result.errorLines, /a review record or an evidence item names this file/);
  });
});

describe('a base file that is not an entry (section 6, rules 1 to 3 and 14)', () => {
  test('a malformed base entry is skipped with a warning, with no crash', () => {
    const clip = makeClip('చేప');
    const result = compare(
      (head) => void head.set(clip.path, clip.entry),
      (base) => void base.set(clip.path, { id: clip.id, recipe: 'x' }),
    );
    assert.ok(result.warnings.some((w) => /not valid JSON, or not an entry/.test(w.problem)));
    assert.deepEqual(result.errorLines, []);
  });
});

describe('a Batch line that is not A<n> (rule 4.8.20)', () => {
  test('a base audio file that gets another kind of batch value gets a clear error', () => {
    const result = compare(
      (head) => void head.set(path(), text(head).replace('**Batch:** A1', '**Batch:** 7')),
      open,
    );
    assertSome(
      result.errorLines,
      /the Batch line of a batch file of the base is now "7", not A<n>/,
    );
  });
});
