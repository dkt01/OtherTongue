import { describe, expect, it, vi } from 'vitest';

import { createPlayPress } from './play-press';
import type { PlayResult } from './speech';

function setup() {
  const plays: { end: (r: PlayResult) => void; fail: () => void; stop: () => void }[] = [];
  const start = vi.fn(() => {
    let end!: (r: PlayResult) => void;
    let fail!: () => void;
    const done = new Promise<PlayResult>((resolve, reject) => {
      end = resolve;
      fail = () => reject(new Error('broken'));
    });
    const stop = vi.fn(() => end('stopped'));
    plays.push({ end, fail, stop });
    return { done, stop };
  });
  const on = { played: vi.fn(), failed: vi.fn(), playing: vi.fn() };
  return { player: createPlayPress(start, on), start, plays, on };
}

const settle = () => new Promise((resolve) => setTimeout(resolve));

describe('createPlayPress', () => {
  it('reports a play that reached the end', async () => {
    const { player, plays, on } = setup();
    player.press();
    expect(on.played).not.toHaveBeenCalled();
    plays[0]!.end('played');
    await settle();
    expect(on.played).toHaveBeenCalledOnce();
    expect(on.failed).not.toHaveBeenCalled();
  });

  it('says when it plays: until the end, or until a second press', async () => {
    const { player, plays, on } = setup();
    player.press();
    expect(on.playing.mock.calls).toEqual([[true]]);
    plays[0]!.end('played');
    await settle();
    expect(on.playing.mock.calls).toEqual([[true], [false]]);

    player.press();
    player.press();
    await settle();
    expect(on.playing.mock.calls).toEqual([[true], [false], [true], [false]]);
  });

  it('reports a failure', async () => {
    const { player, plays, on } = setup();
    player.press();
    plays[0]!.end('failed');
    await settle();
    expect(on.failed).toHaveBeenCalledOnce();
  });

  it('stops on a second press, and plays again on the next one', async () => {
    const { player, start, plays, on } = setup();
    player.press();
    player.press();
    expect(plays[0]!.stop).toHaveBeenCalledOnce();
    await settle();
    expect(on.played).not.toHaveBeenCalled();
    expect(on.failed).not.toHaveBeenCalled();
    player.press();
    expect(start).toHaveBeenCalledTimes(2);
  });

  it('plays again after the end', async () => {
    const { player, start, plays } = setup();
    player.press();
    plays[0]!.end('played');
    await settle();
    player.press();
    expect(start).toHaveBeenCalledTimes(2);
  });

  it.each(['played', 'failed'] as const)(
    'drops a "%s" result that comes after the button is gone',
    async (result) => {
      const { player, plays, on } = setup();
      player.press();
      // The result is already on its way when the learner leaves the step.
      plays[0]!.end(result);
      player.destroy();
      await settle();
      expect(on.played).not.toHaveBeenCalled();
      expect(on.failed).not.toHaveBeenCalled();
    },
  );

  it('stops the audio when the button goes away', () => {
    const { player, plays } = setup();
    player.press();
    player.destroy();
    expect(plays[0]!.stop).toHaveBeenCalledOnce();
  });

  it('reports a rejected play as a failure', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { player, plays, on } = setup();
    player.press();
    plays[0]!.fail();
    await settle();
    expect(on.failed).toHaveBeenCalledOnce();
    vi.restoreAllMocks();
  });

  it('reports a start that throws as a failure', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const failed = vi.fn();
    createPlayPress(
      () => {
        throw new Error('broken');
      },
      { played: vi.fn(), failed },
    ).press();
    expect(failed).toHaveBeenCalledOnce();
    vi.restoreAllMocks();
  });
});
