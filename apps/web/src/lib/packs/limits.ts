/**
 * The size limits of a pack. The installer refuses a pack that passes one, and the pack build
 * fails first: it has the same numbers in `packages/content-tools/src/pack/format.ts`, and a test
 * there compares the two. Keep this module free of imports, so that the test can load it.
 *
 * The audio set is about 3,000 clips and 14 MiB (ADR-0002). A manifest entry of an audio file is
 * about 300 bytes (ADR-0009 section 10), so a full file list is about 1.2 MiB.
 */
export const MANIFEST_LIMIT = 2 * 1024 * 1024;
export const FILES_LIMIT = 4096;
export const ASSETS_LIMIT = 64 * 1024 * 1024;
