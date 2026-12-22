// Signs the content pack manifests of a release, and puts the signatures next to the manifests
// (ADR-0002 "Signature", ADR-0014 section 7, rule 5). The signing job holds the private key, so
// this script imports only Node.js built-in modules and never prints the key.
//
//   node scripts/pack-signature.mjs sign <manifests folder> <out folder>
//       reads OT_PACK_SIGNING_KEY (PKCS#8 PEM) and MODE (alpha or strict)
//   node scripts/pack-signature.mjs attach <signatures folder> <packs folder>
//       reads MODE, verifies each signature and copies it next to its manifest
//   node scripts/pack-signature.mjs keygen <private key file>
//       for a person: writes a new private key and prints the public key
//
// docs/building.md, "Pack signature".
import { createPrivateKey, createPublicKey, generateKeyPairSync, sign, verify } from 'node:crypto';
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  realpathSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

/** The public keys that the app trusts: the current key and the next key. */
const KEYS_FILE = fileURLToPath(
  new URL('../apps/web/src/lib/packs/signing-keys.json', import.meta.url),
);
const PREFIX = Buffer.from('othertongue-pack-manifest-v1\0', 'ascii');
const PACK_ID = /^[a-z]{2,3}-core$/;
const PUBLIC_KEY = /^[A-Za-z0-9+/]{43}=$/; // 32 bytes in base64
const SIGNATURE_BYTES = 64;

export const signedBytes = (manifest) => Buffer.concat([PREFIX, manifest]);

export const rawPublicKey = (key) =>
  Buffer.from(key.export({ format: 'jwk' }).x, 'base64url').toString('base64');

/** The key list, as public key objects. An entry that is not a raw Ed25519 key fails. */
export function readKeys(file = KEYS_FILE) {
  const { keys } = JSON.parse(readFileSync(file, 'utf8'));
  if (!Array.isArray(keys)) throw new Error(`${file} has no list "keys".`);
  return keys.map((key) => {
    if (typeof key !== 'string' || !PUBLIC_KEY.test(key)) {
      throw new Error(`${file}: each key is a raw 32-byte Ed25519 public key in base64.`);
    }
    const x = Buffer.from(key, 'base64').toString('base64url');
    return createPublicKey({ key: { kty: 'OKP', crv: 'Ed25519', x }, format: 'jwk' });
  });
}

function requireMode(mode) {
  if (mode !== 'alpha' && mode !== 'strict') throw new Error('MODE must be "alpha" or "strict".');
}

function refuseStrictWithoutKeys(mode) {
  if (mode === 'strict') {
    throw new Error(
      'The key list is empty, and a strict release must have signed packs. Add the public keys ' +
        '(docs/building.md, "Pack signature").',
    );
  }
}

/** The pack folders below `folder`. Anything else there stops the run, so nothing slips by. */
function packIds(folder) {
  const entries = readdirSync(folder, { withFileTypes: true });
  const other = entries.find((entry) => !entry.isDirectory() || !PACK_ID.test(entry.name));
  if (other) throw new Error(`${join(folder, other.name)} is not a pack folder.`);
  if (entries.length === 0) throw new Error(`${folder} has no pack.`);
  return entries.map((entry) => entry.name).sort();
}

function privateKeyFrom(pem, keys) {
  if (!pem) throw new Error('The secret OT_PACK_SIGNING_KEY is not set in this environment.');
  let key;
  try {
    key = createPrivateKey(pem);
  } catch {
    // No detail: a message about the value must not reach the log.
  }
  if (key?.asymmetricKeyType !== 'ed25519') {
    throw new Error('OT_PACK_SIGNING_KEY is not an unencrypted Ed25519 private key in PEM.');
  }
  const own = rawPublicKey(createPublicKey(key));
  if (!keys.some((listed) => rawPublicKey(listed) === own)) {
    throw new Error('The public half of OT_PACK_SIGNING_KEY is not in the key list.');
  }
  return key;
}

/**
 * Writes `<out>/<packId>/manifest.sig` for each manifest. Returns false, and writes nothing, for
 * an alpha release with an empty key list.
 */
export function signPacks({ manifests, out, mode, pem, keys }) {
  requireMode(mode);
  if (keys.length === 0) {
    refuseStrictWithoutKeys(mode);
    return false;
  }
  const key = privateKeyFrom(pem, keys);
  // Check every manifest before the first signature.
  const packs = packIds(manifests).map((packId) => {
    const bytes = readFileSync(join(manifests, packId, 'manifest.json'));
    const manifest = JSON.parse(bytes);
    if (manifest.packId !== packId || manifest.mode !== mode) {
      throw new Error(`The manifest in ${packId} is not the ${mode} manifest of this pack.`);
    }
    return { packId, bytes };
  });
  for (const { packId, bytes } of packs) {
    mkdirSync(join(out, packId), { recursive: true });
    writeFileSync(join(out, packId, 'manifest.sig'), sign(null, signedBytes(bytes), key));
  }
  return true;
}

/**
 * Copies the signature of each pack next to its manifest, after it verifies over those bytes. So
 * the image ships the bytes that were signed. Returns the pack IDs, none with an empty key list.
 */
export function attachSignatures({ signatures, packs, mode, keys }) {
  requireMode(mode);
  if (keys.length === 0) {
    refuseStrictWithoutKeys(mode);
    return [];
  }
  const verified = packIds(packs).map((packId) => {
    const file = join(signatures, packId, 'manifest.sig');
    if (!existsSync(file)) throw new Error(`No signature for the pack ${packId}.`);
    const signature = readFileSync(file);
    const bytes = signedBytes(readFileSync(join(packs, packId, 'manifest.json')));
    if (
      signature.length !== SIGNATURE_BYTES ||
      !keys.some((key) => verify(null, bytes, key, signature))
    ) {
      throw new Error(
        `The signature of ${packId} does not verify with a listed key over the built manifest.`,
      );
    }
    return { packId, signature };
  });
  for (const { packId, signature } of verified) {
    writeFileSync(join(packs, packId, 'manifest.sig'), signature);
  }
  return verified.map((pack) => pack.packId);
}

/** Writes a new private key, and returns the public key. It never replaces a file. */
export function keygen(file) {
  const target = resolve(file);
  // The real path, so that a link into a checkout does not pass. Each worktree has this script.
  for (let dir = realpathSync.native(dirname(target)); ; dir = dirname(dir)) {
    if (existsSync(join(dir, 'scripts', 'pack-signature.mjs'))) {
      throw new Error(`${target} is inside the repository. Choose a folder outside it.`);
    }
    if (dirname(dir) === dir) break;
  }
  const { publicKey, privateKey } = generateKeyPairSync('ed25519');
  const pem = privateKey.export({ type: 'pkcs8', format: 'pem' });
  writeFileSync(target, pem, { flag: 'wx', mode: 0o600 });
  return rawPublicKey(publicKey);
}

function append(file, text) {
  if (file) appendFileSync(file, text);
}

const commands = {
  sign(env, [manifests, out]) {
    const signed = signPacks({
      manifests,
      out,
      mode: env.MODE,
      pem: env.OT_PACK_SIGNING_KEY,
      keys: readKeys(),
    });
    const message = signed
      ? 'The content pack manifests are signed.'
      : 'The content packs of this release are NOT signed: the key list is empty.';
    console.log(signed ? message : `::warning::${message}`);
    append(env.GITHUB_STEP_SUMMARY, `${signed ? message : `**Warning:** ${message}`}\n`);
    append(env.GITHUB_OUTPUT, `signed=${signed}\n`);
  },
  attach(env, [signatures, packs]) {
    const attached = attachSignatures({ signatures, packs, mode: env.MODE, keys: readKeys() });
    console.log(
      attached.length > 0
        ? `Verified and added the signatures of: ${attached.join(', ')}.`
        : 'The key list is empty: the packs have no signature.',
    );
  },
  keygen(_env, [file]) {
    const publicKey = keygen(file);
    console.log(`Public key, for the list "keys" in signing-keys.json:\n"${publicKey}"`);
  },
};

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const [command, ...args] = process.argv.slice(2);
  try {
    const paths = command === 'keygen' ? 1 : 2;
    if (!Object.hasOwn(commands, command) || args.length !== paths) {
      throw new Error('Usage: pack-signature.mjs sign|attach <folder> <folder> | keygen <file>');
    }
    commands[command](process.env, args);
  } catch (error) {
    // `::error::` shows the message on the run page.
    console.error(`::error::${error.message}`);
    process.exitCode = 1;
  }
}
