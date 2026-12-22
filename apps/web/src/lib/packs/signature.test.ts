// @vitest-environment node
import { generateKeyPairSync } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
// @ts-expect-error The release script is plain JavaScript with no types.
import { readKeys, signPacks } from '../../../../../scripts/pack-signature.mjs';
import { listedKeys, signedByListedKey } from './signature';
import signingKeys from './signing-keys.json';

describe('pack signature keys', () => {
  it('accepts the signature that the release script writes', () => {
    const { publicKey, privateKey } = generateKeyPairSync('ed25519');
    const key = Buffer.from(publicKey.export({ format: 'jwk' }).x!, 'base64url').toString('base64');
    const dir = mkdtempSync(join(tmpdir(), 'ot-sig-'));
    try {
      const manifest = JSON.stringify({ packId: 'te-core', mode: 'alpha' });
      mkdirSync(join(dir, 'in', 'te-core'), { recursive: true });
      writeFileSync(join(dir, 'in', 'te-core', 'manifest.json'), manifest);
      signPacks({
        manifests: join(dir, 'in'),
        out: join(dir, 'out'),
        mode: 'alpha',
        pem: privateKey.export({ type: 'pkcs8', format: 'pem' }),
        keys: [publicKey],
      });
      const signature = readFileSync(join(dir, 'out', 'te-core', 'manifest.sig'));
      const bytes = new TextEncoder().encode(manifest);
      expect(signedByListedKey(bytes, new Uint8Array(signature), [key])).toBe(true);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('lists the current key and the next key, each a different raw public key', () => {
    expect(readKeys()).toHaveLength(2);
    expect(new Set(signingKeys.keys).size).toBe(2);
  });

  it('asks for the listed keys only in a build that serves release packs', () => {
    expect(listedKeys({ DEV: false, MODE: 'production' })).toBe(signingKeys.keys);
    expect(listedKeys({ DEV: true, MODE: 'development' })).toEqual([]);
    expect(listedKeys({ DEV: false, MODE: 'e2e' })).toEqual([]);
  });
});
