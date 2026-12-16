// Every key in this file is made at run time. The repository has no private key.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createPrivateKey, createPublicKey, generateKeyPairSync, verify } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { attachSignatures, keygen, readKeys, signPacks } from './pack-signature.mjs';

const script = fileURLToPath(new URL('./pack-signature.mjs', import.meta.url));
const root = fileURLToPath(new URL('../', import.meta.url));

let folder;
before(() => {
  folder = realpathSync(mkdtempSync(join(tmpdir(), 'pack-signature-')));
});
after(() => rmSync(folder, { recursive: true, force: true }));

const fresh = () => mkdtempSync(join(folder, 'case-'));

function pair() {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519');
  const listed = Buffer.from(publicKey.export({ format: 'jwk' }).x, 'base64url').toString('base64');
  return { publicKey, listed, pem: privateKey.export({ type: 'pkcs8', format: 'pem' }) };
}

function write(path, text) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
}

function keyList(...listed) {
  const file = join(fresh(), 'keys.json');
  write(file, JSON.stringify({ keys: listed }));
  return readKeys(file);
}

function packs(mode = 'alpha', ids = ['te-core']) {
  const out = fresh();
  for (const packId of ids) {
    write(join(out, packId, 'manifest.json'), `{"packId":"${packId}","mode":"${mode}"}\n`);
  }
  return out;
}

const signature = (dir, packId = 'te-core') => join(dir, packId, 'manifest.sig');

describe('sign and verify', () => {
  test('the signature is 64 bytes over the prefix, a zero byte and the manifest bytes', () => {
    const { publicKey, listed, pem } = pair();
    const manifests = packs('alpha', ['te-core', 'hi-core']);
    const out = fresh();
    const keys = keyList(listed);
    assert.equal(signPacks({ manifests, out, mode: 'alpha', pem, keys }), true);
    for (const packId of ['te-core', 'hi-core']) {
      const bytes = readFileSync(signature(out, packId));
      assert.equal(bytes.length, 64);
      // Built here, not with the script's own function.
      const manifest = readFileSync(join(manifests, packId, 'manifest.json'));
      const message = Buffer.concat([
        Buffer.from('othertongue-pack-manifest-v1'),
        Buffer.from([0]),
        manifest,
      ]);
      assert.ok(verify(null, message, publicKey, bytes));
      assert.ok(!verify(null, manifest, publicKey, bytes), 'no signature without the prefix');
    }
  });

  test('attach copies each signature next to the built manifest, with either listed key', () => {
    const current = pair();
    const next = pair();
    const keys = keyList(current.listed, next.listed);
    for (const { pem } of [current, next]) {
      const out = fresh();
      signPacks({ manifests: packs('strict'), out, mode: 'strict', pem, keys });
      const built = packs('strict');
      const attached = attachSignatures({ signatures: out, packs: built, mode: 'strict', keys });
      assert.deepEqual(attached, ['te-core']);
      assert.deepEqual(readFileSync(signature(built)), readFileSync(signature(out)));
    }
  });

  test('attach fails on changed bytes, a missing or bad signature and an unlisted key', () => {
    const { listed, pem } = pair();
    const keys = keyList(listed);
    const out = fresh();
    signPacks({ manifests: packs(), out, mode: 'alpha', pem, keys });
    const attach = (built, options = {}) =>
      attachSignatures({ signatures: out, packs: built, mode: 'alpha', keys, ...options });

    const changed = packs();
    write(join(changed, 'te-core', 'manifest.json'), '{"packId":"te-core","mode":"alpha"}');
    assert.throws(() => attach(changed), /does not verify/);
    assert.ok(!existsSync(signature(changed)));

    // One pack of two has no signature: nothing is copied.
    const two = packs('alpha', ['te-core', 'hi-core']);
    assert.throws(() => attach(two), /No signature for the pack hi-core/);
    assert.ok(!existsSync(signature(two)));

    assert.throws(() => attach(packs(), { keys: keyList(pair().listed) }), /does not verify/);
    assert.throws(() => attach(packs(), { signatures: join(folder, 'none') }), /No signature/);

    writeFileSync(signature(out), readFileSync(signature(out)).subarray(1));
    assert.throws(() => attach(packs()), /does not verify/);
  });

  test('attach refuses a packs folder with no pack or with another entry', () => {
    const keys = keyList(pair().listed);
    const attach = (built) =>
      attachSignatures({ signatures: fresh(), packs: built, mode: 'alpha', keys });
    assert.throws(() => attach(fresh()), /has no pack/);
    const extra = packs();
    write(join(extra, 'other.json'), '{}');
    assert.throws(() => attach(extra), /is not a pack folder/);
  });
});

describe('empty key list and wrong secrets', () => {
  const { listed, pem } = pair();
  const sign = (options) =>
    signPacks({
      manifests: packs(),
      out: fresh(),
      mode: 'alpha',
      pem,
      keys: keyList(listed),
      ...options,
    });

  test('an alpha release is not signed, and a strict release fails', () => {
    const out = fresh();
    assert.equal(sign({ keys: [], out, pem: undefined }), false);
    assert.ok(!existsSync(join(out, 'te-core')));
    assert.throws(() => sign({ keys: [], mode: 'strict' }), /strict release must have signed/);

    const attach = (mode) =>
      attachSignatures({ signatures: join(folder, 'none'), packs: packs(), mode, keys: [] });
    assert.deepEqual(attach('alpha'), []);
    assert.throws(() => attach('strict'), /strict release must have signed/);
  });

  test('a missing or invalid secret, or a key outside the list, fails and is not printed', () => {
    const rsa = generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey.export({
      type: 'pkcs8',
      format: 'pem',
    });
    const encrypted = createPrivateKey(pem).export({
      type: 'pkcs8',
      format: 'pem',
      cipher: 'aes-256-cbc',
      passphrase: 'x',
    });
    for (const [value, expected] of [
      [undefined, /is not set/],
      ['', /is not set/],
      ['not a key', /not an unencrypted Ed25519/],
      [rsa, /not an unencrypted Ed25519/],
      [encrypted, /not an unencrypted Ed25519/],
      [pair().pem, /not in the key list/],
    ]) {
      assert.throws(
        () => sign({ pem: value }),
        (error) => expected.test(error.message) && !(value && error.message.includes(value)),
      );
    }
  });

  test('refuses another mode, a foreign manifest and no manifest', () => {
    assert.throws(() => sign({ mode: 'beta' }), /MODE must be/);
    assert.throws(() => sign({ manifests: packs('strict') }), /not the alpha manifest/);
    const foreign = fresh();
    write(join(foreign, 'te-core', 'manifest.json'), '{"packId":"hi-core","mode":"alpha"}');
    assert.throws(() => sign({ manifests: foreign }), /not the alpha manifest/);
    assert.throws(() => sign({ manifests: fresh() }), /has no pack/);
  });

  test('a list entry that is not a raw public key fails', () => {
    for (const entry of ['', 'abc', pair().pem, Buffer.alloc(31).toString('base64'), 1]) {
      assert.throws(() => keyList(entry), /raw 32-byte Ed25519/);
    }
  });
});

describe('command line', () => {
  /** A copy of the script with its own key list, as a checkout has it. */
  function checkout(...listed) {
    const tree = fresh();
    write(join(tree, 'scripts', 'pack-signature.mjs'), readFileSync(script));
    write(
      join(tree, 'apps', 'web', 'src', 'lib', 'packs', 'signing-keys.json'),
      JSON.stringify({ keys: listed }),
    );
    return (args, env) => {
      const summary = join(tree, 'summary');
      const output = join(tree, 'output');
      for (const file of [summary, output]) rmSync(file, { force: true });
      const result = spawnSync(
        process.execPath,
        [join(tree, 'scripts', 'pack-signature.mjs'), ...args],
        {
          encoding: 'utf8',
          env: {
            ...process.env,
            OT_PACK_SIGNING_KEY: '',
            GITHUB_STEP_SUMMARY: summary,
            GITHUB_OUTPUT: output,
            ...env,
          },
        },
      );
      const read = (file) => (existsSync(file) ? readFileSync(file, 'utf8') : '');
      return { ...result, summary: read(summary), output: read(output) };
    };
  }

  test('sign and attach with a key: signed=true, and the key is in no output', () => {
    const { listed, pem } = pair();
    const run = checkout(listed);
    const out = fresh();
    const signed = run(['sign', packs(), out], { MODE: 'alpha', OT_PACK_SIGNING_KEY: pem });
    assert.equal(signed.status, 0, signed.stderr);
    assert.equal(signed.output, 'signed=true\n');
    const built = packs();
    const attached = run(['attach', out, built], { MODE: 'alpha' });
    assert.equal(attached.status, 0, attached.stderr);
    assert.ok(existsSync(signature(built)));
    const secret = pem.split('\n')[1];
    for (const text of [signed.stdout, signed.stderr, signed.summary, attached.stdout]) {
      assert.ok(!text.includes(secret));
    }
  });

  test('an empty list warns in the log and the summary: signed=false', () => {
    const result = checkout()(['sign', packs(), fresh()], { MODE: 'alpha' });
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /::warning::.*NOT signed/);
    assert.match(result.summary, /NOT signed/);
    assert.equal(result.output, 'signed=false\n');
  });

  test('a failure exits with 1, an error line and no output', () => {
    const result = checkout()(['sign', packs('strict'), fresh()], { MODE: 'strict' });
    assert.equal(result.status, 1);
    assert.match(result.stderr, /^::error::/);
    assert.equal(result.output, '');
    assert.equal(checkout()(['sign', 'one'], {}).status, 1);
  });

  test('the committed key list is valid', () => {
    assert.ok(readKeys().length <= 2);
  });
});

describe('keygen', () => {
  test('writes a private key that signs for the printed public key, and never replaces it', () => {
    const file = join(fresh(), 'current.pem');
    const result = spawnSync(process.execPath, [script, 'keygen', file], { encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr);
    const listed = /^"([A-Za-z0-9+/]{43}=)"$/m.exec(result.stdout)[1];
    const pem = readFileSync(file, 'utf8');
    assert.ok(!result.stdout.includes('PRIVATE'));
    assert.equal(
      keyList(listed)[0].export({ format: 'jwk' }).x,
      createPublicKey(pem).export({ format: 'jwk' }).x,
    );
    if (process.platform !== 'win32') assert.equal(statSync(file).mode & 0o777, 0o600);
    assert.throws(() => keygen(file), /EEXIST/);
    assert.equal(readFileSync(file, 'utf8'), pem);
  });

  test('refuses a path inside the repository', () => {
    for (const file of [join(root, 'key.pem'), join(root, 'scripts', 'key.pem')]) {
      assert.throws(() => keygen(file), /inside the repository/);
      assert.ok(!existsSync(file));
    }
  });
});
