// The Silent Mode advice next to the play buttons (OtherTongue-m29i).
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { SILENT_MODE_ADVICE, SILENT_MODE_ID } from './messages';
import { isIosDevice } from './voice';
import VoiceNote from './VoiceNote.svelte';

vi.mock('./device-voice.svelte', () => ({
  getDeviceVoice: () => ({ available: true, slow: false, toggleSlow: () => {} }),
}));

const IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148';
const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15';
const ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/130 Mobile';

describe('isIosDevice', () => {
  it.each([
    [IPHONE, 5, true],
    [MAC, 5, true], // an iPad that sends a Mac user agent
    [MAC, 0, false],
    [ANDROID, 5, false],
  ])('%s with %i touch points: %s', (userAgent, maxTouchPoints, expected) => {
    expect(isIosDevice({ userAgent, maxTouchPoints })).toBe(expected);
  });
});

let cleanup = () => {};
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function render(userAgent: string) {
  vi.stubGlobal('navigator', { userAgent, maxTouchPoints: 0 });
  const target = document.body.appendChild(document.createElement('div'));
  const app = mount(VoiceNote, { target });
  flushSync();
  cleanup = () => {
    void unmount(app);
    target.remove();
  };
  return target;
}

describe('the voice note', () => {
  it('shows the Silent Mode advice on an iPhone, as plain text a screen reader reaches', () => {
    const advice = render(IPHONE).querySelector(`#${SILENT_MODE_ID}`)!;
    expect(advice.textContent).toBe(SILENT_MODE_ADVICE);
    expect(advice.closest('[hidden], [aria-hidden="true"]')).toBeNull();
  });

  it('shows no advice on another device', () => {
    expect(render(ANDROID).querySelector(`#${SILENT_MODE_ID}`)).toBeNull();
  });
});
