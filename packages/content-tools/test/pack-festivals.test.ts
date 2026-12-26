/** The festival rows of a pack (festival spec section 5; ADR-0008 Amendment 5). */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import {
  buildPack,
  FESTIVAL_NOT_SHIPPED,
  NOT_SHIPPED,
  SHIPPED,
  shippedIdsOf,
} from '../src/pack/build.ts';
import { PACK_SCHEMA_VERSION } from '../src/pack/format.ts';
import type { PackFestival, PackMode } from '../src/pack/format.ts';
import { validateContent } from '../src/validate.ts';
import { AKKA, AMMA, course } from './course.ts';
import {
  addDecorate,
  expected,
  FEST,
  festivalTree,
  fixed,
  GREETING,
  HARVEST,
  HARVEST_NOTE,
  official,
  QUIET,
  QUIET_NOTE,
  setState,
  TODAY,
} from './festival-helpers.ts';
import { lines, rec, repoRoot, reusedTree, schemaDir, tempFolder, writeTree } from './helpers.ts';
import type { Json, Tree } from './helpers.ts';

type State = 'draft' | 'agent-checked' | 'native-verified';

/** The pack of the festival tree after `edit`. The content must have no error. */
function built(
  edit: (tree: Tree) => void = () => {},
  mode: PackMode = 'strict',
  tree = festivalTree(),
) {
  edit(tree);
  const { corpus, errors } = validateContent({ root: reusedTree(tree), schemaDir, today: TODAY });
  assert.deepEqual(lines(errors), []);
  // The course has audio quizzes and no clip: this test is not about audio.
  return buildPack({ corpus, language: 'te', version: 1, mode, checkAudio: false });
}

const rowOf = ({ pack }: ReturnType<typeof built>, id: string): PackFestival | undefined =>
  pack.festivals?.find((festival) => festival.id === id);

/** The `decorate` row after the records of `files` got `state`. */
const harvestWith = (state: State, ...files: string[]) => {
  const result = built((tree) => {
    for (const file of files) setState(rec(tree, file), state);
  });
  return { result, row: rowOf(result, HARVEST) };
};

describe('pack festivals: the rows', () => {
  test('a decorate row has the fields of the spec, in its order', () => {
    const result = built();
    assert.deepEqual(rowOf(result, HARVEST), {
      id: HARVEST,
      name_en: 'Harvest day',
      name: AMMA,
      skin: 'harvest',
      list_order: 1,
      decoration: true,
      state: 'native-verified',
      summary_en: 'Harvest festival',
      when_en: 'January',
      culture_note: HARVEST_NOTE,
      greetings: [GREETING],
      notice_en: 'It is the harvest day. That is why the app has kites.',
      look_en: 'Kites on the Learn page.',
      dates: [{ start: '2027-01-14', end: '2027-01-15', certainty: 'official' }],
    });
    const keys = Object.keys(rowOf(result, HARVEST) ?? {});
    // The build takes each source field of the row from `SHIPPED.festival`. It adds only `id`,
    // `decoration` and `state`. Thus a field that the list gets cannot stay out of the row.
    assert.deepEqual(
      keys.filter((key) => !['id', 'decoration', 'state'].includes(key)),
      SHIPPED.festival,
    );
    assert.deepEqual(keys, [
      'id',
      'name_en',
      'name',
      'skin',
      'list_order',
      'decoration',
      'state',
      'summary_en',
      'when_en',
      'culture_note',
      'greetings',
      'notice_en',
      'look_en',
      'dates',
    ]);
  });

  test('a note-only row has no skin, list_order, notice_en or look_en, and no decoration', () => {
    assert.deepEqual(rowOf(built(), QUIET), {
      id: QUIET,
      name_en: 'Quiet day',
      name: 'te-nanna',
      decoration: false,
      state: 'native-verified',
      summary_en: 'A day of mourning',
      when_en: 'The date follows the moon',
      culture_note: QUIET_NOTE,
      greetings: [],
      dates: [],
    });
  });

  test('a row does not ship kind, sources, questions, note, tags, yearly or verification', () => {
    const result = built((tree) => {
      Object.assign(rec(tree, FEST.quiet), {
        yearly: false,
        tags: ['food'],
        sources: [{ source: 'te-src-web' }],
        note: 'An author comment.',
        dates: [fixed('2027-12-25'), expected('2028-03-09', '2028-03-11')],
      });
      setState(rec(tree, FEST.quiet), 'agent-checked');
      rec(tree, FEST.quiet).questions = ['pending-main-days'];
    });
    const row = rowOf(result, QUIET) as unknown as Json;
    for (const field of [
      'kind',
      'sources',
      'questions',
      'note',
      'tags',
      'yearly',
      'verification',
    ]) {
      assert.ok(!(field in row), field);
    }
    // A date row ships without its sources.
    assert.deepEqual(row.dates, [
      { start: '2027-12-25', end: '2027-12-25', certainty: 'fixed' },
      { start: '2028-03-09', end: '2028-03-11', certainty: 'expected' },
    ]);
    assert.ok(!result.packBytes.toString('utf8').includes('An author comment.'));
  });

  test('every schema field of a festival is either shipped or listed as not shipped', () => {
    const schema = JSON.parse(readFileSync(join(schemaDir, 'festival.json'), 'utf8')) as Json;
    const properties = Object.keys(schema.properties as Json);
    const shipped: readonly string[] = SHIPPED.festival;
    const dropped: readonly string[] = [...NOT_SHIPPED, ...FESTIVAL_NOT_SHIPPED];
    for (const field of properties) {
      assert.ok(shipped.includes(field) !== dropped.includes(field), `festival.${field}`);
    }
    for (const field of [...shipped, ...FESTIVAL_NOT_SHIPPED]) {
      assert.ok(properties.includes(field), `festival.${field} is unknown`);
    }
    const row = (schema.$defs as Json).dateRow as Json;
    assert.deepEqual(Object.keys(row.properties as Json), ['start', 'end', 'certainty', 'sources']);
  });

  test('the rows are in the order of their IDs', () => {
    const result = built((tree) => {
      addDecorate(tree, 'te-fest-a', { skin: 'a', list_order: 7, dates: [] });
    });
    assert.deepEqual(
      result.pack.festivals?.map((festival) => festival.id),
      ['te-fest-a', HARVEST, QUIET],
    );
  });

  test('strict mode and alpha mode give the same rows', () => {
    const edit = (tree: Tree) => setState(rec(tree, FEST.harvestNote), 'agent-checked');
    assert.deepEqual(built(edit, 'alpha').pack.festivals, built(edit, 'strict').pack.festivals);
  });

  test('a pack with no festival has no list, so its bytes do not change', () => {
    const none = built(() => {}, 'strict', course());
    assert.ok(!('festivals' in none.pack));
    assert.ok(!none.packBytes.toString('utf8').includes('festivals'));
    assert.deepEqual(none.festivalsLeftOut, []);
    // The same tree with a festival that does not ship gives the same pack bytes.
    const draft = built((tree) => {
      tree.delete(FEST.quiet);
      tree.delete(FEST.quietNote);
      tree.delete(FEST.greeting);
      rec(tree, FEST.harvest).greetings = [];
      setState(rec(tree, FEST.harvest), 'draft');
    });
    assert.ok(!('festivals' in draft.pack));
    assert.equal(draft.manifest.sha256, none.manifest.sha256);
    assert.equal(draft.contentSha256, none.contentSha256);
  });

  test('the pack format version does not change', () => {
    assert.equal(PACK_SCHEMA_VERSION, 1);
    assert.equal(built().pack.schemaVersion, 1);
    assert.equal(built().manifest.schemaVersion, 1);
  });
});

describe('pack festivals: what ships (spec section 5, rule 2)', () => {
  test('a draft festival record, note or name leaves the festival out', () => {
    for (const [file, id] of [
      [FEST.harvest, HARVEST],
      [FEST.harvestNote, HARVEST_NOTE],
    ] as const) {
      const { result, row } = harvestWith('draft', file);
      assert.equal(row, undefined);
      assert.deepEqual(result.festivalsLeftOut, [{ id: HARVEST, because: [id] }]);
      // The other festival ships.
      assert.ok(rowOf(result, QUIET));
      // The note of a festival that does not ship does not ship.
      assert.ok(!result.pack.notes.some((n) => n.id === HARVEST_NOTE));
    }
    // The name: the lessons of the course need అమ్మ, so the test uses a name of its own.
    const result = built((tree) => {
      const name = { ...rec(tree, FEST.name), id: 'te-panduga', script: 'అక్క అన్న' };
      tree.set('te/lexemes/te-panduga.json', {
        ...name,
        romanization_iso15919: 'akka anna',
        romanization_casual: ['akka anna'],
        part_of_speech: 'phrase',
        verification: {
          state: 'draft',
          reviewer: null,
          promoted_by: null,
          evidence: [],
          reopened: [],
        },
      });
      rec(tree, FEST.harvest).name = 'te-panduga';
    });
    assert.equal(rowOf(result, HARVEST), undefined);
    assert.deepEqual(result.festivalsLeftOut, [{ id: HARVEST, because: ['te-panduga'] }]);
  });

  test('a draft greeting is removed, and the festival ships with no decoration', () => {
    const { result, row } = harvestWith('draft', FEST.greeting);
    assert.deepEqual(row?.greetings, []);
    assert.equal(row?.decoration, false);
    assert.equal(row?.state, 'native-verified');
    assert.deepEqual(result.festivalsLeftOut, []);
  });

  test('a draft item of the note is removed, and the decoration stays', () => {
    const result = built((tree) => {
      // A word that no lesson needs.
      const word = { ...rec(tree, FEST.word), id: 'te-muggu', script: 'అన్న అమ్మ' };
      tree.set('te/lexemes/te-muggu.json', {
        ...word,
        romanization_iso15919: 'anna amma',
        romanization_casual: ['anna amma'],
        part_of_speech: 'phrase',
        verification: {
          state: 'draft',
          reviewer: null,
          promoted_by: null,
          evidence: [],
          reopened: [],
        },
      });
      rec(tree, FEST.harvestNote).items = [AKKA, 'te-muggu'];
    });
    assert.deepEqual(result.pack.notes.find((n) => n.id === HARVEST_NOTE)?.items, [AKKA]);
    assert.equal(rowOf(result, HARVEST)?.decoration, true);
  });

  test('an agent-checked festival record or note gives the state agent-checked', () => {
    for (const file of [FEST.harvest, FEST.harvestNote]) {
      const { row } = harvestWith('agent-checked', file);
      assert.equal(row?.state, 'agent-checked', file);
      assert.equal(row?.decoration, false, file);
    }
  });

  test('the state is native-verified when the festival record and its note are', () => {
    // The name and the greeting do not change the state. They block the decoration.
    const { row } = harvestWith('agent-checked', FEST.name, FEST.greeting);
    assert.equal(row?.state, 'native-verified');
    assert.equal(row?.decoration, false);
    assert.deepEqual(row?.greetings, [GREETING]);
  });

  test('the decoration needs the record, the note, the name and each greeting native-verified', () => {
    assert.equal(harvestWith('native-verified').row?.decoration, true);
    for (const file of [FEST.harvest, FEST.harvestNote, FEST.name, FEST.greeting]) {
      assert.equal(harvestWith('agent-checked', file).row?.decoration, false, file);
    }
  });

  test('a word of the note that is not native-verified does not block the decoration', () => {
    const { row, result } = harvestWith('agent-checked', FEST.word);
    assert.equal(row?.decoration, true);
    assert.equal(row?.state, 'native-verified');
    assert.deepEqual(result.pack.notes.find((n) => n.id === HARVEST_NOTE)?.items, [AKKA]);
  });

  test('a note-only festival never gets the decoration', () => {
    assert.equal(rowOf(built(), QUIET)?.decoration, false);
    const { result } = harvestWith('agent-checked', FEST.quiet);
    assert.equal(rowOf(result, QUIET)?.state, 'agent-checked');
    assert.equal(rowOf(result, QUIET)?.decoration, false);
  });
});

describe('pack festivals: the note and the IDs', () => {
  test('the pack ships the note of a festival, also when no lesson has it', () => {
    const result = built();
    const notes = new Map(result.pack.notes.map((n) => [n.id, n]));
    assert.deepEqual(notes.get(HARVEST_NOTE), {
      id: HARVEST_NOTE,
      text_en: 'It is a day in January.\nMany families cook a sweet dish.',
      items: [AKKA],
    });
    assert.ok(notes.has(QUIET_NOTE));
    // The note of a lesson still ships, and each note ships once.
    assert.ok(notes.has('te-note-sister'));
    assert.equal(notes.size, result.pack.notes.length);
  });

  test('a note that no lesson and no festival names does not ship', () => {
    const result = built((tree) => {
      tree.set('te/notes/te-note-free.json', {
        ...(rec(tree, FEST.quietNote) as Json),
        id: 'te-note-free',
      });
    });
    assert.ok(!result.pack.notes.some((n) => n.id === 'te-note-free'));
  });

  test('the name and each greeting of a row are items of the pack', () => {
    const result = built();
    const ids = new Set(result.pack.items.map((item) => item.id));
    for (const festival of result.pack.festivals ?? []) {
      assert.ok(ids.has(festival.name), festival.name);
      for (const greeting of festival.greetings) assert.ok(ids.has(greeting), greeting);
      assert.ok(result.pack.notes.some((n) => n.id === festival.culture_note));
    }
  });

  test('a festival ID is not a shipped ID, and the ID of its note is', () => {
    const ids = shippedIdsOf(built().pack);
    assert.ok(ids.includes(HARVEST_NOTE));
    assert.ok(ids.includes(QUIET_NOTE));
    assert.ok(!ids.some((id) => id.startsWith('te-fest-')), ids.join(', '));
    // A festival is not an item: the count of the manifest does not change.
    const plain = built(() => {}, 'strict', course());
    assert.equal(built().manifest.itemCount, plain.manifest.itemCount + 1); // the greeting
  });
});

describe('pack command with festivals', () => {
  const cli = join(repoRoot, 'packages/content-tools/src/pack/cli.ts');

  test('it writes the rows, prints each festival that it leaves out, and registers no festival ID', () => {
    const tree = festivalTree();
    setState(rec(tree, FEST.quietNote), 'draft');
    const later = addDecorate(tree, 'te-fest-later', {
      skin: 'later',
      list_order: 2,
      dates: [official('2027-02-01')],
    });
    setState(rec(tree, later), 'draft');
    const root = writeTree(tree);
    const out = join(tempFolder(), 'packs');
    const run = (...args: string[]) =>
      spawnSync(process.execPath, [cli, '--root', root, '--out', out, '--mode', 'alpha', ...args], {
        encoding: 'utf8',
      });
    const register = run('--bump', '--register');
    assert.equal(register.status, 0, register.stderr);
    const shipped = JSON.parse(readFileSync(join(root, 'shipped-ids.json'), 'utf8')) as {
      id: string;
    }[];
    assert.ok(shipped.some((entry) => entry.id === HARVEST_NOTE));
    assert.ok(!shipped.some((entry) => entry.id.startsWith('te-fest-')));

    const build = run();
    assert.equal(build.status, 0, build.stderr);
    assert.match(
      build.stdout,
      /^Festival left out of pack te-core: te-fest-later \(not shipped: te-fest-later\)$/m,
    );
    assert.match(
      build.stdout,
      /^Festival left out of pack te-core: te-fest-quiet \(not shipped: te-note-fest-quiet\)$/m,
    );
    const manifest = JSON.parse(readFileSync(join(out, 'te-core', 'manifest.json'), 'utf8'));
    const pack = JSON.parse(
      readFileSync(join(out, 'te-core', String(manifest.version), 'pack.json'), 'utf8'),
    ) as { festivals: PackFestival[] };
    assert.deepEqual(
      pack.festivals.map((festival) => [festival.id, festival.decoration, festival.state]),
      [[HARVEST, true, 'native-verified']],
    );
  });
});
