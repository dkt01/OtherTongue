/**
 * The signature of a pack manifest (ADR-0002, "Signature", items 1 to 4). The release signs it
 * with `scripts/pack-signature.mjs`.
 */
import { ed25519 } from '@noble/curves/ed25519.js';
import signingKeys from './signing-keys.json';

export interface PackTrust {
  /** Raw Ed25519 public keys in base64: the current key and the next key. */
  keys: readonly string[];
  /** The lowest version of each pack that the app accepts. */
  minVersions: Readonly<Record<string, number>>;
}

/**
 * An empty key list means that no release is signed yet, so the app asks for no signature. The
 * dev server and the e2e build make their own unsigned packs, so they use no keys.
 */
export const listedKeys = (env: { DEV: boolean; MODE: string }): readonly string[] =>
  env.DEV || env.MODE === 'e2e' ? [] : signingKeys.keys;

export const APP_TRUST: PackTrust = {
  keys: listedKeys(import.meta.env),
  // Raise a value to stop the install of an old, signed pack that has a known error.
  minVersions: { 'te-core': 1 },
};

export const SIGNATURE_BYTES = 64;
const PREFIX = new TextEncoder().encode('othertongue-pack-manifest-v1\0');

/** True if one of the keys signed exactly these manifest bytes. */
export function signedByListedKey(
  manifest: Uint8Array,
  signature: Uint8Array,
  keys: readonly string[],
): boolean {
  if (signature.length !== SIGNATURE_BYTES) return false;
  const message = new Uint8Array(PREFIX.length + manifest.length);
  message.set(PREFIX);
  message.set(manifest, PREFIX.length);
  return keys.some((key) => {
    const publicKey = Uint8Array.from(atob(key), (c) => c.charCodeAt(0));
    // The strict rules of RFC 8032, not the wider default of the library (ZIP 215).
    return ed25519.verify(signature, message, publicKey, { zip215: false });
  });
}
