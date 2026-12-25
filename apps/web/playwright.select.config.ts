// The projects of `npm run test:e2e:select`: the selection of e2e/select/run.ts, in one run, so
// that the app builds one time. All other settings are those of playwright.config.ts.
import { defineConfig, type Project } from '@playwright/test';
import base from './playwright.config';
import { ports } from './e2e/lib/ports';
import { SMOKE, WEBKIT_ONLY } from './e2e/select/map';
import type { Selection } from './e2e/select/select';

const selection: Selection = process.env.OT_E2E_SELECT
  ? (JSON.parse(process.env.OT_E2E_SELECT) as Selection)
  : { smoke: SMOKE, chromium: [], timing: [], reasons: [] };

/** The project of playwright.config.ts with this name, with only the specs of `files`. */
function project(name: string, files: string[], as = name): Project {
  const found = base.projects?.find((p) => p.name === name);
  if (!found) throw new Error(`playwright.config.ts has no project "${name}"`);
  return { ...found, name: as, testMatch: files.map((file) => `**/e2e/${file}`), dependencies: [] };
}

const webkitOnly = WEBKIT_ONLY.filter((file) => selection.chromium.includes(file));

const tests: Project[] = [
  project('chromium', selection.smoke, 'smoke-chromium'),
  project('firefox', selection.smoke, 'smoke-firefox'),
  project('webkit', selection.smoke, 'smoke-webkit'),
  // No Chromium project when the changes select no spec for it.
  ...(selection.chromium.length ? [project('chromium', selection.chromium)] : []),
  // The `chromium` project ignores these specs.
  ...(webkitOnly.length ? [project('webkit', webkitOnly, 'webkit-only')] : []),
];

// Without its spec, the voice check page is not built. Its server is the one on its port.
const voiceCheck = selection.chromium.includes('voice-check.spec.ts');
const servers = [base.webServer!]
  .flat()
  .filter((server) => voiceCheck || new URL(server.url!).port !== String(ports.voiceCheck));

// Not defineConfig(base, ...): it merges the projects by name, so every project of the base
// would stay.
export default defineConfig({
  ...base,
  webServer: servers,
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
