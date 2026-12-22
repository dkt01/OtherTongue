// Thin wrapper of `adb`. `ADB` names the program if it is not on the PATH. `ANDROID_SERIAL`, which
// adb reads itself, selects the phone. No function prints the serial.
import { execFileSync } from 'node:child_process';

/** Removes the serial of a phone from a message of adb. */
export function redact(message: string): string {
  const serial = process.env.ANDROID_SERIAL;
  const text = serial ? message.replaceAll(serial, '<serial>') : message;
  return text.replace(/(device(?: with serial)?) '[^']*'/g, "$1 '<serial>'");
}

export function adb(...args: string[]): string {
  try {
    return execFileSync(process.env.ADB ?? 'adb', args, {
      encoding: 'utf8',
      // Without 'pipe', Node copies the messages of adb to the output of the test.
      stdio: ['ignore', 'pipe', 'pipe'],
      maxBuffer: 64 * 1024 * 1024,
      timeout: 60_000,
      // Git Bash must not rewrite a device path such as /dev/tty.
      env: { ...process.env, MSYS_NO_PATHCONV: '1' },
    }).replaceAll('\r', '');
  } catch (error) {
    // A new error: the message of the old one holds what adb said, which can name the serial.
    const { status, code, stderr } = error as { status?: number; code?: string; stderr?: string };
    // eslint-disable-next-line preserve-caught-error -- the cause holds the serial.
    throw new Error(
      `adb ${args.slice(0, 2).join(' ')} failed (${status ?? code}): ${redact(stderr ?? '').trim()}`,
    );
  }
}

/** One word for the shell of the phone, which would else read `$`, `&` or a space. */
export const quote = (word: string) => `'${word.replaceAll("'", `'\\''`)}'`;

export const shell = (...args: string[]): string => adb('shell', ...args.map(quote)).trim();

export const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** The package and activity in front, for example `com.android.chrome/…Main`. */
export const topActivity = (): string =>
  /topResumedActivity=\S+ \S+ (\S+)/.exec(shell('dumpsys', 'activity', 'activities'))?.[1] ?? '';
