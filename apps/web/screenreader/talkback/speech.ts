// The text that TalkBack asks the speech engine to say, read from a running `adb logcat`.
//
// A dump of the log buffer is not enough: at "VERBOSE", TalkBack fills the small buffer of a phone
// in a few seconds. The stream keeps the speech in memory only, and no other line of the log.
import { spawn } from 'node:child_process';

// The log tag is `talkback: <class>`, so a tag filter of logcat does not find these lines.
const SPEECH =
  /V\/talkback: SpeechControllerImpl: Speaking fragment text="([\s\S]*?)", utteranceId=([^\n]*)\n/g;
const START = 'V/talkback: SpeechControllerImpl: Speaking fragment text=';

export function listen() {
  const child = spawn(process.env.ADB ?? 'adb', ['logcat', '-v', 'tag', '-T', '1'], {
    stdio: ['ignore', 'pipe', 'ignore'],
  });
  let pending = '';
  const said: string[] = [];
  child.stdout.setEncoding('utf8');
  child.stdout.on('data', (chunk: string) => {
    pending += chunk.replaceAll('\r', '');
    let end = 0;
    for (const match of pending.matchAll(SPEECH)) {
      end = match.index + match[0].length;
      // A notification of another app is left out.
      if (!match[2]!.includes('TYPE_NOTIFICATION_STATE_CHANGED'))
        said.push(match[1]!.replaceAll('\nV/talkback: SpeechControllerImpl: ', '\n').trim());
    }
    pending = pending.slice(end);
    // Keep only a speech line that is not complete yet.
    const open = pending.indexOf(START);
    pending = open >= 0 ? pending.slice(open) : pending.slice(pending.lastIndexOf('\n') + 1);
  });
  return {
    /** What TalkBack said since the last `forget`, in order. */
    said: () => [...said],
    forget: () => void said.splice(0),
    stop: () => void child.kill(),
  };
}
