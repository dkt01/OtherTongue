// `npm run test:e2e:stack`: runs apps/web/e2e/stack/ against the Caddy image, with a signed pack
// (docs/building.md). Needs Docker, the web build in apps/web/dist and the image of that build.
// OT_STACK_IMAGE names the image (default: othertongue-caddy).
//
// The signature key is new on each run and stays in memory. The signed packs are a copy that the
// container mounts over /srv/packs, so the build and the image keep their own files. The key list of
// the app (signing-keys.json) is not read or changed.
import { execFileSync, spawnSync } from 'node:child_process';
import { generateKeyPairSync } from 'node:crypto';
import { chmodSync, cpSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { attachSignatures, signPacks } from './pack-signature.mjs';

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
  // The container runs as another user, and mkdtemp makes a private folder.
  chmodSync(temp, 0o755);

  container = docker(
    'run',
    '--rm',
    '--detach',
    '--read-only',
    '--cap-drop=ALL',
    '--security-opt=no-new-privileges',
    '--publish=127.0.0.1::8081',
    `--volume=${packs}:/srv/packs:ro`,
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
        OT_STACK_PUBLIC_KEY: Buffer.from(
          publicKey.export({ format: 'jwk' }).x,
          'base64url',
        ).toString('base64'),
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
