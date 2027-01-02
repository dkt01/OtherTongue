// Which audio control shows, and its name and labels: a pack clip, or a text made at runtime.
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  DRAFT_AUDIO,
  DRAFT_AUDIO_ID,
  RECORDED_VOICE,
  RECORDED_VOICE_ID,
  SYNTHETIC_VOICE,
  SYNTHETIC_VOICE_ID,
} from './messages';
import PlayControl from './PlayControl.svelte';
import VoiceNote from './VoiceNote.svelte';

const device = vi.hoisted(() => ({ hasVoice: true, sound: true, ask: vi.fn(() => false) }));
vi.mock('./device-voice.svelte', () => ({
  getDeviceVoice: () => ({
    slow: false,
    toggleSlow: () => {},
    ask: device.ask,
    canPlay: (item: { clip?: unknown }) => device.sound && (!!item.clip || device.hasVoice),
  }),
}));

const cleanups: Array<() => void> = [];
afterEach(() => {
  while (cleanups.length) cleanups.pop()!();
  Object.assign(device, { hasVoice: true, sound: true });
  device.ask.mockClear();
  vi.unstubAllGlobals();
});

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- a test helper for any component
function render(component: any, props: Record<string, unknown>) {
  const target = document.body.appendChild(document.createElement('div'));
  const app = mount(component, { target, props });
  flushSync();
  cleanups.push(() => {
    void unmount(app);
    target.remove();
  });
  return target;
}

const item = (clip?: { url: string; synthetic: boolean }) => ({
  ref: 'x',
  kind: 'word',
  script: 'నీరు',
  romanization: 'neeru',
  otherRomanizations: [],
  iso: 'x',
  meaning: 'water',
  akshara: false,
  about: '',
  clip,
});
const clip = { url: '/packs/te-core/1/audio/a.webm', synthetic: true };
const onfail = () => {};
const button = (target: HTMLElement) => target.querySelector('button.play');

describe('an item with a clip', () => {
  it('shows with no Telugu voice, described as a synthetic voice', () => {
    device.hasVoice = false;
    const found = button(render(PlayControl, { item: item(clip), hint: 'neeru', onfail }))!;
    expect(found.textContent!.replace(/\s+/g, ' ').trim()).toBe('Play నీరు (neeru)');
    expect(found.querySelector('[lang="te"]')!.textContent).toBe('నీరు');
    expect(found.getAttribute('aria-describedby')).toBe(SYNTHETIC_VOICE_ID);
  });

  it('is described as a recording if it is not synthetic', () => {
    const recorded = item({ ...clip, synthetic: false });
    const found = button(render(PlayControl, { item: recorded, hint: 'neeru', onfail }))!;
    expect(found.getAttribute('aria-describedby')).toBe(RECORDED_VOICE_ID);
  });

  it('plays with no voice check', () => {
    const play = vi.fn(async () => {});
    vi.stubGlobal(
      'Audio',
      class {
        play = play;
        pause = () => {};
      },
    );
    (button(render(PlayControl, { item: item(clip), onfail })) as HTMLElement).click();
    expect(play).toHaveBeenCalledOnce();
    expect(device.ask).not.toHaveBeenCalled();
  });

  it('shows nothing with "Sound steps" off', () => {
    device.sound = false;
    expect(button(render(PlayControl, { item: item(clip), onfail }))).toBeNull();
  });
});

describe('a text made at runtime', () => {
  it('is named "Speak" and the text', () => {
    const found = button(render(PlayControl, { text: 'నీళ్ళు', onfail }))!;
    expect(found.textContent!.replace(/\s+/g, ' ').trim()).toBe('Speak నీళ్ళు');
    expect(found.querySelector('[lang="te"]')!.textContent).toBe('నీళ్ళు');
    expect(found.hasAttribute('aria-describedby')).toBe(false);
  });

  it.each([
    ['there is no Telugu voice', { text: 'నీళ్ళు' }, false],
    ['the text is blank', { text: '  ' }, true],
  ])('shows no control when %s', (_name, props, hasVoice) => {
    device.hasVoice = hasVoice;
    expect(render(PlayControl, { ...props, onfail }).querySelector('button')).toBeNull();
  });
});

describe('the labels of a step', () => {
  const labels = (items: unknown[]) => {
    const target = render(VoiceNote, { items });
    return [...target.querySelectorAll('p')].map((p) => [
      p.id,
      // Only "Draft audio" has the warning tag. A clip label is neutral text.
      p.querySelector('.tag')?.textContent ?? p.textContent,
    ]);
  };

  it('says "Synthetic voice" for clips, and not "Draft audio"', () => {
    expect(labels([item(clip), item(clip)])).toEqual([[SYNTHETIC_VOICE_ID, SYNTHETIC_VOICE]]);
  });

  it('says who speaks for a recording, with no warning tag', () => {
    const target = render(VoiceNote, { items: [item({ ...clip, synthetic: false })] });
    const label = target.querySelector(`#${RECORDED_VOICE_ID}`)!;
    expect(label.textContent).toBe(RECORDED_VOICE);
    expect(target.querySelector('.tag')).toBeNull();
    expect(target.querySelector(`#${SYNTHETIC_VOICE_ID}`)).toBeNull();
  });

  it('has both labels on a step with a clip and a device voice item', () => {
    expect(labels([item(clip), item()])).toEqual([
      [SYNTHETIC_VOICE_ID, SYNTHETIC_VOICE],
      [DRAFT_AUDIO_ID, DRAFT_AUDIO],
    ]);
  });

  it('has no "Draft audio" for an item that cannot play', () => {
    device.hasVoice = false;
    expect(labels([item(clip), item()])).toEqual([[SYNTHETIC_VOICE_ID, SYNTHETIC_VOICE]]);
  });
});
