// The text that TalkBack asks the speech engine to say, read from a running `adb logcat`.
//
// A dump of the log buffer is not enough: at "VERBOSE", TalkBack fills the small buffer of a phone
// in a few seconds. The stream keeps the speech in memory only, and no other line of the log.
import { spawn } from 'node:child_process';

// The log tag is `talkback: <class>`, so a tag filter of logcat does not find these lines.
const SPEECH =
  /V\/talkback: SpeechControllerImpl: Speaking fragment text="([\s\S]*?)", utteranceId=([^\n]*)\n/g;
const START = 'V/talkback: SpeechControllerImpl: Speaking fragment text=';

/**
 * A line of TalkBack's speech cache. After a text with its own language, for example the
 * announcement of the on-screen keyboard, TalkBack makes audio of common phrases in that language,
 * one line about each half second. New speech waits behind this work, and the next announcement of
 * a window drops it. So TalkBack is not ready for input while these lines come (spike 0007).
 */
export const fillsCache = (log: string) => /SpeechControllerImpl: .*\bcache_\d+/.test(log);

/**
 * Takes the speech from a part of the log. `rest` is the start of a line that is not complete yet:
 * put it in front of the next part.
 */
export function parseSpeech(log: string): { said: string[]; rest: string } {
  const said: string[] = [];
  let end = 0;
  for (const match of log.matchAll(SPEECH)) {
    end = match.index + match[0].length;
    // A notification of another app is left out.
    if (!match[2]!.includes('TYPE_NOTIFICATION_STATE_CHANGED'))
      said.push(match[1]!.replaceAll('\nV/talkback: SpeechControllerImpl: ', '\n').trim());
  }
  const tail = log.slice(end);
  // Keep only a speech line that is not complete yet.
  const open = tail.indexOf(START);
  return { said, rest: tail.slice(open >= 0 ? open : tail.lastIndexOf('\n') + 1) };
}

export function listen() {
  const child = spawn(process.env.ADB ?? 'adb', ['logcat', '-v', 'tag', '-T', '1'], {
    stdio: ['ignore', 'pipe', 'ignore'],
  });
  let pending = '';
  const said: string[] = [];
  let lastActivity = 0;
  child.stdout.setEncoding('utf8');
  child.stdout.on('data', (chunk: string) => {
    const parsed = parseSpeech(pending + chunk.replaceAll('\r', ''));
    pending = parsed.rest;
    said.push(...parsed.said);
    if (parsed.said.length || fillsCache(chunk)) lastActivity = Date.now();
  });
  return {
    /** What TalkBack said since the last `forget`, in order. */
    said: () => [...said],
    /** The time of the last speech or speech cache line, in milliseconds. 0 if none came yet. */
    lastActivity: () => lastActivity,
    forget: () => void said.splice(0),
    stop: () => void child.kill(),
  };
}
