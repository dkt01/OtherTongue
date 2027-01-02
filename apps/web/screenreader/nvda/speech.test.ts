// The parts of the NVDA tests that need no NVDA.
import { EventEmitter, once } from 'node:events';
import { PassThrough } from 'node:stream';
import { NVDAClient as GuidepupClient } from '@guidepup/guidepup/lib/windows/NVDA/NVDAClient.js';
import { describe, expect, it } from 'vitest';
import { record, wordMoveProblems, type SpeechEvent } from './speech.ts';

const PLACE = 'Word 2 of 3';
const WORD = 'అక్క';
/** The status line as NVDA gives it: the parts of a text have ", " between them. */
const STATUS = `${PLACE}:, ${WORD}, ,, akka, ,, older sister`;

const speak = (text: string): SpeechEvent => ({ type: 'speak', text, at: 0 });
const cancel: SpeechEvent = { type: 'cancel', text: '', at: 0 };

describe('wordMoveProblems', () => {
  it('finds no problem when NVDA says the place and the word one time', () => {
    expect(wordMoveProblems([speak(STATUS)], PLACE, WORD)).toEqual([]);
  });

  it('allows a stop of the speech before the status line: the key stops the speech', () => {
    expect(wordMoveProblems([cancel, cancel, speak(STATUS)], PLACE, WORD)).toEqual([]);
  });

  it('allows other speech that has no place and no word', () => {
    const events = [speak('Next word, button'), cancel, speak(STATUS), speak('Back, button')];
    expect(wordMoveProblems(events, PLACE, WORD)).toEqual([]);
  });

  it('finds a double read when the focus says the word after the status line', () => {
    expect(wordMoveProblems([cancel, speak(STATUS), speak(WORD)], PLACE, WORD)).toEqual([
      'double read',
    ]);
  });

  it('finds a double read when the place is in the speech 2 times', () => {
    const events = [speak(STATUS), speak(`${PLACE}, ${WORD}`)];
    expect(wordMoveProblems(events, PLACE, WORD)).toEqual(['double read']);
  });

  it('finds a double read in one text', () => {
    expect(wordMoveProblems([speak(`${STATUS}. ${WORD}`)], PLACE, WORD)).toEqual(['double read']);
  });

  it('does not count the romanization as the word', () => {
    expect(wordMoveProblems([speak(`${PLACE}:, ${WORD}, akka, akka`)], PLACE, WORD)).toEqual([]);
  });

  it('finds a cut when NVDA stops its speech after the status line', () => {
    expect(wordMoveProblems([cancel, speak(STATUS), cancel], PLACE, WORD)).toEqual(['cut']);
  });

  it('finds a cut and a double read when the focus stops the status line and says the word', () => {
    const events = [cancel, speak(STATUS), cancel, speak(WORD)];
    expect(wordMoveProblems(events, PLACE, WORD)).toEqual(['double read', 'cut']);
  });

  it('finds a cut of the word when the status line comes after it', () => {
    const events = [speak(WORD), cancel, speak(`${PLACE}:, akka, older sister`)];
    expect(wordMoveProblems(events, PLACE, WORD)).toEqual(['cut']);
  });

  it('finds that NVDA did not say the place', () => {
    expect(wordMoveProblems([cancel, speak(WORD)], PLACE, WORD)).toEqual(['not said']);
  });

  it('finds that NVDA did not say the word', () => {
    expect(wordMoveProblems([speak(`${PLACE}:`)], PLACE, WORD)).toEqual(['not said']);
  });

  it('finds that NVDA said nothing', () => {
    expect(wordMoveProblems([], PLACE, WORD)).toEqual(['not said']);
    expect(wordMoveProblems([cancel], PLACE, WORD)).toEqual(['not said']);
  });
});

describe('record', () => {
  /** The name that Guidepup gives to the class that gets the messages of NVDA. */
  class NVDAClient extends EventEmitter {}
  class Other extends EventEmitter {}

  it('keeps the speak and cancel events of the NVDA client, in their order', async () => {
    const client = new NVDAClient();
    const other = new Other();
    const heard: string[] = [];
    client.on('speak', (text: string) => heard.push(text));

    const events = await record(async () => {
      client.emit('cancel');
      client.emit('speak', 'Word 2 of 3');
      // Not a message of NVDA.
      client.emit('close');
      other.emit('speak', 'another emitter');
      await Promise.resolve();
      client.emit('speak', 'అక్క');
      client.emit('cancel');
    });

    expect(events.map(({ type, text }) => ({ type, text }))).toEqual([
      { type: 'cancel', text: '' },
      { type: 'speak', text: 'Word 2 of 3' },
      { type: 'speak', text: 'అక్క' },
      { type: 'cancel', text: '' },
    ]);
    expect(events.every((event) => event.at >= 0)).toBe(true);
    // The listeners of the client still get each event.
    expect(heard).toEqual(['Word 2 of 3', 'అక్క']);
  });

  it('records nothing after the action, also when the action fails', async () => {
    const emit = EventEmitter.prototype.emit;
    const client = new NVDAClient();

    const events = await record(async () => void client.emit('speak', 'during'));
    client.emit('speak', 'after');
    expect(events.map((event) => event.text)).toEqual(['during']);
    expect(EventEmitter.prototype.emit).toBe(emit);

    await expect(record(() => Promise.reject(new Error('the key failed')))).rejects.toThrow(
      'the key failed',
    );
    expect(EventEmitter.prototype.emit).toBe(emit);
  });

  // `record` reads a private part of Guidepup. This test fails if an update of Guidepup changes
  // the name of the class, the names of its events or the text of a `speak` event.
  it('keeps the messages that the NVDA client of Guidepup reads from NVDA', async () => {
    // In place of the connection to NVDA: the client reads each line that the test writes.
    const nvda = new PassThrough();
    const client = new GuidepupClient({ waitForNVDA: () => Promise.resolve(nvda as never) });
    await client.connect();
    const lines = [
      { type: 'cancel' },
      // A part that is not text is a command for the voice, for example a change of language.
      { type: 'speak', sequence: ['Word 2 of 3: ', { lang: 'te' }, 'అక్క', 'akka'] },
      { type: 'speak', sequence: ['అక్క'] },
      { type: 'cancel' },
      // The client uses no other message.
      { type: 'tone', hz: 440 },
    ];

    const events = await record(async () => {
      const last = once(client, 'cancel');
      nvda.write(`${JSON.stringify(lines[0])}\n`);
      await last;
      const end = once(client, 'cancel');
      nvda.write(
        lines
          .slice(1)
          .map((line) => `${JSON.stringify(line)}\n`)
          .join(''),
      );
      await end;
    });
    client.disconnect();

    expect(events.map(({ type, text }) => ({ type, text }))).toEqual([
      { type: 'cancel', text: '' },
      { type: 'speak', text: 'Word 2 of 3:, అక్క, akka' },
      { type: 'speak', text: 'అక్క' },
      { type: 'cancel', text: '' },
    ]);
    expect(wordMoveProblems(events, PLACE, WORD)).toEqual(['double read', 'cut']);
  });
});
