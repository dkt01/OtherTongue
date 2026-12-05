// PreToolUse hook for Write and Edit.
// Blocks writing likely secrets and writing real .env files.
// This is a fast first line. gitleaks in pre-commit and CI is the second line.
import { readEvent, block } from './lib.mjs';

const event = await readEvent();
const input = event?.tool_input ?? {};
const filePath = String(input.file_path ?? '').replace(/\\/g, '/');
const text = [input.content, input.new_string].filter(Boolean).join('\n');

const base = filePath.split('/').pop() ?? '';
if (/^\.env(\..+)?$/.test(base) && !/\.(example|sample|template)$/.test(base)) {
  block(`do not write "${base}". Put example values in .env.example; real values stay outside git.`);
}

const PATTERNS = [
  ['private key', /-----BEGIN (RSA |EC |OPENSSH |DSA |PGP )?PRIVATE KEY( BLOCK)?-----/],
  ['GitHub token', /\b(ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{36,}\b|\bgithub_pat_[A-Za-z0-9_]{60,}\b/],
  ['Anthropic API key', /\bsk-ant-[A-Za-z0-9_-]{20,}/],
  ['OpenAI-style API key', /\bsk-(proj-)?[A-Za-z0-9]{32,}\b/],
  ['AWS access key', /\b(AKIA|ASIA)[0-9A-Z]{16}\b/],
  ['Slack token', /\bxox[abprs]-[A-Za-z0-9-]{10,}/],
  ['Google API key', /\bAIza[0-9A-Za-z_-]{35}\b/],
  ['connection string with password', /\b(postgres(ql)?|mysql|mongodb(\+srv)?|redis):\/\/[^:\s/]+:(?!\$\{|\$|<|password@|changeme@)[^@\s]{6,}@/i],
];

for (const [name, re] of PATTERNS) {
  if (re.test(text)) {
    block(`the text looks like it contains a ${name} (file: ${filePath || 'unknown'}). Use an environment variable or a placeholder.`);
  }
}

process.exit(0);
