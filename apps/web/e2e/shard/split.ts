// The split of the end-to-end tests into CI shards (docs/building.md, "CI jobs").
//
// Playwright `--shard` gives each shard one unbroken slice of the test list. The slow files are next
// to each other (all of them, for Firefox), so one slice took much longer than another. This split
// deals the tests out one by one, so each shard gets about the same part of each file.

/** The parts of the JSON report of `playwright test --list` that the split reads. */
export interface Suite {
  title: string;
  file: string;
  specs?: { title: string; tests: { projectName: string }[] }[];
  suites?: Suite[];
}

/** One `--test-list` line for each test: `[project] › file › describe titles › title`. */
export function testLines(files: Suite[]): string[] {
  const lines: string[] = [];
  const walk = (suite: Suite, titles: string[]) => {
    for (const spec of suite.specs ?? []) {
      const path = [...titles, spec.title];
      // `›` separates the parts of a line, so a title that has it would select no test.
      if (path.some((title) => title.includes('›'))) {
        throw new Error(`A test title must not contain "›": ${suite.file}: ${path.join(' / ')}`);
      }
      // Playwright trims each line of the list, so such a title would select no test too.
      if (path.some((title) => title !== title.trim() || /[\r\n]/.test(title))) {
        throw new Error(
          `A test title must not have a line break or a space at an end: ${suite.file}: ${JSON.stringify(path)}`,
        );
      }
      for (const test of spec.tests) {
        lines.push([`[${test.projectName}]`, suite.file, ...path].join(' › '));
      }
    }
    // Playwright leaves the empty title of an anonymous describe out of the title of a test.
    for (const child of suite.suites ?? []) {
      walk(child, child.title ? [...titles, child.title] : titles);
    }
  };
  // The title of a file suite is the file name, which the line has already.
  for (const file of files) walk(file, []);
  return lines;
}

/** `"3/7"` as `{ current: 3, total: 7 }`. */
export function parseShard(text: string | undefined): { current: number; total: number } {
  const match = /^(\d+)\/(\d+)$/.exec(text ?? '');
  const current = Number(match?.[1]);
  const total = Number(match?.[2]);
  if (!(current >= 1 && current <= total)) {
    throw new Error(`Give --shard=<current>/<total>, not "${text ?? ''}".`);
  }
  return { current, total };
}

/** Every `total`th line, so that the parts together are all the lines, each one time. */
export function deal(lines: string[], current: number, total: number): string[] {
  return lines.filter((_, i) => i % total === current - 1);
}
