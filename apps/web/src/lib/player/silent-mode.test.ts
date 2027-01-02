// The Silent Mode advice next to the play buttons (OtherTongue-m29i).
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { SILENT_MODE_ADVICE, SILENT_MODE_DIALOG_ID, SILENT_MODE_ID } from './messages';
import PlayControl from './PlayControl.svelte';
import VoiceCheckDialog from './VoiceCheckDialog.svelte';
import { isIosDevice } from './voice';
import VoiceNote from './VoiceNote.svelte';

vi.mock('./device-voice.svelte', () => ({
  getDeviceVoice: () => ({ canPlay: () => true, slow: false, toggleSlow: () => {} }),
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

const cleanups: Array<() => void> = [];
afterEach(() => {
  while (cleanups.length) cleanups.pop()!();
  vi.unstubAllGlobals();
});

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- a test helper for any component
function render(component: any, userAgent: string, props: Record<string, unknown> = {}) {
  vi.stubGlobal('navigator', { userAgent, maxTouchPoints: 0 });
  const target = document.body.appendChild(document.createElement('div'));
  const app = mount(component, { target, props });
  flushSync();
  cleanups.push(() => {
    void unmount(app);
    target.remove();
  });
  return target;
}

describe('the voice note', () => {
  const items = [{ script: 'నీరు' }];
  it('shows the Silent Mode advice on an iPhone, as plain text a screen reader reaches', () => {
    const advice = render(VoiceNote, IPHONE, { items }).querySelector(`#${SILENT_MODE_ID}`)!;
    expect(advice.textContent).toBe(SILENT_MODE_ADVICE);
    expect(advice.closest('[hidden], [aria-hidden="true"]')).toBeNull();
  });

  it('shows no advice on another device', () => {
    expect(render(VoiceNote, ANDROID, { items }).querySelector(`#${SILENT_MODE_ID}`)).toBeNull();
  });
});

const ITEM = {
  ref: 'x',
  kind: 'word',
  script: 'నీరు',
  romanization: 'neeru',
  otherRomanizations: [],
  iso: 'x',
  meaning: '',
  akshara: false,
  about: '',
};

describe('the play control', () => {
  const props = { quiz: { number: 1, item: ITEM }, onfail: () => {} };
  it('points to the advice on an iPhone', () => {
    const button = render(PlayControl, IPHONE, props).querySelector('button')!;
    expect(button.getAttribute('aria-describedby')).toContain(SILENT_MODE_ID);
  });

  it('does not point to it on Android', () => {
    const button = render(PlayControl, ANDROID, props).querySelector('button')!;
    expect(button.getAttribute('aria-describedby')).not.toContain(SILENT_MODE_ID);
  });
});

describe('the voice check dialog', () => {
  const props = {
    open: false,
    failed: false,
    onplay: () => {},
    onanswer: () => {},
    onclose: () => {},
  };
  it('shows the advice by the test button on an iPhone', () => {
    const target = render(VoiceCheckDialog, IPHONE, props);
    expect(target.querySelector(`#${SILENT_MODE_DIALOG_ID}`)!.textContent).toBe(SILENT_MODE_ADVICE);
    expect(target.querySelector('button.play')!.getAttribute('aria-describedby')).toContain(
      SILENT_MODE_DIALOG_ID,
    );
  });

  it('shows no advice on Android', () => {
    const target = render(VoiceCheckDialog, ANDROID, props);
    expect(target.querySelector(`#${SILENT_MODE_DIALOG_ID}`)).toBeNull();
    expect(target.querySelector('button.play')!.getAttribute('aria-describedby')).not.toContain(
      SILENT_MODE_DIALOG_ID,
    );
  });
});
