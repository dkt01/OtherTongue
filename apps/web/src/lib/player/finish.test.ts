// The end of a lesson waits for the install decision with no step on screen (OtherTongue-6l7.1).
import 'fake-indexeddb/auto';
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { lesson, records } from '../../test/lesson-fixtures';

let release: (box: boolean) => void = () => {};

vi.mock('../pwa/decide', () => ({
  decideInstallBox: () => new Promise<boolean>((resolve) => (release = resolve)),
}));
vi.mock('../events/log', () => ({
  getEventLog: () => ({ appendEvent: async (event: unknown) => event, events: async () => [] }),
}));
vi.mock('./start', () => ({
  prepareLesson: async () => () => ({
    lesson: { ...lesson, steps: [{ kind: 'note', note: 'te-note-family' }] },
    records,
    draft: false,
  }),
  unanswered: () => [],
}));
vi.mock('./voice', async (original) => ({
  ...(await original<typeof import('./voice')>()),
  findTeluguVoice: async () => null,
}));
import LessonPlayer from './LessonPlayer.svelte';

let cleanup = () => {};
afterEach(() => cleanup());

const settle = async () => {
  for (let i = 0; i < 20; i += 1) await Promise.resolve();
  await new Promise((resolve) => setTimeout(resolve, 0));
  flushSync();
};

async function appears(target: HTMLElement, selector: string) {
  for (let i = 0; i < 100 && !target.querySelector(selector); i += 1) {
    await new Promise((resolve) => setTimeout(resolve, 20));
    flushSync();
  }
  return target.querySelector<HTMLButtonElement>(selector)!;
}

describe('the last step', () => {
  it('shows no step while the install decision is slow, and then the end screen', async () => {
    const errors: unknown[] = [];
    const onerror = (event: ErrorEvent) => errors.push(event.error);
    window.addEventListener('error', onerror);
    const target = document.body.appendChild(document.createElement('div'));
    const app = mount(LessonPlayer, { target, props: { lessonId: 'x', onexit: () => {} } });
    cleanup = () => {
      void unmount(app);
      target.remove();
      window.removeEventListener('error', onerror);
    };
    (await appears(target, 'button.btn.primary.grow')).click(); // Start
    (await appears(target, '[data-main]')).click(); // Done on the last step
    await settle();
    expect(target.querySelector('[data-main]')).toBeNull();
    expect(target.textContent).not.toContain('Lesson complete');
    release(true);
    await settle();
    expect(target.textContent).toContain('Lesson complete');
    expect(target.textContent).toContain('Install Other Tongue');
    expect(errors).toEqual([]);
  });
});
