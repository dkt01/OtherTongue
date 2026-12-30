// The window that Windows has in front. On the Windows 11 runner, the Search window can hold the
// front. NVDA then reads the title "Search", and Guidepup cannot leave it: the Escape and the ten
// Alt+Escape that it sends change nothing (CI runs 51114198706 and 51119610765). Windows starts a
// new SearchHost each time the workflow stops it, so the workflow cannot remove the window.
import { execFileSync } from 'node:child_process';

const NATIVE = `
Add-Type -Namespace OtherTongue -Name Win -UsingNamespace System.Text -MemberDefinition @'
public struct Rect { public int Left, Top, Right, Bottom; }
[DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
[DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr window, out uint id);
[DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetWindowText(IntPtr window, StringBuilder text, int size);
[DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetClassName(IntPtr window, StringBuilder name, int size);
[DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr window, out Rect rect);
[DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
[DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y);
[DllImport("user32.dll")] public static extern void mouse_event(uint flags, int x, int y, uint data, UIntPtr extra);
'@
# Node reads UTF-8.
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
`;

/** Prints the process, the class and the title of the window in front. It changes nothing. */
export const REPORT = `${NATIVE}
$window = [OtherTongue.Win]::GetForegroundWindow()
$id = [uint32]0
[void][OtherTongue.Win]::GetWindowThreadProcessId($window, [ref]$id)
$title = [System.Text.StringBuilder]::new(256)
$class = [System.Text.StringBuilder]::new(256)
[void][OtherTongue.Win]::GetWindowText($window, $title, 256)
[void][OtherTongue.Win]::GetClassName($window, $class, 256)
"process=$((Get-Process -Id $id -ErrorAction SilentlyContinue).Name) class=$class title=$title"
`;

/**
 * Clicks the empty part of the tab bar of the browser window. A click outside the Search window
 * closes it, as for a person. The click does not reach the page.
 *
 * It finds the window by the name of the browser of Playwright, not by the title of the page. The
 * app can show a heading before it sets the title: the list of culture notes still had the title
 * "Other Tongue" then, so no window matched (CI run 52782971038).
 */
export const CLICK_BROWSER = `${NATIVE}
[void][OtherTongue.Win]::SetProcessDPIAware()
$browser = Get-Process chrome -ErrorAction SilentlyContinue |
  Where-Object MainWindowTitle -Like '*Google Chrome for Testing' | Select-Object -First 1
if (-not $browser) { 'no browser window'; return }
$rect = [OtherTongue.Win+Rect]::new()
[void][OtherTongue.Win]::GetWindowRect($browser.MainWindowHandle, [ref]$rect)
$x = [int](($rect.Left + $rect.Right) / 2)
$y = $rect.Top + 15
[void][OtherTongue.Win]::SetCursorPos($x, $y)
[OtherTongue.Win]::mouse_event(2, 0, 0, 0, [UIntPtr]::Zero) # left button down
[OtherTongue.Win]::mouse_event(4, 0, 0, 0, [UIntPtr]::Zero) # left button up
Start-Sleep -Milliseconds 500
"clicked the browser window at $x,$y"
`;

/** A failure here must not hide the result of the test, so it returns the error as text. */
function powershell(script: string): string {
  const env: NodeJS.ProcessEnv = { ...process.env };
  // The module path of PowerShell 7 breaks Windows PowerShell.
  delete env.PSModulePath;
  try {
    return execFileSync('powershell', ['-NoProfile', '-NonInteractive', '-Command', '-'], {
      input: asOneBlock(script),
      encoding: 'utf8',
      env,
      timeout: 60_000,
      windowsHide: true,
    }).trim();
  } catch (error) {
    return `PowerShell failed: ${String(error)}`;
  }
}

/**
 * PowerShell reads a script from its input line by line. In one block it reads all of it first.
 * A here-string must end at the start of a line, so this adds no indent.
 */
const asOneBlock = (script: string) => `& {\n${script}\n}\n\n`;

export const frontWindow = (): string => powershell(REPORT);

/** Closes the Search window if it is in front. It logs the window that is in front. */
export function leaveWindowsSearch(): void {
  const front = frontWindow();
  console.log(`Window in front: ${front}`);
  if (!front.startsWith('process=SearchHost ')) return;
  console.log(powershell(CLICK_BROWSER));
  console.log(`Window in front after the click: ${frontWindow()}`);
}
