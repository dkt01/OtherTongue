import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, before, describe, test } from 'node:test';

import { FOLDER, forbidden, main, plainLine } from './release-notes.mjs';

const MARKER = 'BEAD-TEXT-MARKER';
const ITEMS = ['The app has a new look.', 'You can type the right answer again.'];
// Made-up words. The real deny list is not in the repository.
const DENY = ['# comment', 'zorblax', 'Quux Widget'];

let repo;
let env;

const git = (...args) =>
  execFileSync('git', args, { cwd: repo, env, encoding: 'utf8', stdio: 'pipe' }).trim();

function write(path, text) {
  mkdirSync(dirname(join(repo, path)), { recursive: true });
  writeFileSync(join(repo, path), text);
}

function commit(path, message, text = message) {
  write(path, text);
  git('add', '-A');
  git('commit', '-q', '-m', message);
  return git('rev-parse', 'HEAD');
}

const BEADS = [
  {
    id: 'OtherTongue-ab1.2',
    issue_type: 'bug',
    labels: ['web'],
    title: MARKER,
    description: MARKER,
    notes: MARKER,
  },
  { id: 'OtherTongue-s4n2', issue_type: 'task', title: MARKER },
  { id: 'OtherTongue-cap', issue_type: 'task', title: MARKER },
  { id: 'OtherTongue-641', issue_type: 'task', title: MARKER },
];

/** Real git, fake gh and bd. No network. */
function runner(calls, { bd = true } = {}) {
  return (command, args, options = {}) => {
    calls.push([command, ...args]);
    if (command === 'git') {
      return execFileSync('git', args, {
        cwd: options.cwd,
        env,
        encoding: 'utf8',
        stdio: 'pipe',
      });
    }
    if (command === 'bd') {
      if (!bd) throw new Error('no bd');
      return JSON.stringify(BEADS);
    }
    assert.equal(command, 'gh');
    const query = args.find((arg) => arg.startsWith('query='));
    const repository = Object.fromEntries(
      [...query.matchAll(/p(\d+):/g)].map(([, n]) => [`p${n}`, { body: `$(touch pwned) ${n}` }]),
    );
    return JSON.stringify({ data: { repository } });
  };
}

function cli(args, options) {
  const out = [];
  const err = [];
  const calls = [];
  const code = main(args, {
    cwd: repo,
    run: runner(calls, options),
    out: (line) => out.push(line),
    err: (line) => err.push(line),
  });
  return { code, out: out.join('\n'), err: err.join('\n'), calls };
}

const file = (name) => join(repo, FOLDER, name);
const read = (name) => readFileSync(file(name), 'utf8');

before(() => {
  repo = mkdtempSync(join(tmpdir(), 'release-notes-'));
  env = {
    ...process.env,
    GIT_CONFIG_GLOBAL: join(repo, 'no-config'),
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_AUTHOR_NAME: 'Test',
    GIT_AUTHOR_EMAIL: 'test@example.invalid',
    GIT_COMMITTER_NAME: 'Test',
    GIT_COMMITTER_EMAIL: 'test@example.invalid',
  };
  git('init', '-q', '-b', 'main');
  write('.gitignore', `${FOLDER}/\n`);
  commit('a.txt', 'First (#1)');
  git('tag', 'v0.1.0-alpha.1');
  commit('a.txt', 'Second (#2)\n\nRefs: s4n2', 'two');
  git('tag', 'v0.1.0-alpha.2');
  git('tag', 'pattern-test-1');
  commit('apps/web/x.ts', 'feat(web): add a look (ab1.2) (#10)\n\nRefs: OtherTongue-ab1.2');
  commit('docs/x.md', 'Fix a note by hand');
  write(
    'apps/web/src/lib/whats-new/releases.json',
    JSON.stringify([{ version: '0.1.0-alpha.3', items: ITEMS }]),
  );
  commit('apps/api/x.rs', 'Reinstall <b>packs</b> [x] (s4n2) (#9)');
  write(`${FOLDER}/deny-list.txt`, DENY.join('\n'));
});

after(() => rmSync(repo, { recursive: true, force: true }));

describe('collect, build and check', () => {
  let data;
  let notes;

  // Each test can run alone: the changes and the text are made here.
  before(() => {
    assert.equal(cli(['collect', '--to', 'main']).code, 0);
    data = JSON.parse(read('changes.json'));
    const result = build();
    assert.equal(result.code, 0, result.err);
    notes = read('0.1.0-alpha.3.md');
  });

  /** Makes a release commit with this "What's new" file (null: no file), then goes back. */
  function releaseWith(releases, name) {
    const path = 'apps/web/src/lib/whats-new/releases.json';
    git('checkout', '-q', '-b', name);
    if (releases === null) git('rm', '-q', path);
    else write(path, JSON.stringify(releases));
    git('add', '-A');
    git('commit', '-q', '-m', 'Change the entry');
    const to = git('rev-parse', 'HEAD');
    git('checkout', '-q', 'main');
    write(`${FOLDER}/${name}.json`, JSON.stringify({ from: to, to, changes: [] }));
    write(`${FOLDER}/empty-categories.json`, '{}');
    return cli([
      ...['build', '--version', '0.1.0-alpha.3', '--changes', file(`${name}.json`)],
      ...['--categories', file('empty-categories.json'), '--out', file(`${name}.md`)],
    ]);
  }

  const categories = () => ({
    '#10': 'features',
    '#9': { category: 'features', line: 'Packs are installed again.' },
    [data.changes[1].ref]: 'docs',
  });

  const build = (value = categories(), options) => {
    write(`${FOLDER}/categories.json`, JSON.stringify(value));
    return cli(['build', '--version', 'v0.1.0-alpha.3'], options);
  };

  const checkText = (text, version = '0.1.0-alpha.3') => {
    write(`${FOLDER}/edited.md`, text);
    return cli(['check', file('edited.md'), '--version', version]);
  };

  test('collect lists the changes since the last release tag', () => {
    const result = cli(['collect', '--to', 'main']);
    assert.equal(result.code, 0, result.err);
    assert.equal(data.fromName, 'v0.1.0-alpha.2');
    assert.equal(data.to, git('rev-parse', 'HEAD'));
    const [first, byHand, last] = data.changes;
    assert.equal(data.changes.length, 3);
    assert.deepEqual(
      [first.ref, first.pr, first.line, first.areas],
      ['#10', 10, 'Add a look', ['apps/web']],
    );
    assert.deepEqual(first.bead, { type: 'bug', labels: ['web'] });
    assert.equal(first.text, '$(touch pwned) 10');
    assert.equal(byHand.ref, byHand.sha.slice(0, 8));
    assert.equal(byHand.pr, null);
    assert.equal(last.line, 'Reinstall <b>packs</b> [x]');
    assert.ok(!existsSync(join(repo, 'pwned')), 'PR text must not run');
    const gh = result.calls.filter(([command]) => command === 'gh');
    assert.equal(gh.length, 1);
    assert.doesNotMatch(gh[0].join(' '), /mutation/);
  });

  test('collect works with no bd', () => {
    const result = cli(['collect', '--to', 'main', '--out', file('no-bd.json')], { bd: false });
    assert.equal(result.code, 0, result.err);
    assert.match(result.err, /no bead data/);
    assert.equal(JSON.parse(read('no-bd.json')).changes[0].bead, null);
  });

  test('build makes the summary, the categories and the build number', () => {
    const sha = data.changes[1].ref;
    assert.equal(
      notes,
      [
        "## What's new",
        '',
        ...ITEMS.map((item) => `- ${item}`),
        '',
        '## All changes',
        '',
        '### New features',
        '',
        '- Packs are installed again. (#9)',
        '- Add a look (#10)',
        '',
        '### Docs and project tools',
        '',
        `- Fix a note by hand (${sha})`,
        '',
        `App build: ${git('rev-list', '--count', 'HEAD')}`,
        '',
      ].join('\n'),
    );
    assert.equal(checkText(notes).code, 0);
    assert.equal(checkText(notes.replaceAll('\n', '\r\n')).code, 0);
  });

  test('no PR text and no title is in the arguments of a command', () => {
    const calls = [...cli(['collect', '--to', 'main']).calls, ...build().calls];
    assert.ok(calls.some(([command]) => command === 'gh'));
    for (const arg of calls.flat()) {
      for (const text of ['touch pwned', 'add a look', 'Reinstall', 'Fix a note']) {
        assert.ok(!arg.includes(text), arg);
      }
    }
  });

  test('no bead text goes to the output', () => {
    for (const name of ['changes.json', '0.1.0-alpha.3.md']) {
      assert.ok(!read(name).includes(MARKER), name);
    }
  });

  test('a title is escaped', () => {
    const result = build({ ...categories(), '#9': 'bugs' });
    assert.equal(result.code, 0, result.err);
    assert.match(read('0.1.0-alpha.3.md'), /Reinstall \\<b>packs\\<\/b> \\\[x] \(#9\)/);
  });

  test('a backslash does not cancel an escape', () => {
    const line = String.raw`Match \n and \<i> and \[y]`;
    const result = build({ ...categories(), '#9': { category: 'bugs', line } });
    assert.equal(result.code, 0, result.err);
    const escaped = String.raw`- Match \n and \\\<i> and \\\[y] (#9)`;
    assert.ok(read('0.1.0-alpha.3.md').split('\n').includes(escaped));
  });

  test('build fails with no category and writes no file', () => {
    rmSync(file('0.1.0-alpha.3.md'), { force: true });
    const missing = build({ ...categories(), '#10': undefined, '#77': 'bugs' });
    assert.equal(missing.code, 1);
    assert.match(missing.err, /change #10 has no category/);
    assert.match(missing.err, /names #77/);
    for (const value of [null, { category: null }]) {
      assert.match(build({ ...categories(), '#10': value }).err, /change #10 has no category/);
    }
    const unknown = build({ ...categories(), '#10': 'other' });
    assert.match(unknown.err, /change #10 has an unknown category \(--help/);
    const bad = build({ ...categories(), '#10': { category: 'bugs', line: 'Ask @someone' } });
    assert.equal(bad.code, 1);
    assert.match(bad.err, /has an "@" name \(change #10\)/);
    assert.ok(!existsSync(file('0.1.0-alpha.3.md')));
  });

  const fails = (name, edit, pattern) =>
    test(`check fails: ${name}`, () => {
      const result = checkText(edit(notes));
      assert.equal(result.code, 1);
      assert.match(result.err, pattern);
    });

  fails(
    'a missing change',
    (text) => text.replace('- Add a look (#10)\n', ''),
    /change #10 is missing/,
  );
  fails(
    'a change twice',
    (text) => text.replace('- Add a look (#10)\n', '$&$&'),
    /change #10 is there 2 times/,
  );
  fails(
    'a change with no category',
    (text) => text.replace('### New features\n', ''),
    /is not a change under a category/,
  );
  fails(
    'an unknown change',
    (text) => text.replace('(#10)', '(#11)'),
    /#11 is not a change of the range/,
  );
  fails(
    'a wrong PR order',
    (text) => text.replace(/(- Packs.*\n)(- Add.*\n)/, '$2$1'),
    /not in order/,
  );
  fails(
    'a changed summary',
    (text) => text.replace('new look', 'nice look'),
    /summary is not equal/,
  );
  fails(
    'a wrong build number',
    (text) => text.replace(/App build: \d+/, 'App build: 1'),
    /App build/,
  );
  fails('a line after the build number', (text) => `${text}More.\n`, /comes after "App build"/);

  test('a version with no entry says that users see no change', () => {
    const result = checkText(notes, '0.1.0-alpha.4');
    assert.equal(result.code, 1);
    assert.match(result.err, /no entry for 0\.1\.0-alpha\.4/);
    const text = notes.replace(/- The app[^]*?again\.\n/, 'Users see no change in this release.\n');
    assert.equal(checkText(text, '0.1.0-alpha.4').code, 0);
  });

  test('an entry with no items says that users see no change', () => {
    const result = releaseWith([{ version: '0.1.0-alpha.3', items: [] }], 'no-items');
    assert.equal(result.code, 0, result.err);
    assert.match(read('no-items.md'), /Users see no change in this release\./);
    assert.doesNotMatch(result.err, /has no entry/);
  });

  test('an entry with no list of items is an error', () => {
    const result = releaseWith([{ version: '0.1.0-alpha.3' }], 'no-list');
    assert.equal(result.code, 1);
    assert.match(result.err, /has no list of items/);
  });

  test('no entry gives one warning, also with an empty or absent file', () => {
    for (const [releases, name] of [
      [[], 'empty-file'],
      [null, 'absent-file'],
    ]) {
      const result = releaseWith(releases, name);
      assert.equal(result.code, 0, result.err);
      assert.equal(result.err.match(/has no entry/g)?.length, 1, name);
    }
  });

  test('a range with no file says that users see no change', () => {
    const range = ['--from', 'v0.1.0-alpha.1', '--to', 'v0.1.0-alpha.2'];
    assert.equal(cli(['collect', ...range, '--out', file('old.json')]).code, 0);
    write(`${FOLDER}/old-categories.json`, '{"#2": "debt"}');
    const result = cli([
      ...['build', '--version', '0.1.0-alpha.2', '--changes', file('old.json')],
      ...['--categories', file('old-categories.json')],
    ]);
    assert.equal(result.code, 0, result.err);
    assert.match(read('0.1.0-alpha.2.md'), /Users see no change in this release\./);
  });

  test('the deny list is checked, and a missing list gives a warning', () => {
    const result = checkText(notes.replace('Add a look', 'Add a ZORBLAX look'));
    assert.equal(result.code, 1);
    assert.match(result.err, /deny list line 2/);
    assert.doesNotMatch(result.err, /zorblax/i);
    const none = cli([
      ...['check', file('edited.md'), '--version', '0.1.0-alpha.3'],
      ...['--deny', file('no-such-list.txt')],
    ]);
    assert.match(none.err, /warning: no deny list/);
  });

  const checkWithList = (list) => {
    write(`${FOLDER}/other-list.txt`, list);
    write(`${FOLDER}/listed.md`, notes);
    return cli([
      ...['check', file('listed.md'), '--version', '0.1.0-alpha.3'],
      ...['--deny', file('other-list.txt')],
    ]);
  };

  test('a deny list with no word gives a warning', () => {
    assert.match(checkWithList('# only a comment\n\n').err, /warning: no deny list/);
  });

  test('a UTF-16 deny list fails', () => {
    const result = checkWithList(Buffer.from('\ufeffzorblax\r\n', 'utf16le'));
    assert.equal(result.code, 1);
    assert.match(result.err, /not UTF-8/);
  });

  test('wrong arguments exit with 2', () => {
    for (const args of [[], ['publish'], ['build'], ['check'], ['collect', '--nope']]) {
      assert.equal(cli(args).code, 2, args.join(' '));
    }
    assert.equal(cli(['--help']).code, 0);
  });

  test('a changes file with a non-commit revision is refused', () => {
    write(`${FOLDER}/evil.json`, '{"from": "--output=x", "to": "HEAD", "changes": []}');
    const result = cli(['build', '--version', '0.1.0', '--changes', file('evil.json')]);
    assert.equal(result.code, 1);
    assert.match(result.err, /no commit ids/);
  });
});

describe('forbidden strings', () => {
  const beadIds = new Set(['s4n2', 'cap', 'yfzd', 'qrs.4', '641', '009.1']);
  const deny = [{ word: 'Quux Widget', number: 3 }];
  const cases = {
    'an IP address': [
      'at 192.0.2.7 now',
      'at 2001:db8::1 now',
      'at 2001:db8::1: broken',
      'at 2001:db8:0:0:0:0:0:1: broken',
      'fe80::1',
      'See 198.51.100.200.',
    ],
    'an email address': ['mail someone@example.invalid'],
    'an "@" name': ['thanks @someone', 'Bump @scope/package'],
    'a local file path': [
      'in C:\\Users\\x',
      'in D:/work/a',
      'in /home/x/file',
      'in (/etc/hosts)',
      'in ~/notes',
      'in /c/Users/x',
      'file://host/a',
      'file:/x/a',
      '\\\\host\\share',
      'in %APPDATA%',
    ],
    'a bead id': [
      'Fix OtherTongue-abc1',
      'Fix it (6l7.271.12)',
      'Follow cdta.47',
      'Reinstall s4n2 packs',
      'Clean up (yfzd)',
      'See bead yfzd',
      'Clean up (cap, s4n2)',
      'Part of the qrs epic',
      'Clean up (641)',
      'See bead 641',
      'Bead 641',
      'See bead #641',
      'Clean up (009.1)',
    ],
    'the word of deny list line 3': ['on a quux widget.'],
  };
  for (const [what, lines] of Object.entries(cases)) {
    test(`finds ${what}`, () => {
      for (const line of lines) assert.ok(forbidden(line, { beadIds, deny }).includes(what), line);
    });
  }

  test('passes plain lines', () => {
    for (const line of [
      'Release 0.1.0-alpha.3 adds /review and https://example.com/home/x.',
      'Raise the cap of the list (#12)',
      'Change the list (raise the cap now)',
      'Use std::fs and a 3:45 timer (1a2b3c4d)',
      'Change apps/web/src and docs/dev-setup.md',
      'Quux Widgets',
      'Update Node.js to 24.1.0',
      '- X (#641)',
      'App build: 641',
      'Show 641 words and 009 lines',
      'Report a corrupt file: retry',
      'The timer shows 3:45:00: then stops',
    ]) {
      assert.deepEqual(forbidden(line, { beadIds, deny }), [], line);
    }
  });

  test('the default line has no bead id and no commit type', () => {
    assert.equal(plainLine('fix!: keep it (s4n2, qrs.4) (#3)', beadIds), 'Keep it');
    assert.equal(plainLine('Speed up (a lot) (#3)', beadIds), 'Speed up (a lot)');
  });
});
