/** The hashes that the audio tools compare. */
import { createHash } from 'node:crypto';

export const sha256 = (bytes: Uint8Array): string =>
  createHash('sha256').update(bytes).digest('hex');

/** A git object ID: SHA-1, or SHA-256 as in this repository. */
export const GIT_ID = /^[a-f0-9]{40}([a-f0-9]{24})?$/;
