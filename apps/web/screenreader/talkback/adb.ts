// Thin wrapper of `adb`. `ADB` names the program if it is not on the PATH. `ANDROID_SERIAL`, which
// adb reads itself, selects the phone. No function prints the serial.
import { execFileSync } from 'node:child_process';

export function adb(...args: string[]): string {
  return execFileSync(process.env.ADB ?? 'adb', args, {
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
    timeout: 60_000,
    // Git Bash must not rewrite a device path such as /dev/tty.
    env: { ...process.env, MSYS_NO_PATHCONV: '1' },
  }).replaceAll('\r', '');
}

export const shell = (...args: string[]): string => adb('shell', ...args).trim();

export const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** The package and activity in front, for example `com.android.chrome/…Main`. */
export const topActivity = (): string =>
  /topResumedActivity=\S+ \S+ (\S+)/.exec(shell('dumpsys', 'activity', 'activities'))?.[1] ?? '';
