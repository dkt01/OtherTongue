// The time limits of the end-to-end tests. They leave room for a busy machine, where parallel
// runs load the CPU (bead OtherTongue-1yav). A run that passes does not take longer, and a real
// hang still fails. The performance budgets are not here: they are numbers in their specs.

/**
 * For a step that builds the app, such as the start of a web server. On a busy machine, the build
 * alone took 25 s and the start was longer than the Playwright default of 60 s. With an
 * artificial load, the build command took 119 s.
 */
export const BUILD_TIMEOUT_MS = 5 * 60_000;

/** For `defineConfig`. The Playwright defaults are 5 s for an assertion and 30 s for a test. */
export const testTimeouts = {
  expect: { timeout: 15_000 },
  timeout: 60_000,
};
