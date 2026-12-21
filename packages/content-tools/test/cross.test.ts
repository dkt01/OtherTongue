import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { ContentError } from '../src/errors.ts';
import { formatSummary } from '../src/summary.ts';
import {
  addWebSource,
  cloneLexeme,
  FILES,
  lines,
  makeKannuVerified,
  rec,
  runWith,
} from './helpers.ts';
import type { Json, Tree } from './helpers.ts';

const { kannu, tinu, bava, example, kin } = FILES;

/** Assert that one error has this file, field and a problem that matches. */
function expectError(list: ContentError[], file: string, field: string, problem: RegExp): void {
  const hit = list.find((e) => e.file === file && e.field === field && problem.test(e.problem));
  assert.ok(hit, `no error ${file} / ${field} / ${problem}\n${lines(list).join('\n')}`);
}

function rename(tree: Tree, file: string, newId: string): void {
  const r = tree.get(file) as Json;
  tree.delete(file);
  r.id = newId;
  const folder = file.slice(0, file.lastIndexOf('/'));
  tree.set(`${folder}/${newId}.json`, r);
}

const form = (tree: Tree, file: string, i = 0) => (rec(tree, file).forms as Json[])[i] as Json;
const ver = (tree: Tree, file: string) => rec(tree, file).verification as Json;
const evidence = (tree: Tree, file: string, i = 0) =>
  (ver(tree, file).evidence as Json[])[i] as Json;
const first = (v: unknown) => (v as Json[])[0] as Json;

describe('check 3: IDs', () => {
  it('the valid tree has no error', () => {
    assert.deepEqual(lines(runWith(() => {}).errors), []);
  });

  it('an ID starts with the language code', () => {
    const r = runWith((t) => rename(t, kannu, 'kannu'));
    expectError(r.errors, 'te/lexemes/kannu.json', 'id', /start with the language code/);
  });

  it('a kin rule, example and source ID has its type prefix', () => {
    let r = runWith((t) => rename(t, kin, 'te-bava-w-eb'));
    expectError(
      r.errors,
      'te/kin/te-bava-w-eb.json',
      'id',
      /kin-rule ID must start with "te-kin-"/,
    );
    r = runWith((t) => rename(t, example, 'te-nenu-annam'));
    expectError(
      r.errors,
      'te/examples/te-nenu-annam.json',
      'id',
      /example ID must start with "te-ex-"/,
    );
    r = runWith((t) => rename(t, FILES.source, 'te-seed-body'));
    expectError(
      r.errors,
      'te/sources/te-seed-body.json',
      'id',
      /source ID must start with "te-src-"/,
    );
  });

  it('a lexeme ID does not use the prefix of another type', () => {
    for (const id of ['te-kin-kannu', 'te-ex-kannu', 'te-src-kannu']) {
      const r = runWith((t) => rename(t, kannu, id));
      expectError(r.errors, `te/lexemes/${id}.json`, 'id', /lexeme ID must not start with/);
    }
  });

  it('a form ID starts with the lexeme ID', () => {
    const r = runWith((t) => (form(t, kannu).id = 'te-eye-plural'));
    expectError(r.errors, kannu, 'forms[0].id', /start with the lexeme ID/);
  });

  it('an ID is unique across records and forms', () => {
    const r = runWith((t) => (form(t, tinu).id = 'te-tinu'));
    expectError(r.errors, tinu, 'forms[0].id', /not unique/);
    const r2 = runWith((t) => (form(t, kannu, 1).id = 'te-kannu-plural'));
    expectError(r2.errors, kannu, 'forms[1].id', /not unique/);
  });
});

describe('check 4: references', () => {
  it('a lexeme example must be an example record of the language', () => {
    let r = runWith((t) => (rec(t, kannu).examples = ['te-ex-nenu-annam-tinnanu']));
    assert.deepEqual(lines(r.errors), []);
    r = runWith((t) => (rec(t, kannu).examples = ['te-ex-missing']));
    expectError(r.errors, kannu, 'examples[0]', /does not exist/);
    r = runWith((t) => (rec(t, kannu).examples = ['te-tinu']));
    expectError(r.errors, kannu, 'examples[0]', /is a lexeme; this field needs a example/);
  });

  it('a synonym link must exist in both lexemes', () => {
    let r = runWith((t) => (rec(t, kannu).synonyms = ['te-bava']));
    expectError(r.errors, kannu, 'synonyms[0]', /must exist in both lexemes/);
    r = runWith((t) => {
      rec(t, kannu).synonyms = ['te-bava'];
      rec(t, bava).synonyms = ['te-kannu'];
    });
    assert.deepEqual(lines(r.errors), []);
    r = runWith((t) => (rec(t, kannu).synonyms = ['te-nobody']));
    expectError(r.errors, kannu, 'synonyms[0]', /does not exist/);
    r = runWith((t) => (rec(t, kannu).synonyms = ['te-kannu']));
    expectError(r.errors, kannu, 'synonyms[0]', /own synonym/);
  });

  it('kin terms and candidates must be lexemes', () => {
    let r = runWith((t) => (first(rec(t, kin).terms).id = 'te-nobody'));
    expectError(r.errors, kin, 'terms[0].id', /does not exist/);
    r = runWith((t) => (first(rec(t, kin).terms).id = 'te-ex-nenu-annam-tinnanu'));
    expectError(r.errors, kin, 'terms[0].id', /needs a lexeme/);
    r = runWith((t) => {
      const k = rec(t, kin);
      k.basis = 'open';
      k.terms = [];
      k.candidates = ['te-nobody'];
    });
    expectError(r.errors, kin, 'candidates[0]', /does not exist/);
  });

  it('a citation must name a source of the language', () => {
    const r = runWith((t) => (first(rec(t, kannu).sources).source = 'te-src-nobody'));
    expectError(r.errors, kannu, 'sources[0].source', /does not exist/);
    const r2 = runWith((t) => (first(rec(t, kannu).sources).source = 'te-tinu'));
    expectError(r2.errors, kannu, 'sources[0].source', /needs a source/);
  });

  it('a tag must be in tags.json', () => {
    const r = runWith((t) => (rec(t, kannu).tags = ['body', 'weather']));
    expectError(r.errors, kannu, 'tags[1]', /not in tags.json/);
    const r2 = runWith((t) => (rec(t, example).tags = ['weather']));
    expectError(r2.errors, example, 'tags[0]', /not in tags.json/);
  });

  it('reviewer, promoted_by and evidence reviewer must be roles', () => {
    let r = runWith((t) => (ver(t, kannu).reviewer = 'nobody'));
    expectError(r.errors, kannu, 'verification.reviewer', /not in reviewers.json/);
    r = runWith((t) => (makeKannuVerified(t), (ver(t, kannu).promoted_by = 'nobody')));
    expectError(r.errors, kannu, 'verification.promoted_by', /not in reviewers.json/);
    r = runWith((t) => (evidence(t, kannu).reviewer = 'nobody'));
    expectError(r.errors, kannu, 'verification.evidence[0].reviewer', /not in reviewers.json/);
  });

  it('superseded_by: the target exists, is not superseded, and ships', () => {
    let r = runWith((t) => (rec(t, bava).superseded_by = 'te-kannu'));
    // The kin rule still names te-bava, so only that reference is an error here.
    assert.deepEqual(
      r.errors.map((e) => e.field),
      ['terms[0].id'],
    );
    r = runWith((t) => (rec(t, bava).superseded_by = 'te-nobody'));
    expectError(r.errors, bava, 'superseded_by', /does not exist/);
    r = runWith((t) => (rec(t, bava).superseded_by = 'te-tinu'));
    expectError(r.errors, bava, 'superseded_by', /is a draft/);
    r = runWith((t) => (rec(t, bava).superseded_by = 'te-bava'));
    expectError(r.errors, bava, 'superseded_by', /supersede itself/);
    r = runWith((t) => (rec(t, example).superseded_by = 'te-kannu'));
    expectError(r.errors, example, 'superseded_by', /must be a example/);
    r = runWith((t) => (form(t, kannu).superseded_by = 'te-kannu-oblique'));
    assert.deepEqual(lines(r.errors), [], 'a form replaced by a form');
  });

  it('superseded_by: no chain', () => {
    const r = runWith((t) => {
      cloneLexeme(t, 'te-kannu', 'te-eye');
      rec(t, bava).superseded_by = 'te-kannu';
      rec(t, kannu).superseded_by = 'te-eye';
    });
    expectError(r.errors, bava, 'superseded_by', /no chains/);
  });

  it('no reference to a superseded item', () => {
    const r = runWith((t) => (rec(t, bava).superseded_by = 'te-kannu'));
    expectError(r.errors, kin, 'terms[0].id', /superseded by "te-kannu"/);
  });

  it('a form is replaced only by a lexeme or a form, and only from a lexeme', () => {
    let r = runWith((t) => (rec(t, example).superseded_by = 'te-kannu-plural'));
    expectError(r.errors, example, 'superseded_by', /only a lexeme or a form/);
    r = runWith((t) => (form(t, kannu).superseded_by = 'te-ex-nenu-annam-tinnanu'));
    expectError(r.errors, kannu, 'forms[0].superseded_by', /is a example; it must be a lexeme/);
    r = runWith((t) => (rec(t, bava).superseded_by = 'te-kannu-plural'));
    assert.ok(!r.errors.some((e) => e.file === bava), lines(r.errors).join('; '));
  });

  it('a superseded record is frozen: its references are not checked', () => {
    const r = runWith((t) => {
      cloneLexeme(t, 'te-bava', 'te-eye');
      (rec(t, 'te/lexemes/te-eye.json').verification as Json).state = 'agent-checked';
      (rec(t, 'te/lexemes/te-eye.json').verification as Json).reviewer = 'linguist';
      rec(t, 'te/lexemes/te-eye.json').sources = [
        { source: 'te-src-seed-body-parts', supports: ['existence'] },
      ];
      rec(t, kannu).superseded_by = 'te-eye';
      rec(t, kannu).examples = ['te-ex-missing'];
      rec(t, kannu).synonyms = ['te-nobody'];
      first(rec(t, kannu).sources).source = 'te-src-nobody';
    });
    assert.ok(!r.errors.some((e) => e.file === kannu), lines(r.errors).join('; '));
  });

  it('a lexeme replaced by a form of a retired lexeme is a chain', () => {
    const r = runWith((t) => {
      cloneLexeme(t, 'te-kannu', 'te-eye');
      rec(t, 'te/lexemes/te-eye.json').superseded_by = 'te-bava';
      rec(t, bava).superseded_by = 'te-eye-plural';
    });
    expectError(r.errors, bava, 'superseded_by', /no chains/);
  });
});

describe('check 5: Telugu and romanization text', () => {
  const U = (...cp: number[]) => String.fromCodePoint(...cp);

  it('a script must be NFC', () => {
    const r = runWith((t) => (rec(t, kannu).script = `క${U(0x0c46, 0x0c56)}`));
    expectError(r.errors, kannu, 'script', /NFC/);
  });

  for (const [cp, name] of [
    [0x200b, 'U+200B'],
    [0xfeff, 'U+FEFF'],
    [0x200e, 'U+200E'],
    [0x200f, 'U+200F'],
    [0x00ad, 'U+00AD'],
  ] as const) {
    it(`${name} in Telugu text is an error`, () => {
      const r = runWith((t) => (rec(t, kannu).script = `కన్${U(cp)}ను`));
      expectError(r.errors, kannu, 'script', new RegExp(`contains ${name.replace('+', '[+]')}`));
    });
  }

  it('ZWJ and ZWNJ are a warning, not an error', () => {
    for (const cp of [0x200c, 0x200d]) {
      const r = runWith((t) => (rec(t, kannu).script = `కన్${U(cp)}ను`));
      assert.deepEqual(lines(r.errors), []);
      expectError(r.warnings, kannu, 'script', /ZWNJ|ZWJ/);
    }
  });

  it('no space at the ends and no double space', () => {
    for (const bad of [' కన్ను', 'కన్ను ', 'క న్ను  కు']) {
      const r = runWith((t) => (rec(t, kannu).script = bad));
      expectError(r.errors, kannu, 'script', /space/);
    }
  });

  it('allowed characters: Telugu and spaces for a word, punctuation for a sentence', () => {
    let r = runWith((t) => (rec(t, kannu).script = 'కన్ను x'));
    expectError(r.errors, kannu, 'script', /does not allow: U\+0078/);
    r = runWith((t) => (rec(t, kannu).script = 'కన్ను.'));
    expectError(r.errors, kannu, 'script', /does not allow: U\+002E/);
    r = runWith((t) => {
      rec(t, example).script = 'నేను అన్నం తిన్నాను!?,.';
      rec(t, example).romanization_iso15919 = 'nēnu annaṁ tinnānu!?,.';
    });
    assert.deepEqual(lines(r.errors), []);
    r = runWith((t) => (rec(t, example).script = 'నేను అన్నం తిన్నాను; 5'));
    expectError(r.errors, example, 'script', /U\+003B, U\+0035/);
    r = runWith((t) => {
      rec(t, kannu).part_of_speech = 'phrase';
      rec(t, kannu).script = 'కన్ను?';
      rec(t, kannu).romanization_iso15919 = 'kannu?';
    });
    assert.deepEqual(lines(r.errors), [], 'a phrase lexeme can have punctuation');
  });

  it('a form script and the spelling lists follow the same rules', () => {
    let r = runWith((t) => (form(t, kannu).script = 'కళ్ళు' + U(0x200b)));
    expectError(r.errors, kannu, 'forms[0].script', /U\+200B/);
    r = runWith((t) => (rec(t, kannu).accepted_spellings = [`కన్${U(0xad)}ను`]));
    expectError(r.errors, kannu, 'accepted_spellings[0]', /U\+00AD/);
    r = runWith((t) => (rec(t, kannu).search_spellings = ['kanu', `కన్${U(0x200e)}ను`]));
    expectError(r.errors, kannu, 'search_spellings[1]', /U\+200E/);
    r = runWith((t) => (rec(t, kannu).search_spellings = ['Kanu']));
    expectError(r.errors, kannu, 'search_spellings[0]', /lower-case ASCII/);
  });

  it('casual romanization: lower-case ASCII, space, hyphen, apostrophe', () => {
    for (const bad of ['Kannu', 'kann' + U(0x16b), 'kannu1', 'kannu.']) {
      const r = runWith((t) => (rec(t, kannu).romanization_casual = [bad]));
      expectError(r.errors, kannu, 'romanization_casual[0]', /lower-case ASCII/);
    }
    const ok = runWith((t) => (rec(t, kannu).romanization_casual = ["kan-nu's x"]));
    assert.deepEqual(lines(ok.errors), []);
  });

  it('ISO 15919 text is NFC', () => {
    const r = runWith((t) => (rec(t, kannu).romanization_iso15919 = `kann${U(0x75, 0x304)}`));
    expectError(r.errors, kannu, 'romanization_iso15919', /NFC/);
  });

  it('two casual spellings equal after normalizeLatin are an error', () => {
    const r = runWith((t) => (rec(t, kannu).romanization_casual = ['kannu', 'kan-nu']));
    expectError(r.errors, kannu, 'romanization_casual[1]', /equals "kannu"/);
  });

  it('one casual spelling in two lexemes is a warning, not an error', () => {
    const r = runWith((t) => (rec(t, bava).romanization_casual = ['kannu']));
    assert.deepEqual(lines(r.errors), []);
    assert.ok(
      r.warnings.some((w) => /also used by/.test(w.problem)),
      lines(r.warnings).join('\n'),
    );
  });

  it('a form with the same script as its lexeme has no warning', () => {
    const r = runWith((t) => {
      const f = form(t, kannu);
      f.script = rec(t, kannu).script;
      f.romanization_iso15919 = 'kannu';
      f.romanization_casual = ['kannu'];
    });
    assert.deepEqual(lines(r.errors), []);
    assert.ok(!r.warnings.some((w) => w.file === kannu && /also used by/.test(w.problem)));
  });

  it('tts_text has the same letters as script', () => {
    let r = runWith((t) => (rec(t, example).tts_text = 'నేను, అన్నం తిన్నాను.'));
    assert.deepEqual(lines(r.errors), [], 'punctuation and spaces can differ');
    r = runWith((t) => (rec(t, example).tts_text = 'నేను అన్నం తిన్నాను - ఆహా'));
    expectError(r.errors, example, 'tts_text', /same letters/);
    r = runWith((t) => (rec(t, kannu).tts_text = 'కన్ను-'));
    assert.deepEqual(lines(r.errors), [], 'tts_text can have a hyphen');
    r = runWith((t) => (rec(t, kannu).tts_text = 'కన్న'));
    expectError(r.errors, kannu, 'tts_text', /same letters/);
    r = runWith((t) => (rec(t, kannu).tts_text = 'kannu'));
    expectError(r.errors, kannu, 'tts_text', /does not allow/);
  });

  it('a phrase lexeme can have punctuation in its spelling lists', () => {
    const r = runWith((t) => {
      rec(t, kannu).part_of_speech = 'phrase';
      rec(t, kannu).accepted_spellings = ['కన్ను?'];
      rec(t, kannu).search_spellings = ['కన్ను!'];
    });
    assert.deepEqual(lines(r.errors), []);
    const w = runWith((t) => (rec(t, kannu).accepted_spellings = ['కన్ను?']));
    expectError(w.errors, kannu, 'accepted_spellings[0]', /does not allow/);
  });

  it('a language with no text module is an error', () => {
    const r = runWith((t) => {
      t.set('hi/language.json', {
        schema_version: 1,
        type: 'language',
        id: 'hi',
        language: 'hi',
        bcp47: 'hi-IN',
        name_en: 'Hindi',
        script_code: 'Deva',
        canonical_romanization: 'iso15919',
      });
      const l = structuredClone(rec(t, bava));
      l.id = 'hi-ghar';
      l.language = 'hi';
      t.set('hi/lexemes/hi-ghar.json', l);
    });
    expectError(r.errors, 'hi/lexemes/hi-ghar.json', 'language', /no text rules for language "hi"/);
  });

  it('a casual or Latin search spelling that is empty after normalizeLatin is an error', () => {
    let r = runWith((t) => (rec(t, kannu).romanization_casual = ['kannu', "'"]));
    expectError(r.errors, kannu, 'romanization_casual[1]', /empty after normalizeLatin/);
    r = runWith((t) => (rec(t, kannu).search_spellings = ['-']));
    expectError(r.errors, kannu, 'search_spellings[0]', /empty after normalizeLatin/);
  });
});

describe('check 6: kin paths and rules', () => {
  const setPath = (t: Tree, path: string, extra?: (k: Json) => void) => {
    const k = rec(t, kin);
    k.paths = [path];
    extra?.(k);
  };

  it('a path that does not parse', () => {
    for (const path of ['X.B', 'B..Z', 'b', 'W.', 'eM', '']) {
      const r = runWith((t) => setPath(t, path, (k) => (k.speaker = 'male')));
      assert.ok(
        r.errors.some((e) => e.file === kin && e.field === 'paths[0]'),
        `"${path}": ${lines(r.errors).join('; ')}`,
      );
    }
    const r = runWith((t) => setPath(t, 'eS'));
    expectError(r.errors, kin, 'paths[0]', /no e or y prefix on S or D/);
  });

  it('M.S and F.D are not allowed', () => {
    for (const path of ['M.S', 'F.D']) {
      const r = runWith((t) => setPath(t, path));
      expectError(r.errors, kin, 'paths[0]', /write B or Z/);
    }
  });

  it('a path must be in normal form', () => {
    for (const [path, speaker] of [
      ['F.W', 'male'],
      ['M.H', 'female'],
      ['W.H', 'male'],
      ['H.W', 'female'],
    ] as const) {
      const r = runWith((t) => setPath(t, path, (k) => (k.speaker = speaker)));
      expectError(r.errors, kin, 'paths[0]', /not in normal form/);
    }
  });

  it('W follows a male and H follows a female', () => {
    let r = runWith((t) => setPath(t, 'M.W'));
    expectError(r.errors, kin, 'paths[0]', /follows M, who is female/);
    r = runWith((t) => setPath(t, 'B.H'));
    expectError(r.errors, kin, 'paths[0]', /follows B, who is male/);
    r = runWith((t) => setPath(t, 'W.eB', (k) => (k.speaker = 'any')));
    expectError(r.errors, kin, 'paths[0]', /speaker must be male, not any/);
    r = runWith((t) => setPath(t, 'W.eB', (k) => (k.speaker = 'female')));
    expectError(r.errors, kin, 'paths[0]', /speaker must be male/);
    r = runWith((t) => setPath(t, 'H.eB', (k) => (k.speaker = 'male')));
    expectError(r.errors, kin, 'paths[0]', /speaker must be female/);
  });

  it('a leading prefix and rel_age_to_speaker must not contradict', () => {
    let r = runWith((t) => setPath(t, 'eB', (k) => (k.rel_age_to_speaker = 'younger')));
    expectError(r.errors, kin, 'rel_age_to_speaker', /contradicts/);
    r = runWith((t) => setPath(t, 'yB', (k) => (k.rel_age_to_speaker = 'older')));
    expectError(r.errors, kin, 'rel_age_to_speaker', /contradicts/);
    for (const age of ['any', 'older']) {
      r = runWith((t) => setPath(t, 'eB', (k) => (k.rel_age_to_speaker = age)));
      assert.deepEqual(lines(r.errors), []);
    }
  });

  it('a prefix after W or H is a warning, and an error when native-verified', () => {
    let r = runWith(() => {});
    expectError(r.warnings, kin, 'paths[0]', /provisional prefix, see B2-01/);
    r = runWith((t) => {
      ver(t, kin).state = 'native-verified';
      ver(t, kin).reviewer = 'ns-1';
      ver(t, kin).promoted_by = 'maintainer-1';
    });
    expectError(r.errors, kin, 'paths[0]', /provisional prefix/);
  });

  it('two rules with the same meaning', () => {
    const copy = (t: Tree, id: string, edit: (k: Json) => void) => {
      const k = structuredClone(rec(t, kin));
      k.id = id;
      edit(k);
      t.set(`te/kin/${id}.json`, k);
    };
    const meaning = (list: ContentError[]) => list.filter((e) => /same meaning/.test(e.problem));
    let r = runWith((t) => copy(t, 'te-kin-bava-w-eb-2', () => {}));
    assert.equal(meaning(r.errors).length, 1, lines(r.errors).join('; '));
    r = runWith((t) => copy(t, 'te-kin-bava-w-eb-2', (k) => (k.rel_age_to_speaker = 'older')));
    assert.equal(meaning(r.errors).length, 1, lines(r.errors).join('; '));
    // eB with any age is B with older, so B/any/older and eB/male/any overlap.
    r = runWith((t) => {
      setPath(t, 'B', (k) => ((k.speaker = 'any'), (k.rel_age_to_speaker = 'older')));
      copy(t, 'te-kin-b-2', (k) => ((k.paths = ['eB']), (k.speaker = 'male')));
    });
    assert.equal(meaning(r.errors).length, 1, lines(r.errors).join('; '));
    // Another speaker gender is a different rule.
    r = runWith((t) => {
      setPath(t, 'B', (k) => ((k.speaker = 'male'), (k.rel_age_to_speaker = 'any')));
      copy(t, 'te-kin-b-2', (k) => ((k.paths = ['B']), (k.speaker = 'female')));
    });
    assert.ok(!r.errors.some((e) => /same meaning/.test(e.problem)));
  });

  it('basis against evidence and questions', () => {
    let r = runWith((t) => {
      rec(t, kin).basis = 'native-answer';
      ver(t, kin).evidence = [];
    });
    expectError(r.errors, kin, 'basis', /native-answer.*evidence/);
    r = runWith((t) => (rec(t, kin).questions = []));
    expectError(r.errors, kin, 'questions', /agent-inferred.*questions/);
    r = runWith((t) => (evidence(t, kin).covers = ['kin-term', 'kin-path']));
    expectError(
      r.errors,
      kin,
      'verification.evidence',
      /must not have evidence that covers kin-path/,
    );
  });

  it('a vocative form needs an address term', () => {
    const vocative = {
      id: 'te-bava-voc',
      kind: 'vocative',
      script: 'బావా',
      romanization_iso15919: 'bāvā',
      romanization_casual: ['bava'],
    };
    let r = runWith((t) => {
      rec(t, bava).forms = [vocative];
      first(rec(t, kin).terms).use = 'reference';
    });
    expectError(
      r.errors,
      bava,
      'forms[0].kind',
      /needs a kin rule term with use "address" or "both"/,
    );
    r = runWith((t) => (rec(t, bava).forms = [vocative]));
    assert.ok(!r.errors.some((e) => /vocative/.test(e.problem)));
  });

  it('lexemes that kin rules use have unique scripts', () => {
    const r = runWith((t) => {
      const file = cloneLexeme(t, 'te-bava', 'te-bava2');
      rec(t, file).script = rec(t, bava).script as string;
      const k = structuredClone(rec(t, kin));
      k.id = 'te-kin-bava2';
      k.paths = ['W.yB'];
      k.terms = [{ id: 'te-bava2', use: 'both' }];
      t.set('te/kin/te-kin-bava2.json', k);
    });
    expectError(r.errors, 'te/lexemes/te-bava2.json', 'script', /unique scripts/);
  });

  it('the terms of a native-verified rule are native-verified', () => {
    const r = runWith((t) => {
      ver(t, kin).state = 'native-verified';
      ver(t, kin).reviewer = 'ns-1';
      ver(t, kin).promoted_by = 'maintainer-1';
    });
    expectError(r.errors, kin, 'terms[0].id', /must be native-verified/);
  });

  const vocative = (id: string) => ({
    id,
    kind: 'vocative',
    script: 'బావా',
    romanization_iso15919: 'bāvā',
    romanization_casual: ['bava'],
  });

  it('a lexeme that is an address term in one kin rule can keep its vocative form', () => {
    const r = runWith((t) => {
      rec(t, bava).forms = [vocative('te-bava-voc')];
      first(rec(t, kin).terms).use = 'reference';
      const other = structuredClone(rec(t, kin));
      other.id = 'te-kin-bava-other';
      other.paths = ['W.yB'];
      first(other.terms).use = 'address';
      t.set('te/kin/te-kin-bava-other.json', other);
    });
    assert.ok(!r.errors.some((e) => /vocative/.test(e.problem)), lines(r.errors).join('; '));
  });

  it('a reference-only term in a rule with an address term does not keep a vocative form', () => {
    const r = runWith((t) => {
      cloneLexeme(t, 'te-bava', 'te-b');
      rec(t, bava).forms = [vocative('te-bava-voc')];
      first(rec(t, kin).terms).use = 'reference';
      (rec(t, kin).terms as Json[]).unshift({ id: 'te-b', use: 'address' });
    });
    const hits = r.errors.filter((e) => /vocative/.test(e.problem));
    assert.equal(hits.length, 1, lines(r.errors).join('; '));
    assert.equal(hits[0]?.file, bava);
  });

  it('superseded rules and lexemes do not count for the address set and unique scripts', () => {
    const r = runWith((t) => {
      const file = cloneLexeme(t, 'te-bava', 'te-bava2');
      rec(t, file).script = rec(t, bava).script as string;
      rec(t, file).superseded_by = 'te-bava';
      const k = structuredClone(rec(t, kin));
      k.id = 'te-kin-bava2';
      k.paths = ['W.yB'];
      k.terms = [{ id: 'te-bava2', use: 'both' }];
      t.set('te/kin/te-kin-bava2.json', k);
    });
    assert.ok(!r.errors.some((e) => /unique scripts/.test(e.problem)), lines(r.errors).join('; '));
  });

  it('each lexeme with a repeated script is reported once', () => {
    const r = runWith((t) => {
      for (const n of ['a', 'b']) {
        const file = cloneLexeme(t, 'te-bava', `te-bava-${n}`);
        rec(t, file).script = rec(t, bava).script as string;
        const k = structuredClone(rec(t, kin));
        k.id = `te-kin-bava-${n}`;
        k.paths = [n === 'a' ? 'W.yB' : 'W.eZ'];
        k.terms = [
          { id: `te-bava-${n}`, use: 'both' },
          { id: 'te-bava', use: 'both' },
        ];
        t.set(`te/kin/te-kin-bava-${n}.json`, k);
      }
    });
    const hits = r.errors.filter((e) => /unique scripts/.test(e.problem));
    assert.equal(hits.length, 2, lines(r.errors).join('; '));
  });
});

describe('check 7: verification, evidence and batch files', () => {
  it('a complete native-verified record passes', () => {
    const r = runWith((t) => makeKannuVerified(t));
    assert.deepEqual(lines(r.errors), []);
  });

  it('agent-checked needs a source or native evidence, and an agent or maintainer reviewer', () => {
    let r = runWith((t) => {
      rec(t, kannu).sources = [];
      ver(t, kannu).evidence = [];
    });
    expectError(r.errors, kannu, 'sources', /agent-checked needs one or more sources/);
    r = runWith((t) => (rec(t, kannu).sources = []));
    assert.deepEqual(lines(r.errors), [], 'native evidence is enough');
    r = runWith((t) => (ver(t, kannu).reviewer = 'ns-1'));
    expectError(r.errors, kannu, 'verification.reviewer', /needs an agent or maintainer/);
    r = runWith((t) => {
      rec(t, kin).sources = [];
      ver(t, kin).evidence = [];
    });
    assert.ok(
      !r.errors.some((e) => e.field === 'sources'),
      'agent-inferred with questions is enough',
    );
    r = runWith((t) => {
      rec(t, kin).sources = [];
      rec(t, kin).basis = 'seed';
      ver(t, kin).evidence = [];
    });
    expectError(r.errors, kin, 'sources', /agent-checked needs sources/);
  });

  it('native-verified: reviewer is a native speaker of the language', () => {
    let r = runWith((t) => (makeKannuVerified(t), (ver(t, kannu).reviewer = 'linguist')));
    expectError(r.errors, kannu, 'verification.reviewer', /needs a native-speaker role/);
    r = runWith((t) => {
      first(rec(t, 'reviewers.json').reviewers).languages = ['hi'];
      makeKannuVerified(t);
    });
    expectError(r.errors, kannu, 'verification.reviewer', /does not cover language te/);
  });

  it('native-verified: promoted_by is a maintainer', () => {
    const r = runWith((t) => (makeKannuVerified(t), (ver(t, kannu).promoted_by = 'linguist')));
    expectError(r.errors, kannu, 'verification.promoted_by', /needs a maintainer role/);
  });

  it('native-verified needs evidence', () => {
    const r = runWith((t) => (makeKannuVerified(t), (ver(t, kannu).evidence = [])));
    expectError(r.errors, kannu, 'verification.evidence', /one or more evidence items/);
  });

  it('native-verified needs every aspect and target covered', () => {
    for (const [drop, text] of [
      ['script', /coverage of script/],
      ['meaning', /coverage of meaning/],
      ['register', /coverage of register/],
    ] as const) {
      const r = runWith((t) => {
        makeKannuVerified(t);
        const ev = evidence(t, kannu);
        ev.covers = (ev.covers as string[]).filter((a) => a !== drop);
      });
      expectError(r.errors, kannu, 'verification.evidence', text);
    }
    const r = runWith((t) => {
      makeKannuVerified(t);
      evidence(t, kannu, 1).targets = ['te-kannu', 'te-kannu-plural'];
    });
    expectError(r.errors, kannu, 'verification.evidence', /romanization for te-kannu-oblique/);
    expectError(r.errors, kannu, 'verification.evidence', /forms for te-kannu-oblique/);
  });

  it('a reopened item with a newer revision removes coverage', () => {
    const r = runWith((t) => {
      const k = makeKannuVerified(t);
      k.revision = 2;
      ver(t, kannu).reopened = [{ aspect: 'script', revision: 2 }];
    });
    expectError(r.errors, kannu, 'verification.evidence', /coverage of script/);
    const ok = runWith((t) => {
      const k = makeKannuVerified(t);
      k.revision = 2;
      ver(t, kannu).reopened = [{ aspect: 'script', revision: 2 }];
      for (const e of ver(t, kannu).evidence as Json[]) e.revision = 2;
    });
    assert.deepEqual(lines(ok.errors), []);
  });

  it('a superseded form is not required for native-verified', () => {
    const r = runWith((t) => {
      makeKannuVerified(t);
      form(t, kannu, 1).superseded_by = 'te-kannu-plural';
      evidence(t, kannu, 1).targets = ['te-kannu', 'te-kannu-plural'];
    });
    assert.deepEqual(lines(r.errors), []);
  });

  it('native-verified has no open question', () => {
    const r = runWith((t) => (makeKannuVerified(t).questions = ['pending-kandlu']));
    expectError(r.errors, kannu, 'questions', /must have no open questions/);
  });

  it('a native-verified example needs text and register', () => {
    const r = runWith((t) => {
      rec(t, example).verification = {
        state: 'native-verified',
        reviewer: 'ns-1',
        promoted_by: 'maintainer-1',
        evidence: [
          {
            batch: '2026-12-05-seed-batch',
            item: 'A1',
            reviewer: 'ns-1',
            covers: ['text'],
            revision: 1,
          },
        ],
        reopened: [],
      };
    });
    expectError(r.errors, example, 'verification.evidence', /coverage of register/);
    assert.ok(!r.errors.some((e) => /coverage of text/.test(e.problem)));
  });

  it('evidence: the batch file and the row must exist', () => {
    let r = runWith((t) => (evidence(t, kannu).batch = 'no-such-batch'));
    expectError(r.errors, kannu, 'verification.evidence[0].batch', /no batch file/);
    r = runWith((t) => (evidence(t, kannu).item = 'Z99'));
    expectError(r.errors, kannu, 'verification.evidence[0].item', /no question row Z99/);
  });

  it('evidence: the row must be answered', () => {
    const r = runWith((t) => {
      evidence(t, kannu).batch = '2026-12-06-batch2';
      evidence(t, kannu).item = 'B2-01a';
    });
    expectError(r.errors, kannu, 'verification.evidence[0].item', /not answered/);
  });

  it('evidence: the reviewer matches the batch file and is a native speaker', () => {
    let r = runWith((t) => {
      evidence(t, kannu).reviewer = 'ns-2';
      (rec(t, 'reviewers.json').reviewers as Json[]).push({
        id: 'ns-2',
        kind: 'native-speaker',
        languages: ['te'],
      });
    });
    expectError(
      r.errors,
      kannu,
      'verification.evidence[0].reviewer',
      /batch file has reviewer "ns-1"/,
    );
    r = runWith((t) => (evidence(t, kannu).reviewer = 'linguist'));
    expectError(
      r.errors,
      kannu,
      'verification.evidence[0].reviewer',
      /needs a native-speaker role/,
    );
  });

  it('evidence: one row is cited once, and revisions are not ahead of the record', () => {
    let r = runWith((t) => {
      (ver(t, kannu).evidence as Json[]).push(structuredClone(evidence(t, kannu)));
    });
    expectError(r.errors, kannu, 'verification.evidence[1].item', /cited twice/);
    r = runWith((t) => (evidence(t, kannu).revision = 3));
    expectError(
      r.errors,
      kannu,
      'verification.evidence[0].revision',
      /higher than the record revision/,
    );
    r = runWith((t) => (ver(t, kannu).reopened = [{ aspect: 'script', revision: 5 }]));
    expectError(
      r.errors,
      kannu,
      'verification.reopened[0].revision',
      /higher than the record revision/,
    );
  });

  it('a batch file needs its Batch and Reviewer lines and valid row IDs', () => {
    const b1 = 'review/2026-12-05-seed-batch.md';
    const b2 = 'review/2026-12-06-batch2.md';
    let r = runWith((t) => t.set(b1, (t.get(b1) as string).replace('**Batch:** 1', '')));
    expectError(r.errors, b1, 'batch', /missing header line/);
    r = runWith((t) =>
      t.set(
        b1,
        (t.get(b1) as string).replace(
          '**Reviewer:** ns-1',
          '**Reviewer:** ns-1\n\n**Reviewer:** ns-1',
        ),
      ),
    );
    expectError(r.errors, b1, 'reviewer', /appears 2 times/);
    r = runWith((t) => t.set(b2, (t.get(b2) as string).replace('| B2-01a |', '| B7-01a |')));
    expectError(r.errors, b2, 'row B7-01a', /no valid form for batch 2/);
  });

  it('batch numbers and row IDs are unique across files', () => {
    const copy = 'review/2026-12-07-copy.md';
    const r = runWith((t) => t.set(copy, t.get('review/2026-12-06-batch2.md') as string));
    expectError(r.errors, copy, 'batch', /also used by 2026-12-06-batch2/);
    expectError(r.errors, copy, 'row B2-01a', /also used in/);
  });

  it('a batch number has no leading zero', () => {
    const b1 = 'review/2026-12-05-seed-batch.md';
    const r = runWith((t) =>
      t.set(b1, (t.get(b1) as string).replace('**Batch:** 1', '**Batch:** 01')),
    );
    expectError(r.errors, b1, 'batch', /no leading zero/);
  });
});

describe('check 8: quote, sources and regions', () => {
  it('no quote key anywhere', () => {
    let r = runWith((t) => (rec(t, kannu).quote = 'a line from a film'));
    assert.equal(r.errors.length, 1, lines(r.errors).join('\n'));
    expectError(r.errors, kannu, 'quote', /ADR-0007/);
    r = runWith((t) => (first(rec(t, kannu).sources).quote = 'a line'));
    assert.equal(r.errors.length, 1, lines(r.errors).join('\n'));
    expectError(r.errors, kannu, 'sources[0].quote', /ADR-0007/);
  });

  it('a native-speaker source has no author and url null', () => {
    let r = runWith((t) => (rec(t, FILES.source).author = 'Someone'));
    expectError(r.errors, FILES.source, 'author', /must not have an author/);
    r = runWith((t) => (rec(t, FILES.source).url = 'https://example.org/list'));
    expectError(r.errors, FILES.source, 'url', /must have url null/);
    r = runWith((t) => {
      rec(t, FILES.source).source_type = 'social';
      rec(t, FILES.source).author = 'Someone';
    });
    expectError(r.errors, FILES.source, 'author', /social source must not have an author/);
  });

  it('a url on the deny list is an error', () => {
    for (const url of [
      'https://wa.me/12345',
      'https://web.whatsapp.com/x',
      'https://www.movierulz.com/x',
    ]) {
      const r = runWith((t) => {
        rec(t, FILES.source).source_type = 'website';
        rec(t, FILES.source).url = url;
      });
      expectError(r.errors, FILES.source, 'url', /deny list/);
    }
    const ok = runWith((t) => {
      rec(t, FILES.source).source_type = 'website';
      rec(t, FILES.source).url = 'https://te.wiktionary.org/w/index.php?oldid=1';
    });
    assert.deepEqual(lines(ok.errors), []);
  });

  it('a region claim needs a region citation to a source that is not the speaker', () => {
    let r = runWith((t) => (rec(t, kannu).regions = ['telangana']));
    expectError(r.errors, kannu, 'sources', /region claim needs a citation/);
    r = runWith((t) => {
      rec(t, kannu).regions = ['telangana'];
      first(rec(t, kannu).sources).supports = ['region'];
    });
    expectError(r.errors, kannu, 'sources', /not a native-speaker source/);
    r = runWith((t) => {
      const id = addWebSource(t);
      rec(t, kannu).regions = ['telangana'];
      (rec(t, kannu).sources as Json[]).push({ source: id, supports: ['region'] });
    });
    assert.deepEqual(lines(r.errors), []);
    r = runWith((t) => (form(t, kannu).regions = ['rayalaseema']));
    expectError(r.errors, kannu, 'sources', /region claim needs a citation/);
  });

  it('region_notes does not name a district or a town', () => {
    for (const note of ['Common in Warangal district', 'used in Guntur', 'the Nalgonda district']) {
      const r = runWith((t) => {
        const id = addWebSource(t);
        rec(t, kannu).region_notes = note;
        (rec(t, kannu).sources as Json[]).push({ source: id, supports: ['region'] });
      });
      expectError(r.errors, kannu, 'region_notes', /region_notes must not name/);
    }
    const ok = runWith((t) => {
      const id = addWebSource(t);
      rec(t, kannu).region_notes = 'rare in Telangana';
      (rec(t, kannu).sources as Json[]).push({ source: id, supports: ['region'] });
    });
    assert.deepEqual(lines(ok.errors), []);
  });

  it('more place names and the Telugu words for district are errors', () => {
    const te = (...cp: number[]) => 'x ' + String.fromCodePoint(...cp);
    for (const note of [
      'East Godavari side',
      'Krishna district',
      'the Krishna river',
      'Siddipet',
      'a mandal here',
      te(0xc1c, 0xc3f, 0xc32, 0xc4d, 0xc32, 0xc3e),
      te(0xc2e, 0xc02, 0xc21, 0xc32, 0xc02),
      te(0xc39, 0xc48, 0xc26, 0xc30, 0xc3e, 0xc2c, 0xc3e, 0xc26, 0xc4d),
    ]) {
      const r = runWith((t) => {
        const id = addWebSource(t);
        rec(t, kannu).region_notes = note;
        (rec(t, kannu).sources as Json[]).push({ source: id, supports: ['region'] });
      });
      expectError(r.errors, kannu, 'region_notes', /region_notes must not name/);
    }
  });

  it('a note with a river or a god name alone is not a place error', () => {
    for (const note of ['Krishna is a name', 'near the Godavari']) {
      const r = runWith((t) => {
        const id = addWebSource(t);
        rec(t, kannu).region_notes = note;
        (rec(t, kannu).sources as Json[]).push({ source: id, supports: ['region'] });
      });
      assert.deepEqual(lines(r.errors), [], note);
    }
  });
});

describe('summary', () => {
  it('counts entries by state, type and tag', () => {
    const s = runWith(() => {}).summary;
    assert.equal(s.entries, 5);
    assert.deepEqual(s.byState, { 'agent-checked': 2, draft: 3 });
    assert.equal(s.byType.lexeme, 3);
    assert.equal(s.byType.example, 1);
    assert.equal(s.byType['kin-rule'], 1);
    assert.equal(s.byType.source, 2);
    assert.equal(s.byTag.body, 1);
    assert.equal(s.byTag.food, 2);
    assert.equal(s.untagged, 1);
    const text = formatSummary(s);
    assert.match(text, /^Entries: 5$/m);
    assert.match(text, /^By state: draft 3, agent-checked 2$/m);
    assert.match(text, /^By tag: body 1, food 2, verbs 1, \(no tag\) 1$/m);
  });
});
