// Which end-to-end specs a change selects (docs/building.md, "Selected end-to-end tests"). The
// test select.test.ts fails if a spec or a folder of src/lib is missing here, or if a path does
// not exist. CI runs every spec, so a gap here costs a slower red build, not a missed failure.

/** The specs that always run, in Chromium, Firefox and WebKit. */
export const SMOKE = ['smoke.spec.ts', 'pack-signature.spec.ts'];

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
  'lesson.spec.ts',
  'listening.spec.ts',
  'matching.spec.ts',
  'recall.spec.ts',
  'recognition.spec.ts',
  'tracing.spec.ts',
  'typing.spec.ts',
];

const HOME = [
  'axe.spec.ts',
  'onboarding.spec.ts',
  'path.spec.ts',
  'path-focus.spec.ts',
  'progress.spec.ts',
  'redo.spec.ts',
  'style.spec.ts',
];

/**
 * Paths from the repository root, with the specs of e2e/ that they select. A path that ends in
 * `/` covers all files in the folder. The specs `tti.spec.ts` and `fold-time.spec.ts` are timing
 * tests: only a change of the timing code selects them.
 */
export const MAP: Record<string, string[] | typeof ALL> = {
  'apps/web/src/lib/api/': ACCOUNT,
  'apps/web/src/lib/auth/': ACCOUNT,
  'apps/web/src/lib/db/': ALL,
  'apps/web/src/lib/dictionary/': ['dictionary.spec.ts', 'dictionary-entry.spec.ts'],
  'apps/web/src/lib/events/': [
    'due-reviews.spec.ts',
    'event-log.spec.ts',
    'lesson.spec.ts',
    'path.spec.ts',
    'progress.spec.ts',
    'redo.spec.ts',
    'sync.spec.ts',
  ],
  'apps/web/src/lib/i18n/': ALL,
  'apps/web/src/lib/keyboard/': [
    'keyboard.spec.ts',
    'keyboard-a11y.spec.ts',
    'recall.spec.ts',
    'typing.spec.ts',
  ],
  'apps/web/src/lib/layout/': ['pinned-parts.spec.ts'],
  'apps/web/src/lib/lesson/': [...QUIZ, 'due-reviews.spec.ts', 'redo.spec.ts'],
  'apps/web/src/lib/onboarding/': ['onboarding.spec.ts'],
  'apps/web/src/lib/packs/': [
    'audio-player.spec.ts',
    'dictionary.spec.ts',
    'lesson.spec.ts',
    'lesson-install.spec.ts',
    'offline.spec.ts',
    'pack-signature.spec.ts',
    'path.spec.ts',
    'update.spec.ts',
  ],
  'apps/web/src/lib/path/': [...HOME, 'offline.spec.ts'],
  'apps/web/src/lib/player/': [
    ...QUIZ,
    'audio-player.spec.ts',
    'device-voice.spec.ts',
    'draft-banner.spec.ts',
    'due-reviews.spec.ts',
    'lesson-fonts.spec.ts',
    'letter-names.spec.ts',
  ],
  'apps/web/src/lib/privacy/': ['privacy.spec.ts', 'review.spec.ts'],
  'apps/web/src/lib/pwa/': ['install.spec.ts', 'offline.spec.ts', 'update.spec.ts'],
  'apps/web/src/lib/report/': ['problem-report.spec.ts'],
  'apps/web/src/lib/review/': ['review.spec.ts', 'review-links.spec.ts'],
  'apps/web/src/lib/settings/': [
    'axe.spec.ts',
    'device-voice.spec.ts',
    'keyboard.spec.ts',
    'letter-names.spec.ts',
    'problem-report.spec.ts',
    'style.spec.ts',
    'theme.spec.ts',
  ],
  'apps/web/src/lib/srs/': [
    'due-reviews.spec.ts',
    'lesson.spec.ts',
    'path.spec.ts',
    'progress.spec.ts',
  ],
  'apps/web/src/lib/sync/': ['sync.spec.ts'],
  'apps/web/voice-check/': ['voice-check.spec.ts'],
  'apps/web/e2e/lib/capture.ts': ['screenshots.spec.ts'],
  'apps/web/e2e/lib/shots.ts': ['screenshots.spec.ts'],
  'apps/web/e2e/lib/tti.ts': ['fold-time.spec.ts', 'tti.spec.ts'],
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
  /^apps\/web\/(e2e\/(api|stack|shots)|screenreader)\//,
  /^apps\/web\/(playwright\.(api|stack|nvda|talkback)|screenshots)\.config\.ts$/,
];
