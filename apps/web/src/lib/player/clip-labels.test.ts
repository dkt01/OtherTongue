// The labels and messages of pack clips outside `VoiceNote`: the letter names list, and the step
// screen after the voice check answer "No" or after a clip that did not play.
import { flushSync, mount, tick, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createLessonEngine } from '../lesson/engine';
import { fixtureInput, records, stubCompare } from '../../test/lesson-fixtures';
import { createItems, type ItemView } from './items';
import LateNames from './LateNames.svelte';
import { CLIP_RETRY, SYNTHETIC_VOICE, VOICE_REJECTED } from './messages';
import { startSession, type Sound } from './session';
import StepScreen from './StepScreen.svelte';

const device = vi.hoisted(() => ({ rejected: false }));
vi.mock('./device-voice.svelte', () => ({
  getDeviceVoice: () => ({
    ...device,
    hasVoice: true,
    slow: false,
    recheck: false,
    toggleSlow: () => {},
    ask: () => false,
    canPlay: () => true,
  }),
}));

let cleanup = () => {};
beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  cleanup();
  device.rejected = false;
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- a test helper for any component
function render(component: any, props: Record<string, unknown>) {
  const target = document.body.appendChild(document.createElement('main'));
  const app = mount(component, { target, props });
  flushSync();
  cleanup = () => {
    void unmount(app);
    target.remove();
  };
  return target;
}

const clip = { url: '/packs/te-core/1/audio/a.webm', synthetic: true };
const plain = createItems(records);

describe('the letter names list', () => {
  it('describes each play button with a rendered label of its kind', async () => {
    const items: ItemView[] = [{ ...plain.item('te-amma'), clip }, plain.item('te-akka')];
    const target = render(LateNames, { items });
    target.querySelector('button')!.click();
    await tick();

    const [withClip, noClip] = [...target.querySelectorAll('button.play')].map((play) =>
      play
        .getAttribute('aria-describedby')!
        .split(' ')
        .map((id) => target.querySelector(`[id="${id}"]`)?.textContent),
    );
    expect(withClip).toEqual([SYNTHETIC_VOICE]);
    expect(noClip![0]).toContain('Draft audio');
    expect(noClip!.every(Boolean)).toBe(true);
  });
});

function step(sound: Sound, items = plain) {
  return render(StepScreen, {
    draft: false,
    session: startSession(createLessonEngine(stubCompare), fixtureInput(), sound).session,
    items,
    sound,
    helpers: { romanization: true, english: true, sound: true },
    message: '',
    feedbackKey: 0,
    announcement: '',
    ontoggle: () => {},
    onclose: () => {},
    onmain: () => {},
    onback: () => {},
    onnext: () => {},
    onreveal: () => {},
    onskip: () => {},
    onsoundoff: () => {},
    onreading: () => {},
    onfail: () => {},
    onworked: () => {},
    onplayed: () => {},
    ondraft: () => {},
    letterNames: false,
    offered: [],
    namesNote: null,
    onletternames: () => {},
  });
}

describe('the step screen', () => {
  it.each([
    ['says nothing about a rejected voice if every item has a clip', () => true, false],
    ['says why the device voice buttons are hidden', () => false, true],
  ])('%s', (_name, hasClip, shown) => {
    device.rejected = true;
    const target = step({ on: true, voice: false, clip: hasClip });
    vi.advanceTimersByTime(200);
    flushSync();
    expect(target.textContent!.includes(VOICE_REJECTED)).toBe(shown);
  });

  it('asks for another press after a clip of a "New words" step did not play', async () => {
    vi.stubGlobal(
      'Audio',
      class {
        play = () => Promise.reject(new Error('no file'));
        pause = () => {};
      },
    );
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const items = {
      ...plain,
      item: (ref: string) => ({ ...plain.item(ref), clip }),
    };
    const target = step({ on: true, voice: false, clip: () => true }, items);
    (target.querySelector('button.play') as HTMLElement).click();
    await vi.advanceTimersByTimeAsync(0);
    flushSync();
    expect(target.textContent).toContain(CLIP_RETRY);
  });
});
