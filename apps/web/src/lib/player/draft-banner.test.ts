// The draft lesson banner (ADR-0012 section 5): which screens show it, and where.
import { flushSync, mount, unmount, type Component } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { createLessonEngine } from '../lesson/engine';
import { fixtureInput, lesson, records, stubCompare } from '../../test/lesson-fixtures';
import EndScreen from './EndScreen.svelte';
import { createItems } from './items';
import LetterNamesNotice from './LetterNamesNotice.svelte';
import { startSession } from './session';
import StartScreen from './StartScreen.svelte';
import StepScreen from './StepScreen.svelte';

// The step screen reads the device voice from the lesson player context.
vi.mock('./device-voice.svelte', () => ({
  getDeviceVoice: () => ({ hasVoice: true, canPlay: () => true, recheck: false }),
}));

const TEXT = 'Draft lesson, not yet checked by a native speaker';

let cleanup = () => {};
afterEach(() => cleanup());

function render<Props extends Record<string, unknown>>(component: Component<Props>, props: Props) {
  const target = document.body.appendChild(document.createElement('main'));
  const app = mount(component, { target, props });
  flushSync();
  cleanup = () => {
    void unmount(app);
    target.remove();
  };
  return target;
}

const nothing = () => {};
const helpers = { romanization: true, english: true, sound: true };
const sound = { on: true, voice: true };

const start = (draft: boolean) =>
  render(StartScreen, {
    draft,
    lesson,
    steps: lesson.steps.length,
    usesSound: true,
    helpers,
    ontoggle: nothing,
    showTip: false,
    ontipseen: nothing,
    onstart: nothing,
    onback: nothing,
  });

const step = (draft: boolean) =>
  render(StepScreen, {
    draft,
    session: startSession(createLessonEngine(stubCompare), fixtureInput(), sound).session,
    items: createItems(records),
    sound,
    helpers,
    message: '',
    feedbackKey: 0,
    announcement: '',
    accept: () => true,
    ontoggle: nothing,
    onclose: nothing,
    onmain: nothing,
    onback: nothing,
    onnext: nothing,
    onreveal: nothing,
    onskip: nothing,
    onsoundoff: nothing,
    onreading: nothing,
    onfail: nothing,
    onplayed: nothing,
    onworked: nothing,
    letterNames: false,
    offered: [],
    namesNote: null,
    onletternames: () => {},
    ondraft: nothing,
    onretype: nothing,
    onwithout: nothing,
  });

const end = (draft: boolean) =>
  render(EndScreen, {
    draft,
    summary: '',
    words: [],
    newKinds: [],
    onpath: nothing,
    onagain: nothing,
  });

const notice = (draft: boolean) =>
  render(LetterNamesNotice, {
    draft,
    failed: false,
    number: 1,
    total: lesson.steps.length,
    onchoose: nothing,
    onclose: nothing,
  });

describe.each([
  ['start', start],
  ['step', step],
  ['letter names notice', notice],
  ['end', end],
])('the %s screen', (_name, screen) => {
  it('shows the banner of a draft lesson, as plain text before the heading', () => {
    const target = screen(true);
    const banner = target.querySelector('.draft-banner')!;
    expect(banner.textContent?.trim()).toBe(TEXT);
    // An icon next to the text, so that the banner does not depend on color.
    expect(banner.querySelector('svg[aria-hidden="true"]')).not.toBeNull();
    const heading = target.querySelector('h1')!;
    expect(banner.compareDocumentPosition(heading)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(banner.closest('[role], [aria-live]')).toBeNull();
  });

  it('shows no banner for a lesson that is not a draft', () => {
    expect(screen(false).textContent).not.toContain(TEXT);
  });
});

describe('the start heading', () => {
  it('has the banner as its description, so that a screen reader says it', () => {
    const target = start(true);
    const id = target.querySelector('h1')!.getAttribute('aria-describedby')!;
    expect(document.getElementById(id)?.textContent?.trim()).toBe(TEXT);
  });

  it('has no description with no banner', () => {
    expect(start(false).querySelector('h1')!.hasAttribute('aria-describedby')).toBe(false);
  });
});
