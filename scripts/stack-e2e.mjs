// `npm run test:e2e:stack`: runs apps/web/e2e/stack/ against the Caddy image, with a signed pack
// (docs/building.md). Needs Docker, the web build in apps/web/dist and the image of that build.
// OT_STACK_IMAGE names the image (default: othertongue-caddy).
//
// The signature key is new on each run and stays in memory. The app trusts only the keys in
// signing-keys.json, so the script puts the new public key in the place of the first listed key, in a
// copy of the built JavaScript file that holds the list. The container mounts that copy and the signed
// copy of the packs over its own files. So the build, the image and the key list do not change.
import { execFileSync, spawnSync } from 'node:child_process';
import { generateKeyPairSync } from 'node:crypto';
import {
  chmodSync,
  cpSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { attachSignatures, rawPublicKey, readKeys, signPacks } from './pack-signature.mjs';

const web = fileURLToPath(new URL('../apps/web/', import.meta.url));
const image = process.env.OT_STACK_IMAGE ?? 'othertongue-caddy';
const docker = (...args) => execFileSync('docker', args, { encoding: 'utf8' }).trim();

const temp = mkdtempSync(join(tmpdir(), 'ot-stack-e2e-'));
let container;
try {
  const packs = join(temp, 'packs');
  cpSync(join(web, 'dist', 'packs'), packs, { recursive: true });
  const { publicKey, privateKey } = generateKeyPairSync('ed25519');
  const ids = readdirSync(packs);
  if (ids.length === 0)
    throw new Error('apps/web/dist/packs has no pack folder: build the web app first');
  // All packs share one mode, so the first manifest gives it.
  const { mode } = JSON.parse(readFileSync(join(packs, ids[0], 'manifest.json'), 'utf8'));
  const keys = [publicKey];
  const signatures = join(temp, 'signatures');
  const pem = privateKey.export({ type: 'pkcs8', format: 'pem' });
  signPacks({ manifests: packs, out: signatures, mode, pem, keys });
  // Replaces the signature of a release build in the copy.
  attachSignatures({ signatures, packs, mode, keys });
  const runKey = rawPublicKey(publicKey);
  const [currentKey] = readKeys();
  if (!currentKey) {
    throw new Error('signing-keys.json has no key: the app build then asks for no signature');
  }
  const listedKey = rawPublicKey(currentKey);
  const assets = join(web, 'dist', 'assets');
  const chunks = readdirSync(assets).filter(
    (name) => name.endsWith('.js') && readFileSync(join(assets, name), 'utf8').includes(listedKey),
  );
  if (chunks.length === 0) {
    throw new Error(
      'No script in apps/web/dist/assets has the listed key: build the web app again',
    );
  }
  const mounts = chunks.map((name) => {
    const copy = join(temp, name);
    writeFileSync(copy, readFileSync(join(assets, name), 'utf8').replaceAll(listedKey, runKey));
    chmodSync(copy, 0o644);
    return `--volume=${copy}:/srv/assets/${name}:ro`;
  });

  // The container runs as another user, and mkdtemp makes a private folder.
  chmodSync(temp, 0o755);

  container = docker(
    'run',
    '--detach',
    '--read-only',
    '--cap-drop=ALL',
    '--security-opt=no-new-privileges',
    '--publish=127.0.0.1::8081',
    `--volume=${packs}:/srv/packs:ro`,
    ...mounts,
    image,
  );
  const port = docker('port', container, '8081/tcp').split('\n')[0].split(':').pop();
  const url = `http://127.0.0.1:${port}`;
  for (let attempt = 1; ; attempt++) {
    try {
      if ((await fetch(url)).ok) break;
    } catch {
      // Not listening yet.
    }
    if (attempt === 30) throw new Error(`Caddy does not answer:\n${docker('logs', container)}`);
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }

  const playwright = fileURLToPath(import.meta.resolve('@playwright/test/cli'));
  const result = spawnSync(
    process.execPath,
    [playwright, 'test', '-c', 'playwright.stack.config.ts', ...process.argv.slice(2)],
    {
      cwd: web,
      stdio: 'inherit',
      env: {
        ...process.env,
        OT_STACK_URL: url,
        OT_STACK_PUBLIC_KEY: runKey,
      },
    },
  );
  process.exitCode = result.status ?? 1;
} finally {
  try {
    if (container) docker('rm', '--force', container);
  } catch (error) {
    console.error(`Could not remove the container: ${error.message}`);
  }
  rmSync(temp, { recursive: true, force: true });
}
