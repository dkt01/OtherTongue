// Shared helpers for Claude Code hooks. Node 20+, no dependencies.
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';

/** Read the hook event JSON from stdin. */
export async function readEvent() {
  let raw = '';
  for await (const chunk of process.stdin) raw += chunk;
  try {
    return JSON.parse(raw || '{}');
  } catch {
    return {};
  }
}

/** Block the tool call: Claude Code and Codex show stderr to the agent when exit code is 2. */
export function block(reason) {
  process.stderr.write(`BLOCKED by project hook: ${reason}\nSee docs/factory.md section 3.\n`);
  process.exit(2);
}

/**
 * The command text of a tool call. A string is returned as it is. For an argument
 * list that starts a shell, such as ["bash", "-lc", "<script>"], the script is
 * everything after the command flag. Any other argument list is the program and
 * its arguments.
 */
export function commandText(raw) {
  if (!Array.isArray(raw)) return String(raw ?? '');
  const shell = /(^|[\\/])(bash|sh|zsh|pwsh|powershell|cmd)(\.exe)?$/i.test(String(raw[0]));
  if (!shell) return raw.join(' ');
  const flag = raw.findIndex((a) => /^(-[a-z]*c|\/c|-Command)$/i.test(String(a)));
  return flag === -1 ? String(raw.at(-1) ?? '') : raw.slice(flag + 1).join(' ');
}

export const PROTECTED_BRANCHES = new Set(['main', 'master']);

/**
 * Current git branch in `cwd`. Empty if `cwd` is not a repository.
 * A new repository with no commit has an unborn branch: `symbolic-ref` reads
 * its name, where `rev-parse --abbrev-ref HEAD` fails. A detached HEAD gives "HEAD".
 * Test-only override: OT_HOOK_BRANCH is used only when NODE_ENV=test.
 */
export function currentBranch(cwd) {
  if (process.env.NODE_ENV === 'test' && process.env.OT_HOOK_BRANCH)
    return process.env.OT_HOOK_BRANCH;
  const read = (args) =>
    execFileSync('git', args, {
      cwd,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
      timeout: 5000,
    }).trim();
  try {
    return read(['symbolic-ref', '--short', '-q', 'HEAD']);
  } catch {
    // Detached HEAD, or not a repository.
  }
  try {
    return read(['rev-parse', '--abbrev-ref', 'HEAD']);
  } catch {
    return '';
  }
}

/** Resolve a path from a command against a base directory. Handles Git Bash /c/... paths. */
export function resolveDir(base, p) {
  const fixed = process.platform === 'win32' ? p.replace(/^\/([a-zA-Z])(\/|$)/, '$1:/') : p;
  return resolve(base || process.cwd(), fixed);
}

/**
 * Split a shell command into segments (on unquoted && || ; | and newlines),
 * and each segment into tokens with quotes removed.
 * Quoted text and heredoc bodies become single tokens or are dropped, so
 * words inside commit messages never count as commands.
 * `dialect` is 'bash' (backslash escapes) or 'powershell' (backtick escapes).
 */
export function lex(command, dialect = 'bash') {
  const esc = dialect === 'powershell' ? '`' : '\\';
  const segments = [];
  let tokens = [];
  let cur = '';
  let has = false; // current token has content (also true for "")
  const pendingHeredocs = [];
  const pushTok = () => {
    if (has) tokens.push(cur);
    cur = '';
    has = false;
  };
  const endSeg = () => {
    pushTok();
    if (tokens.length) segments.push(tokens);
    tokens = [];
  };

  let i = 0;
  const s = command;
  while (i < s.length) {
    const c = s[i];

    // PowerShell here-strings: @' ... '@ and @" ... "@
    if (
      dialect === 'powershell' &&
      c === '@' &&
      (s[i + 1] === "'" || s[i + 1] === '"') &&
      s[i + 2] === '\n'
    ) {
      const q = s[i + 1];
      const end = s.indexOf(`\n${q}@`, i + 3);
      const stop = end === -1 ? s.length : end;
      cur += s.slice(i + 3, stop);
      has = true;
      i = end === -1 ? s.length : end + 3;
      continue;
    }
    if (c === esc && i + 1 < s.length) {
      cur += s[i + 1];
      has = true;
      i += 2;
      continue;
    }
    if (c === "'") {
      const end = s.indexOf("'", i + 1);
      const stop = end === -1 ? s.length : end;
      cur += s.slice(i + 1, stop);
      has = true;
      i = stop + 1;
      continue;
    }
    if (c === '"') {
      i++;
      while (i < s.length && s[i] !== '"') {
        // Bash: inside double quotes, backslash escapes only $ ` " \ and newline.
        // So "C:\Users\x" keeps its backslashes. PowerShell: backtick escapes anything.
        const escapes = dialect === 'powershell' ? true : '$`"\\\n'.includes(s[i + 1]);
        if (s[i] === esc && i + 1 < s.length && escapes) {
          cur += s[i + 1];
          i += 2;
        } else {
          cur += s[i++];
        }
      }
      has = true;
      i++;
      continue;
    }
    // Heredoc start: <<EOF, <<-EOF, <<'EOF', <<"EOF"
    if (dialect === 'bash' && c === '<' && s[i + 1] === '<' && s[i + 2] !== '<') {
      const m = s.slice(i).match(/^<<-?\s*(['"]?)([A-Za-z_][A-Za-z0-9_]*)\1/);
      if (m) {
        pendingHeredocs.push(m[2]);
        pushTok();
        i += m[0].length;
        continue;
      }
    }
    if (c === '\n') {
      // Skip heredoc bodies that start after this line.
      i++;
      while (pendingHeredocs.length) {
        const tag = pendingHeredocs.shift();
        const re = new RegExp(`(^|\\n)[\\t ]*${tag}[\\t ]*(\\n|$)`, 'g');
        // Start at the newline just read, so a terminator on the next line matches.
        re.lastIndex = i - 1;
        const m = re.exec(s);
        if (!m) {
          i = s.length;
          break;
        }
        // Position after the terminator line; keep a newline as a separator.
        i = m.index + m[0].length;
      }
      endSeg();
      continue;
    }
    // Redirects such as 2>&1 and >&2 stay in one token.
    if (c === '&' && cur.endsWith('>')) {
      cur += c;
      i++;
      continue;
    }
    if (c === ';' || c === '|' || c === '&') {
      endSeg();
      i++;
      while (i < s.length && (s[i] === '|' || s[i] === '&')) i++;
      continue;
    }
    if (c === ' ' || c === '\t' || c === '\r') {
      pushTok();
      i++;
      continue;
    }
    if (c === '(' || c === ')' || c === '{' || c === '}' || (dialect === 'bash' && c === '`')) {
      // $( ... ) and subshells: treat as separators so inner commands are checked.
      if (c === '(' && cur === '$') cur = '';
      pushTok();
      // A value may follow the break, as in `core.hooksPath (Get-Location)`. Mark the segment.
      if (tokens.length) tokens.brk = true;
      endSeg();
      i++;
      continue;
    }
    cur += c;
    has = true;
    i++;
  }
  endSeg();
  return segments;
}
