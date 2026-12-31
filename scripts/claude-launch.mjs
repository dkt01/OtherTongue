#!/usr/bin/env node
// The one source of the launch flags of a Claude bead session. /dispatch step 7
// reads them with `node scripts/claude-launch.mjs`, and the queue runner imports
// them, so that the two cannot differ. See docs/factory.md section 6.

import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// The human decided the model and effort on 2026-12-13. Do not change them
// without a new decision of the human.
export const DISPATCH_PIN = { model: 'sonnet', effort: 'medium' };

// The human approved `--no-chrome` and `--settings` on 2026-12-13. The settings
// path is relative, so a session starts in the primary checkout.
export const LAUNCH_FLAGS = [
  '--model',
  DISPATCH_PIN.model,
  '--effort',
  DISPATCH_PIN.effort,
  '--permission-mode',
  'auto',
  '--no-chrome',
  '--settings',
  '.claude/bead-session.settings.json',
];

/** The line that each prompt of /dispatch and of the queue repeats. */
export const SAFETY_LINE =
  'Do not merge a PR, approve a gate, remove a human label, run bd dolt push or export beads.';

/** The same line for a prompt that quotes an answer: the session can remove the label of its bead. */
export const ANSWERED_SAFETY_LINE =
  'Do not merge a PR, approve a gate, run bd dolt push or export beads. Do not remove a human label from another bead. Remove it from this bead only if the answer above resolves the question that is open now. If the bead notes hold a newer question or escalation with no answer, keep the label. In that case, also stop and report it.';

/** The arguments of `claude` for one background session. The prompt is one argument. */
export const launchArgs = (name, prompt) => ['--bg', '-n', name, ...LAUNCH_FLAGS, prompt];

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  // No flag holds a space, so a shell can split this line into arguments.
  console.log(LAUNCH_FLAGS.join(' '));
}
