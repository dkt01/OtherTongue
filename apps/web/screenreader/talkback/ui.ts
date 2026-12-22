// Reads and taps the screens of Android itself (TalkBack settings, the Chrome address bar) with
// `uiautomator`. Call these only while TalkBack is off: `uiautomator dump` stops TalkBack for a
// moment, and a swipe in that moment can act as a tap.
import { adb, shell, sleep } from './adb.ts';

export interface UiNode {
  text: string;
  description: string;
  id: string;
  bottom: number;
  x: number;
  y: number;
}

export function screen(): UiNode[] {
  const xml = adb('exec-out', 'uiautomator', 'dump', '/dev/tty');
  return [...xml.matchAll(/<node [^>]*>/g)].map(([node]) => {
    const attribute = (name: string) => new RegExp(` ${name}="([^"]*)"`).exec(node)?.[1] ?? '';
    const [left = 0, top = 0, right = 0, bottom = 0] = attribute('bounds')
      .match(/\d+/g)!
      .map(Number);
    return {
      text: attribute('text'),
      description: attribute('content-desc'),
      id: attribute('resource-id'),
      bottom,
      x: Math.round((left + right) / 2),
      y: Math.round((top + bottom) / 2),
    };
  });
}

/** True if the text of an address bar shows a page of `origin` (`host:port`). */
export function isAddressOf(origin: string, address: string): boolean {
  const bare = address.replace(/^http:\/\//, '');
  return bare === origin || bare.startsWith(`${origin}/`);
}

export const tap = (node: UiNode) => shell('input', 'tap', String(node.x), String(node.y));

/** Scrolls down until `text` shows, and returns its node. */
export async function scrollTo(text: string): Promise<UiNode> {
  const [width = 0, height = 0] = shell('wm', 'size').match(/\d+/g)!.map(Number);
  const x = String(Math.round(width / 2));
  for (let page = 0; page < 8; page++) {
    const node = screen().find((candidate) => candidate.text === text);
    if (node) return node;
    const from = String(Math.round(height * 0.8));
    shell('input', 'swipe', x, from, x, String(Math.round(height * 0.3)), '300');
    await sleep(800);
  }
  throw new Error(`"${text}" is not on this screen. The phone must use English.`);
}
