// Which end-to-end specs a change selects (docs/building.md, "Selected end-to-end tests"). The
// test select.test.ts fails if a spec or a folder of src/lib is missing here, or if a path does
// not exist. CI runs every spec, so a gap here costs a slower red build, not a missed failure.

/** The specs that always run, in Chromium, Firefox and WebKit. */
export const SMOKE = ['smoke.spec.ts', 'pack-signature.spec.ts'];

/** The specs that need WebKit. They run in a WebKit project, not in Chromium. */
export const WEBKIT_ONLY = ['lesson-install.spec.ts'];

/** A change in this place can break any screen. */
export const ALL = 'all';

const ACCOUNT = [
  'auth.spec.ts',
  'email.spec.ts',
  'new-codes.spec.ts',
  'privacy.spec.ts',
  'problem-report.spec.ts',
  'recovery.spec.ts',
  'review.spec.ts',
  'review-links.spec.ts',
  'sync.spec.ts',
];

const QUIZ = [
  'lesson-end.spec.ts',
  'lesson-end-days.spec.ts',
  'lesson.spec.ts',
  'lesson-layout.spec.ts',
  'listening.spec.ts',
  'matching.spec.ts',
  'motion.spec.ts',
  'recall.spec.ts',
  'recognition.spec.ts',
  'tracing.spec.ts',
  'typed-step-layout.spec.ts',
  'typing.spec.ts',
  'word-step.spec.ts',
];

/**
 * A festival day (docs/specs/festivals.md): the Home pages, and each other page. The festival
 * parts are on the Home pages, in the page shell, in Settings and in the culture notes.
 */
const FESTIVAL = ['festival.spec.ts', 'festival-pages.spec.ts'];

const HOME = [
  'axe.spec.ts',
  ...FESTIVAL,
  'forced-colors.spec.ts',
  'motion.spec.ts',
  'onboarding.spec.ts',
  'path.spec.ts',
  'path-focus.spec.ts',
  'places.spec.ts',
  'progress.spec.ts',
  'redo.spec.ts',
  'script-wrap.spec.ts',
  'style.spec.ts',
  'word-path.spec.ts',
];

// The culture notes are a view of the Dictionary: they use its data, its styles and its audio.
const DICTIONARY = ['culture.spec.ts', 'dictionary.spec.ts', 'dictionary-entry.spec.ts'];

const PACKS = [
  'audio-player.spec.ts',
  ...DICTIONARY,
  'lesson.spec.ts',
  'lesson-fonts.spec.ts',
  'lesson-install.spec.ts',
  'offline.spec.ts',
  'onboarding.spec.ts',
  'pack-signature.spec.ts',
  'path.spec.ts',
  'update.spec.ts',
];

const union = (...names: string[]) => [...new Set(names)];

/**
 * Paths from the repository root, with the specs of e2e/ that they select. A path that ends in
 * `/` covers all files in the folder. The first key that covers a file wins, so a key for one file
 * comes before the key of its folder. A folder selects the specs of the code that imports it too.
 * The specs `tti.spec.ts`, `fold-time.spec.ts` and `keyboard-timing.spec.ts` are timing tests. A
 * change of the code that they import selects them. A change of the keyboard code also selects
 * `keyboard-timing.spec.ts`.
 */
export const MAP: Record<string, string[] | typeof ALL> = {
  'apps/web/src/lib/api/': ACCOUNT,
  'apps/web/src/lib/auth/': union(
    ...ACCOUNT,
    'axe.spec.ts',
    'install.spec.ts',
    'path.spec.ts',
    'redo.spec.ts',
    'update.spec.ts',
  ),
  // The note of a festival on a day with 2 festivals is in festival-pages.spec.ts.
  'apps/web/src/lib/culture/': ['culture.spec.ts', 'festival-pages.spec.ts'],
  'apps/web/src/lib/db/': ALL,
  // The sizes of a word of the dictionary: script-wrap.spec.ts checks them with each course word.
  'apps/web/src/lib/dictionary/dictionary.css': [...DICTIONARY, 'script-wrap.spec.ts'],
  'apps/web/src/lib/dictionary/': DICTIONARY,
  'apps/web/src/lib/events/': union(
    ...QUIZ,
    ...DICTIONARY,
    'auth.spec.ts',
    'due-reviews.spec.ts',
    'event-log.spec.ts',
    'install.spec.ts',
    'path.spec.ts',
    'problem-report.spec.ts',
    'progress.spec.ts',
    'redo.spec.ts',
    'review.spec.ts',
    'sync.spec.ts',
    'voice-check.spec.ts',
  ),
  // The rule for the day, the skins of the app, the notice and the last line. The culture notes
  // read the day and the skins too.
  'apps/web/src/lib/festival/': ['culture.spec.ts', ...FESTIVAL],
  'apps/web/src/lib/i18n/': ALL,
  'apps/web/src/lib/keyboard/': [
    'forced-colors.spec.ts',
    'keyboard.spec.ts',
    'keyboard-a11y.spec.ts',
    // A timing test: it runs in its own project.
    'keyboard-timing.spec.ts',
    'recall.spec.ts',
    'typed-step-layout.spec.ts',
    'typing.spec.ts',
  ],
  // The frame of each main page uses the helper for pinned parts.
  'apps/web/src/lib/layout/': ALL,
  'apps/web/src/test/PinnedHarness.svelte': ['pinned-parts.spec.ts'],
  // Only Vitest tests import this file, so it selects no spec.
  'apps/web/src/test/practice-page.svelte.ts': [],
  'apps/web/src/lib/lesson/': union(
    ...QUIZ,
    'due-reviews.spec.ts',
    'path.spec.ts',
    'progress.spec.ts',
    'redo.spec.ts',
    'review.spec.ts',
  ),
  'apps/web/src/lib/onboarding/': ['onboarding.spec.ts', 'path.spec.ts'],
  'apps/web/src/lib/packs/db.ts': union(...PACKS, ...ACCOUNT),
  'apps/web/src/lib/packs/': PACKS,
  // Many screens outside path/ use these files.
  'apps/web/src/lib/path/Brand.svelte': ALL,
  'apps/web/src/lib/path/Masthead.svelte': ALL,
  'apps/web/src/lib/path/PageShell.svelte': ALL,
  'apps/web/src/lib/path/places.ts': ALL,
  'apps/web/src/lib/path/path.css': ALL,
  'apps/web/src/lib/path/plain-click.ts': ALL,
  'apps/web/src/lib/path/routes.ts': ALL,
  // Home starts the visit of the popup "What's new", and load.ts gives it its code.
  'apps/web/src/lib/path/Home.svelte': [...HOME, 'offline.spec.ts', 'whats-new.spec.ts'],
  'apps/web/src/lib/path/load.ts': [...HOME, 'offline.spec.ts', 'whats-new.spec.ts'],
  'apps/web/src/lib/path/': [...HOME, 'offline.spec.ts'],
  'apps/web/src/lib/player/Icon.svelte': ALL,
  'apps/web/src/lib/player/': union(
    ...QUIZ,
    ...DICTIONARY,
    'audio-player.spec.ts',
    // The play button of the audio card of /review.
    'review-audio.spec.ts',
    'device-voice.spec.ts',
    'draft-banner.spec.ts',
    'due-reviews.spec.ts',
    'lesson-fonts.spec.ts',
    'letter-names.spec.ts',
    'path.spec.ts',
    'progress.spec.ts',
    'redo.spec.ts',
    'voice-check.spec.ts',
  ),
  // The practice code has the day counts (docs/specs/practice-days.md). The lesson end shows them,
  // and so do the chips of the top bar and the note on Learn. The page shell and the load step of
  // home import this code. Settings imports it for the group "Motivation", and its tests are in
  // practice-days.spec.ts. A bead that shows the counts on another page adds the spec of that page
  // here. The time guard of the counts is in `fold-time.spec.ts`, a timing test.
  'apps/web/src/lib/practice/': union(
    ...HOME,
    'lesson-end.spec.ts',
    'lesson-end-days.spec.ts',
    'offline.spec.ts',
    'practice-days.spec.ts',
  ),
  'apps/web/src/lib/privacy/': ['privacy.spec.ts', 'review.spec.ts'],
  'apps/web/src/lib/pwa/': union(
    ...ACCOUNT,
    ...DICTIONARY,
    'install.spec.ts',
    'lesson.spec.ts',
    'offline.spec.ts',
    'onboarding.spec.ts',
    'path.spec.ts',
    'update.spec.ts',
  ),
  'apps/web/src/lib/report/': union(
    ...DICTIONARY,
    'auth.spec.ts',
    'email.spec.ts',
    'forced-colors.spec.ts',
    'lesson.spec.ts',
    'motion.spec.ts',
    'new-codes.spec.ts',
    'onboarding.spec.ts',
    'path.spec.ts',
    'problem-report.spec.ts',
  ),
  'apps/web/src/lib/review/': ['review.spec.ts', 'review-audio.spec.ts', 'review-links.spec.ts'],
  'apps/web/src/lib/settings/': union(
    ...ACCOUNT,
    ...DICTIONARY,
    'axe.spec.ts',
    'device-voice.spec.ts',
    'draft-banner.spec.ts',
    // The switch "Show festival decorations", and the 2 settings of a festival day.
    ...FESTIVAL,
    'forced-colors.spec.ts',
    'install.spec.ts',
    'keyboard.spec.ts',
    'keyboard-a11y.spec.ts',
    'lesson.spec.ts',
    'letter-names.spec.ts',
    'path.spec.ts',
    // The group "Motivation" of Settings: the 2 controls of the day counts.
    'practice-days.spec.ts',
    'recall.spec.ts',
    'recognition.spec.ts',
    'style.spec.ts',
    'theme.spec.ts',
    'typing.spec.ts',
    'update.spec.ts',
    // The row "What's new" of Settings.
    'whats-new.spec.ts',
  ),
  'apps/web/src/lib/srs/': union(
    ...QUIZ,
    ...DICTIONARY,
    'due-reviews.spec.ts',
    'event-log.spec.ts',
    'path.spec.ts',
    'progress.spec.ts',
    'redo.spec.ts',
    'sync.spec.ts',
  ),
  'apps/web/src/lib/sync/': union(
    ...DICTIONARY,
    'auth.spec.ts',
    'axe.spec.ts',
    // The place "You" says the sync state: its mark and its edge with forced colors.
    'forced-colors.spec.ts',
    'install.spec.ts',
    'onboarding.spec.ts',
    'path.spec.ts',
    'path-focus.spec.ts',
    'sync.spec.ts',
  ),
  // The popup shows on home and from the row in Settings.
  'apps/web/src/lib/whats-new/': ['path.spec.ts', 'whats-new.spec.ts'],
  'apps/web/voice-check/': ['voice-check.spec.ts'],
  'apps/web/e2e/lib/audio-set.ts': ['review-audio.spec.ts'],
  'apps/web/e2e/lib/capture.ts': ['screenshots.spec.ts'],
  'apps/web/e2e/lib/festival-data.ts': ['culture.spec.ts', ...FESTIVAL],
  'apps/web/e2e/lib/festival-page.ts': ['culture.spec.ts', ...FESTIVAL],
  'apps/web/e2e/lib/shots.ts': ['screenshots.spec.ts'],
  'apps/web/e2e/lib/task-layout.ts': ['lesson-layout.spec.ts', 'typed-step-layout.spec.ts'],
  'apps/web/e2e/lib/tti.ts': ['fold-time.spec.ts', 'keyboard-timing.spec.ts', 'tti.spec.ts'],
  'docs/legal/alpha-1-privacy-note.md': ['privacy.spec.ts'],
};

/** A file in one of these places can change what the end-to-end tests see. */
export const APP = ['apps/web/', 'packages/', 'package.json', 'package-lock.json', '.nvmrc'];

/** Files in APP that the end-to-end tests of `npm run test:e2e` do not read. */
export const NOT_APP = [
  /\.md$/,
  // Vitest tests. The other files of src/test/ are fixtures that the specs import.
  /\.test\.ts$/,
  // These have their own commands and configurations.
  /^apps\/web\/(e2e\/(api|select|shard|stack|shots)|screenreader)\//,
  /^apps\/web\/(playwright\.(api|stack|nvda|talkback)|screenshots)\.config\.ts$/,
];
