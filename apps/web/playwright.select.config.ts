// The projects of `npm run test:e2e:select`: the selection of e2e/select/run.ts, in one run, so
// that the app builds one time. All other settings are those of playwright.config.ts.
import { defineConfig, type Project } from '@playwright/test';
import base from './playwright.config';
import { SMOKE } from './e2e/select/map';
import type { Selection } from './e2e/select/select';

const selection: Selection = process.env.OT_E2E_SELECT
  ? (JSON.parse(process.env.OT_E2E_SELECT) as Selection)
  : { smoke: SMOKE, chromium: [], timing: [], reasons: [] };

/** The project of playwright.config.ts with this name, with only the specs of `files`. */
function project(name: string, files: string[], as = name): Project {
  const found = base.projects!.find((p) => p.name === name)!;
  return { ...found, name: as, testMatch: files.map((file) => `**/e2e/${file}`), dependencies: [] };
}

const tests: Project[] = [
  project('chromium', selection.smoke, 'smoke-chromium'),
  project('firefox', selection.smoke, 'smoke-firefox'),
  project('webkit', selection.smoke, 'smoke-webkit'),
  // A project with an empty list of files matches nothing, but Playwright then lists no test.
  ...(selection.chromium.length ? [project('chromium', selection.chromium)] : []),
];

// Not defineConfig(base, ...): it merges the projects by name, so every project of the base
// would stay.
/** The servers of the base: the API stub, the app and, last, the voice check page. */
const servers = [base.webServer!].flat();
const voiceCheck = selection.chromium.includes('voice-check.spec.ts');

export default defineConfig({
  ...base,
  // Without its spec, the voice check page is not built.
  webServer: voiceCheck ? servers : servers.slice(0, -1),
  projects: [
    ...tests,
    // After the other tests, one at a time, so that nothing takes CPU time from a measurement.
    ...selection.timing.map((file, i): Project => ({
      ...project(file.replace('.spec.ts', ''), [file]),
      dependencies: [
        ...tests.map((p) => p.name!),
        ...selection.timing.slice(0, i).map((f) => f.replace('.spec.ts', '')),
      ],
      workers: 1,
    })),
  ],
});
