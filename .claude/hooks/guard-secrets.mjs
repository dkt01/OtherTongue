// PreToolUse hook for Write, Edit, MultiEdit and NotebookEdit.
// Blocks writing likely secrets and writing real .env files.
// This is a fast first line. gitleaks in pre-commit and CI is the second line.
import { readEvent, block } from './lib.mjs';

const event = await readEvent();
const input = event?.tool_input ?? {};
const filePath = String(input.file_path ?? input.notebook_path ?? '').replace(/\\/g, '/');
const parts = [input.content, input.new_string, input.new_source];
if (Array.isArray(input.edits)) for (const e of input.edits) parts.push(e?.new_string);
const text = parts.filter((p) => typeof p === 'string').join('\n');

const base = filePath.split('/').pop() ?? '';
if (/^\.env(rc|\..+)?$/i.test(base) && !/\.(example|sample|template)$/i.test(base)) {
  block(
    `do not write "${base}". Put example values in .env.example; real values stay outside git.`,
  );
}

const PATTERNS = [
  ['private key', /-----BEGIN ([A-Z0-9]+ )*PRIVATE KEY( BLOCK)?-----/],
  ['GitHub token', /\b(ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{36,}\b|\bgithub_pat_[A-Za-z0-9_]{60,}\b/],
  ['Anthropic API key', /\bsk-ant-[A-Za-z0-9_-]{20,}/],
  ['OpenAI-style API key', /\bsk-(proj-|svcacct-)?[A-Za-z0-9_-]{32,}/],
  ['Stripe live key', /\b(sk|rk)_live_[A-Za-z0-9]{20,}/],
  ['AWS access key', /\b(AKIA|ASIA)[0-9A-Z]{16}\b/],
  ['Slack token', /\bxox[abprs]-[A-Za-z0-9-]{10,}/],
  ['Google API key', /\bAIza[0-9A-Za-z_-]{35}\b/],
  ['JSON Web Token', /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/],
];

for (const [name, re] of PATTERNS) {
  if (re.test(text)) {
    block(
      `the text looks like it contains a ${name} (file: ${filePath || 'unknown'}). Use an environment variable or a placeholder.`,
    );
  }
}

// URLs with an inline password. Loopback hosts and placeholders are allowed.
// Compose service names (db, postgres) are also used in production, so they
// are allowed only with an obvious development password.
const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]', 'host.docker.internal']);
const SERVICE_HOSTS = new Set(['db', 'postgres', 'database']);
const DEV_PASSWORDS = /^(postgres|password|devpassword|dev|test|ot|app|changeme|secret|example)$/i;
const URL_WITH_PASSWORD = /\b([a-z][a-z0-9+.-]*):\/\/([^:\s/@]+):([^@\s/]+)@([^\s/:?#]+)/gi;
for (const m of text.matchAll(URL_WITH_PASSWORD)) {
  const [, , , password, rawHost] = m;
  const host = rawHost.toLowerCase();
  const placeholder = /^(\$|<|\{|%|\*+$)|^(password|changeme|secret|example|xxx+)$/i.test(password);
  if (placeholder || LOOPBACK_HOSTS.has(host)) continue;
  if (SERVICE_HOSTS.has(host) && DEV_PASSWORDS.test(password)) continue;
  if (password.length < 6) continue;
  block(
    `the text looks like it contains a URL with a password for host "${host}" (file: ${filePath || 'unknown'}). Use an environment variable.`,
  );
}

process.exit(0);
