/** Change rules 4, 5, 8, 11 and 12 of ADR-0008 section 10, and retired items rules 5 and 6. */
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { assertOneError, compare } from './base-helpers.ts';
import { course, PATHS } from './course.ts';
import {
  addWebSource,
  cloneLexeme,
  FILES,
  makeKannuVerified,
  makeTinuShip,
  rec,
  reviewers,
  validTree,
} from './helpers.ts';
import type { Json, Tree } from './helpers.ts';
import { kannuEntry, withKannuEntry } from './audio-helpers.ts';

type Edit = (tree: Tree) => void;
/** An aspect, with the target of a per-target aspect. */
type Need = [aspect: string, target?: string];

const verification = (r: Json) => r.verification as Record<string, unknown>;
const forms = (r: Json) => r.forms as Json[];
const kannu = (tree: Tree) => rec(tree, FILES.kannu);
const kin = (tree: Tree) => rec(tree, FILES.kin);
const items = (revision: number, needs: Need[]) =>
  needs.map(([aspect, target]) => ({
    aspect,
    ...(target ? { targets: [target] } : {}),
    revision,
  }));

/** Raise the revision of a record and add a `reopened` item for each need. */
function revise(record: Json, needs: Need[] = []): void {
  const revision = (record.revision as number) + 1;
  record.revision = revision;
  const v = verification(record);
  v.reopened = [...(v.reopened as Json[]), ...items(revision, needs)];
}

function demote(record: Json, state = 'agent-checked', reviewer: string | null = 'linguist') {
  Object.assign(verification(record), { state, reviewer, promoted_by: null });
}

function assertSomeError(errorLines: string[], pattern: RegExp): void {
  assert.ok(
    errorLines.some((line) => pattern.test(line)),
    errorLines.join('\n'),
  );
}

/**
 * The change alone gives one error for each need, and no other error. With the `reopened` items,
 * it passes.
 */
function assertReopens(
  file: string,
  change: (record: Json) => void,
  needs: Need[],
  setup?: Edit,
  tree: () => Tree = validTree,
): void {
  const run = (added: Need[]) =>
    compare(
      (head) => {
        change(rec(head, file));
        revise(rec(head, file), added);
      },
      setup,
      undefined,
      tree,
    ).errorLines;
  const missing = run([]);
  assert.equal(missing.length, needs.length, missing.join('\n'));
  for (const [aspect, target] of needs) {
    const what = target ? `${aspect} for ${target}` : aspect;
    assertSomeError(
      missing,
      new RegExp(`verification\\.reopened: .*add a reopened item for ${what.replace('.', '\\.')} `),
    );
  }
  assert.deepEqual(run(needs), []);
}

const newForm = (extra: Json = {}): Json => ({
  id: 'te-kannu-dative',
  kind: 'case',
  features: { number: 'sg', case: 'dat' },
  script: 'కంటికి',
  romanization_iso15919: 'kaṁṭiki',
  romanization_casual: ['kantiki'],
  gloss_en: ['to the eye'],
  ...extra,
});

describe('a changed aspect field reopens the aspect (change rule 4)', () => {
  test('gloss_en and part_of_speech reopen meaning', () => {
    assertReopens(FILES.kannu, (k) => (k.gloss_en = ['eyeball']), [['meaning']]);
    assertReopens(FILES.kannu, (k) => (k.part_of_speech = 'pronoun'), [['meaning']]);
  });

  test('accepted_spellings reopens script', () => {
    assertReopens(FILES.kannu, (k) => (k.accepted_spellings = ['కన్‌ను']), [['script']]);
  });

  test('a register of the lexeme or of a form reopens register', () => {
    assertReopens(FILES.kannu, (k) => (k.register = 'formal'), [['register']]);
    assertReopens(FILES.kannu, (k) => ((forms(k)[0] as Json).register = 'literary'), [
      ['register'],
    ]);
  });

  test('romanization_casual reopens romanization for the lexeme or the form', () => {
    assertReopens(FILES.kannu, (k) => (k.romanization_casual = ['kannu', 'kannoo']), [
      ['romanization', 'te-kannu'],
    ]);
    assertReopens(
      FILES.kannu,
      (k) => ((forms(k)[0] as Json).romanization_casual = ['kallu', 'kalloo']),
      [['romanization', 'te-kannu-plural']],
    );
  });

  test('a form field reopens forms for that form', () => {
    assertReopens(FILES.kannu, (k) => ((forms(k)[0] as Json).gloss_en = ['two eyes']), [
      ['forms', 'te-kannu-plural'],
    ]);
  });

  test('an added form reopens romanization and forms for the new form ID', () => {
    assertReopens(FILES.kannu, (k) => forms(k).push(newForm()), [
      ['romanization', 'te-kannu-dative'],
      ['forms', 'te-kannu-dative'],
    ]);
  });

  test('an added form with its own register also reopens register', () => {
    assertReopens(FILES.kannu, (k) => forms(k).push(newForm({ register: 'formal' })), [
      ['romanization', 'te-kannu-dative'],
      ['forms', 'te-kannu-dative'],
      ['register'],
    ]);
  });

  test('a removed form is no longer a target', () => {
    assertReopens(FILES.kannu, (k) => forms(k).pop(), []);
  });

  test('the text fields and the register of an example', () => {
    assertReopens(FILES.example, (e) => (e.translation_en = 'I had rice.'), [['text']]);
    assertReopens(FILES.example, (e) => (e.register = 'formal'), [['register']]);
  });

  test('the text and the order of the items of a note', () => {
    // The note of the course is verified. A verified note would also need a demotion.
    const lowered = (base: Tree) => demote(rec(base, PATHS.note), 'draft', null);
    assertReopens(PATHS.note, (n) => (n.text_en = 'Another text.'), [['note']], lowered, course);
    assertReopens(
      PATHS.note,
      (n) => (n.items as string[]).reverse(),
      [['note']],
      (base) => {
        lowered(base);
        (rec(base, PATHS.note).items as string[]).push('te-amma');
      },
      course,
    );
  });

  test('a change only to fields outside all aspects needs no reopened item', () => {
    let source = '';
    assertReopens(
      FILES.kannu,
      (k) => {
        Object.assign(k, {
          romanization_iso15919: 'kannū',
          search_spellings: ['kanu', 'kanoo'],
          regions: ['telangana'],
          region_notes: 'A note.',
          note: 'A note.',
          tags: ['body', 'food'],
          questions: ['pending-kandlu', 'pending-other'],
          audio: [kannuEntry().id],
        });
        (k.sources as Json[]).push({ source, supports: ['region'] });
        (forms(k)[0] as Json).note = 'A note.';
      },
      [],
      (base) => {
        source = addWebSource(base);
        withKannuEntry(base);
      },
    );
  });

  test('an item of the base, or a new item with another revision, does not count', () => {
    const result = compare(
      (head) => {
        kannu(head).gloss_en = ['eyeball'];
        kannu(head).revision = 2;
        (verification(kannu(head)).reopened as Json[]).push({ aspect: 'meaning', revision: 1 });
      },
      (base) => (verification(kannu(base)).reopened = items(1, [['meaning']])),
    );
    assertOneError(result.errorLines, /add a reopened item for meaning with revision 2/);
  });

  test('a new file needs no reopened item', () => {
    const result = compare((head) => void cloneLexeme(head, 'te-bava', 'te-bava-two'));
    assert.deepEqual(result.errorLines, []);
  });
});

/** The kin rule with two paths and two terms, and no provisional prefix. */
function twoPaths(tree: Tree): void {
  const file = cloneLexeme(tree, 'te-bava', 'te-anna');
  Object.assign(rec(tree, file), {
    script: 'అన్న',
    romanization_iso15919: 'anna',
    romanization_casual: ['anna'],
  });
  Object.assign(kin(tree), {
    paths: ['eB', 'F.eB'],
    terms: [
      { id: 'te-bava', use: 'both' },
      { id: 'te-anna', use: 'reference' },
    ],
  });
}

const everyPath = (aspect: string): Need[] => [
  [aspect, 'eB'],
  [aspect, 'F.eB'],
];

describe('kin rule changes reopen aspects for the paths (change rule 4)', () => {
  const check = (change: (k: Json) => void, needs: Need[]) =>
    assertReopens(FILES.kin, change, needs, twoPaths);

  test('speaker or rel_age_to_speaker reopens kin-path for every path', () => {
    check((k) => (k.speaker = 'any'), everyPath('kin-path'));
    check((k) => (k.rel_age_to_speaker = 'older'), everyPath('kin-path'));
  });

  test('a new order of terms reopens kin-term for every path', () => {
    check((k) => (k.terms as Json[]).reverse(), everyPath('kin-term'));
  });

  test('a new use value reopens kin-use for every path', () => {
    check((k) => (((k.terms as Json[])[1] as Json).use = 'address'), everyPath('kin-use'));
  });

  test('a removed term reopens kin-term only', () => {
    check((k) => (k.terms as Json[]).pop(), everyPath('kin-term'));
  });

  test('an added path reopens each kin aspect for that path only', () => {
    check(
      (k) => (k.paths as string[]).push('M.eB'),
      [
        ['kin-term', 'M.eB'],
        ['kin-use', 'M.eB'],
        ['kin-path', 'M.eB'],
      ],
    );
  });

  test('a removed path and a new order of paths need nothing', () => {
    check((k) => (k.paths as string[]).pop(), []);
    check((k) => (k.paths as string[]).reverse(), []);
  });
});

describe('a reopened verified item is demoted (change rule 5)', () => {
  const edit = (after: (k: Json) => void) => (head: Tree) => {
    kannu(head).gloss_en = ['eyeball'];
    revise(kannu(head), [['meaning']]);
    after(kannu(head));
  };
  const run = (after: (k: Json) => void) => compare(edit(after), makeKannuVerified).errorLines;

  test('a state that stays native-verified is an error', () => {
    const errors = run(() => {});
    assertSomeError(errors, /verification\.state: .*adds a reopened item.*lower the state/);
  });

  test('a demotion to agent-checked or draft passes', () => {
    assert.deepEqual(
      run((k) => demote(k)),
      [],
    );
    assert.deepEqual(
      run((k) => demote(k, 'agent-checked', 'maintainer-1')),
      [],
    );
    assert.deepEqual(
      run((k) => demote(k, 'draft', null)),
      [],
    );
  });

  test('a demotion with the wrong reviewer or a promoted_by is an error', () => {
    assertSomeError(
      run((k) => demote(k, 'agent-checked', 'ns-1')),
      /verification\.reviewer: .*native-speaker/,
    );
    assertSomeError(
      run((k) => demote(k, 'agent-checked', null)),
      /verification\.reviewer/,
    );
    assertSomeError(
      run((k) => demote(k, 'draft', 'linguist')),
      /verification\.reviewer/,
    );
    assertSomeError(
      run((k) => {
        demote(k);
        verification(k).promoted_by = 'maintainer-1';
      }),
      /verification\.promoted_by/,
    );
  });

  test('a reopened item with no content change also demotes', () => {
    const result = compare(
      (head) => (verification(kannu(head)).reopened = items(1, [['meaning']])),
      makeKannuVerified,
    );
    assertSomeError(result.errorLines, /adds a reopened item/);
  });

  test('reviewer and promoted_by cannot change while the state stays native-verified', () => {
    const setup = (base: Tree) => {
      makeKannuVerified(base);
      const more = structuredClone(reviewers);
      (more.reviewers as Json[]).push(
        { id: 'ns-2', kind: 'native-speaker', languages: ['te'] },
        { id: 'maintainer-2', kind: 'maintainer', languages: ['te'] },
      );
      base.set('reviewers.json', more);
    };
    for (const [field, value] of [
      ['reviewer', 'ns-2'],
      ['promoted_by', 'maintainer-2'],
    ] as const) {
      const result = compare((head) => (verification(kannu(head))[field] = value), setup);
      assertOneError(
        result.errorLines,
        new RegExp(`verification\\.${field}: cannot change while the state stays native-verified`),
      );
    }
    assert.deepEqual(compare(() => {}, setup).errorLines, []);
  });

  /** A verified kin rule and its verified term lexeme te-bava. */
  function verifiedKin(tree: Tree): void {
    const covered = (evidence: Json[]) => ({
      state: 'native-verified',
      reviewer: 'ns-1',
      promoted_by: 'maintainer-1',
      evidence: evidence.map((e) => ({
        batch: '2026-12-05-seed-batch',
        reviewer: 'ns-1',
        revision: 1,
        ...e,
      })),
      reopened: [],
    });
    rec(tree, FILES.bava).verification = covered([
      { item: 'A1', covers: ['script', 'meaning', 'register'] },
      { item: 'B1', covers: ['romanization'], targets: ['te-bava'] },
    ]);
    Object.assign(kin(tree), {
      paths: ['eB'],
      basis: 'native-answer',
      questions: [],
      verification: covered([
        { item: 'D8', covers: ['kin-term', 'kin-use', 'kin-path'], targets: ['eB'] },
      ]),
    });
  }

  test('a kin rule that native-verified rule 9 lowers follows the same rules', () => {
    const lowerBava = (head: Tree) => {
      rec(head, FILES.bava).gloss_en = ['wife’s brother'];
      revise(rec(head, FILES.bava), [['meaning']]);
      demote(rec(head, FILES.bava));
    };
    assertOneError(
      compare(lowerBava, verifiedKin).errorLines,
      /te-kin-bava-w-eb: terms\[0\]\.id: .*must be native-verified/,
    );
    const both = (reviewer: string) =>
      compare((head) => {
        lowerBava(head);
        demote(kin(head), 'agent-checked', reviewer);
      }, verifiedKin).errorLines;
    assert.deepEqual(both('linguist'), []);
    assertOneError(both('ns-1'), /te-kin-bava-w-eb: verification\.reviewer/);
  });

  test('a superseded kin rule keeps its state when a term of it is lowered', () => {
    const result = compare(
      (head) => {
        rec(head, FILES.bava).gloss_en = ['wife’s brother'];
        revise(rec(head, FILES.bava), [['meaning']]);
        demote(rec(head, FILES.bava));
      },
      (base) => {
        verifiedKin(base);
        const next = structuredClone(kin(base));
        Object.assign(next, { id: 'te-kin-bava-next', paths: ['F.eB'] });
        demote(next);
        const evidence = verification(next).evidence as Json[];
        (evidence[0] as Json).targets = ['F.eB'];
        base.set('te/kin/te-kin-bava-next.json', next);
        kin(base).superseded_by = 'te-kin-bava-next';
      },
    );
    assert.deepEqual(result.errorLines, []);
  });
});

/** te-kannu with complete evidence, but not yet promoted. */
function ready(tree: Tree): void {
  demote(makeKannuVerified(tree));
}

const promote: Edit = (tree) =>
  void Object.assign(verification(kannu(tree)), {
    state: 'native-verified',
    reviewer: 'ns-1',
    promoted_by: 'maintainer-1',
  });

describe('a promotion is its own PR (change rule 8)', () => {
  const alsoChange = (change: Edit) => (head: Tree) => {
    promote(head);
    change(head);
  };

  test('a change of state, reviewer and promoted_by only passes', () => {
    assert.deepEqual(compare(promote, ready).errorLines, []);
    const fromDraft = compare(promote, (base) => {
      ready(base);
      demote(kannu(base), 'draft', null);
    });
    assert.deepEqual(fromDraft.errorLines, []);
  });

  test('a new order of forms is not a difference', () => {
    const result = compare(
      alsoChange((head) => forms(kannu(head)).reverse()),
      ready,
    );
    assert.deepEqual(result.errorLines, []);
  });

  test('a new file in native-verified is an error', () => {
    const result = compare(
      (head) => {
        head.set(FILES.kannu, kannu(validTree()));
        makeKannuVerified(head);
      },
      (base) => void base.delete(FILES.kannu),
    );
    assertOneError(result.errorLines, /te-kannu: verification\.state: a new file cannot be/);
  });

  test('evidence added in the promotion is an error', () => {
    const result = compare(promote, (base) => ready(base));
    assert.deepEqual(result.errorLines, []);
    const added = compare(
      (head) => void makeKannuVerified(head),
      (base) => {
        ready(base);
        (verification(kannu(base)).evidence as Json[]).pop();
      },
    );
    assertOneError(added.errorLines, /a promotion is its own PR.*but verification also changed/);
  });

  test('a content change or an audio change in the promotion is an error', () => {
    const content = compare(
      alsoChange((head) => Object.assign(kannu(head), { note: 'x', revision: 2 })),
      ready,
    );
    assertOneError(content.errorLines, /but .*note.* also changed/);
    const audio = compare(
      alsoChange((head) => (kannu(head).audio = [kannuEntry().id])),
      (base) => {
        ready(base);
        withKannuEntry(base);
      },
    );
    assertOneError(audio.errorLines, /but audio also changed/);
  });

  test('a re-promotion follows the same rule', () => {
    const demoted = (base: Tree) => {
      ready(base);
      revise(kannu(base), [['meaning']]);
      for (const e of verification(kannu(base)).evidence as Json[]) e.revision = 2;
    };
    assert.deepEqual(compare(promote, demoted).errorLines, []);
    const result = compare(
      alsoChange((head) => Object.assign(kannu(head), { note: 'x', revision: 3 })),
      demoted,
    );
    assertOneError(result.errorLines, /a promotion is its own PR/);
  });
});

describe('a verified item whose coverage fails is an error (change rule 11)', () => {
  const addForm = (head: Tree) => {
    forms(kannu(head)).push(newForm());
    revise(kannu(head), [
      ['romanization', 'te-kannu-dative'],
      ['forms', 'te-kannu-dative'],
    ]);
  };

  test('the change that leaves a new target uncovered fails until the state is lowered', () => {
    const kept = compare(addForm, makeKannuVerified).errorLines;
    assertSomeError(kept, /needs coverage of forms for te-kannu-dative/);
    assertSomeError(kept, /needs coverage of romanization for te-kannu-dative/);
    const lowered = compare((head) => {
      addForm(head);
      demote(kannu(head));
    }, makeKannuVerified);
    assert.deepEqual(lowered.errorLines, []);
  });
});

/** te-tinu and te-bava can both replace an item. */
function targets(tree: Tree): void {
  makeTinuShip(tree);
  const bava = rec(tree, FILES.bava);
  bava.sources = [{ source: 'te-src-seed-relationships' }];
  demote(bava);
}

describe('a superseded record is frozen (section 2 rule 6, change rule 12)', () => {
  const superseded = (base: Tree) => {
    targets(base);
    withKannuEntry(base);
    kannu(base).superseded_by = 'te-tinu';
  };
  const run = (edit: (k: Json) => void) =>
    compare((head) => edit(kannu(head)), superseded).errorLines;
  const frozen = /te-kannu: .*the record is superseded, so it is frozen/;

  test('no change, or a new superseded_by value, passes', () => {
    assert.deepEqual(
      run(() => {}),
      [],
    );
    assert.deepEqual(
      run((k) => Object.assign(k, { superseded_by: 'te-bava', revision: 2 })),
      [],
    );
  });

  test('a changed field, audio or form is an error', () => {
    assertOneError(
      run((k) => Object.assign(k, { note: 'x', revision: 2 })),
      frozen,
    );
    assertOneError(
      run((k) => (k.audio = [kannuEntry().id])),
      frozen,
    );
    assertOneError(
      run((k) => {
        forms(k).pop();
        k.revision = 2;
      }),
      frozen,
    );
  });

  test('a new state is an error', () => {
    assertOneError(
      run((k) => demote(k, 'draft', null)),
      /te-kannu: verification: .*keeps its state/,
    );
  });

  test('a removed superseded_by is an error, also for a shipped draft record', () => {
    const result = compare(
      (head) => {
        delete kannu(head).superseded_by;
        kannu(head).revision = 2;
      },
      (base) => {
        superseded(base);
        demote(kannu(base), 'draft', null);
        base.set(
          'shipped-ids.json',
          JSON.stringify([{ id: 'te-kannu', first_pack: { packId: 'te-core', version: 1 } }]),
        );
      },
    );
    assertOneError(result.errorLines, /te-kannu: superseded_by: .*frozen/);
  });
});

describe('a superseded form is frozen (section 2 rule 6)', () => {
  const superseded = (base: Tree) => {
    targets(base);
    (forms(kannu(base))[0] as Json).superseded_by = 'te-tinu';
  };
  const plural = (k: Json) => forms(k).find((f) => f.id === 'te-kannu-plural') as Json;
  const run = (edit: (k: Json) => void, needs: Need[] = []) =>
    compare((head) => {
      edit(kannu(head));
      revise(kannu(head), needs);
    }, superseded).errorLines;
  const frozen = /te-kannu-plural: forms: the form is superseded, so it is frozen/;

  test('a new superseded_by value, or a change to another field, passes', () => {
    assert.deepEqual(
      run((k) => (plural(k).superseded_by = 'te-bava')),
      [],
    );
    assert.deepEqual(
      run((k) => (k.note = 'x')),
      [],
    );
  });

  test('a changed field is an error', () => {
    assertOneError(
      run((k) => (plural(k).note = 'x')),
      frozen,
    );
    assertOneError(
      run((k) => (plural(k).gloss_en = ['two eyes']), [['forms', 'te-kannu-plural']]),
      frozen,
    );
  });

  test('a removed superseded_by is an error', () => {
    assertOneError(
      run((k) => delete plural(k).superseded_by),
      frozen,
    );
  });

  test('a form that never shipped can be deleted, but cannot move to another record', () => {
    const remove = (k: Json) => (k.forms = forms(k).filter((f) => f.id !== 'te-kannu-plural'));
    assert.deepEqual(run(remove), []);
    const moved = compare((head) => {
      remove(kannu(head));
      revise(kannu(head));
      cloneLexeme(head, 'te-bava', 'te-kannu-plural');
    }, superseded);
    assertOneError(moved.errorLines, frozen);
  });
});

describe('a superseded lexeme retires its shipped forms (section 2 rule 5)', () => {
  const entry = (id: string) => ({ id, first_pack: { packId: 'te-core', version: 1 } });
  const ships = (tree: Tree) =>
    void tree.set('shipped-ids.json', JSON.stringify([entry('te-kannu-plural')]));
  const supersede = (formsToo: boolean) => (head: Tree) => {
    kannu(head).superseded_by = 'te-tinu';
    if (formsToo) (forms(kannu(head))[0] as Json).superseded_by = 'te-tinu';
    revise(kannu(head));
  };
  const missing =
    /te-kannu-plural: superseded_by: the lexeme te-kannu is superseded.*needs its own superseded_by/;

  test('a shipped form with no superseded_by is an error', () => {
    const result = compare(supersede(false), (base) => {
      targets(base);
      ships(base);
    });
    assertOneError(result.errorLines, missing);
  });

  test('a shipped form with superseded_by passes, and an unshipped form needs none', () => {
    const result = compare(supersede(true), (base) => {
      targets(base);
      ships(base);
    });
    assert.deepEqual(result.errorLines, []);
  });

  test('an ID that the same change adds to shipped-ids.json counts', () => {
    const result = compare((head) => {
      supersede(false)(head);
      ships(head);
    }, targets);
    assertOneError(result.errorLines, missing);
  });
});
