// Where the portable NVDA is, and the firewall rule that it needs (firewall.ts).
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

// The same folder rules as the library that starts NVDA.
const require = createRequire(import.meta.url);
const library = dirname(require.resolve('@guidepup/guidepup'));
const { resolveCachePath } = require(join(library, 'resolveCachePath.js'));
const { assets } = require(join(library, '..', 'manifest.json')).screenReaders.find(
  (reader: { id: string }) => reader.id === 'nvda',
);
export const asset = assets[0];

export const folder = join(resolveCachePath(), 'nvda', 'all', asset.version);
export const extracted = join(folder, 'extracted');
export const nvdaPath = () => join(extracted, 'nvda.exe');

export const RULE = 'OtherTongue NVDA tests';
export const ruleCommand = () =>
  `New-NetFirewallRule -DisplayName '${RULE}' -Direction Inbound -Action Block ` +
  `-Program '${nvdaPath().replaceAll("'", "''")}'`;
