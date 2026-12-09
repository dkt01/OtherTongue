import { resolve } from 'node:path';
import { checkBase } from './check-base.ts';

const base = process.argv[2];
if (!base || base.startsWith('-') || process.argv.length !== 3) {
  console.error('Usage: node packages/content-tools/src/pack/check-base-cli.ts <base commit>');
  process.exitCode = 2;
} else {
  try {
    const errors = checkBase(base, resolve('content'));
    for (const error of errors) console.error(error);
    if (errors.length) process.exitCode = 1;
  } catch (e) {
    console.error(`Cannot compare pack versions: ${(e as Error).message}`);
    process.exitCode = 2;
  }
}
