// Where Cargo puts the two programs of the tests against the real API.
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const repository = fileURLToPath(new URL('../../../../', import.meta.url));

export function binaries() {
  // `cargo metadata` also follows CARGO_TARGET_DIR and the Cargo config files.
  const metadata = execFileSync('cargo', ['metadata', '--no-deps', '--format-version', '1'], {
    cwd: repository,
    encoding: 'utf8',
  });
  const debug = join(
    (JSON.parse(metadata) as { target_directory: string }).target_directory,
    'debug',
  );
  const suffix = process.platform === 'win32' ? '.exe' : '';
  return {
    api: join(debug, `othertongue-api${suffix}`),
    fixture: join(debug, 'examples', `e2e_fixture${suffix}`),
  };
}
