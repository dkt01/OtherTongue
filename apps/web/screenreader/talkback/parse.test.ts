// The parts of the TalkBack harness that need no phone.
import { describe, expect, it } from 'vitest';
import { quote, redact } from './adb.ts';
import { fillsCache, parseSpeech } from './speech.ts';
import { isAddressOf } from './ui.ts';

const line = (text: string, event = 'TYPE_VIEW_FOCUSED') =>
  `V/talkback: SpeechControllerImpl: Speaking fragment text="${text}", utteranceId=1, ${event}\n`;

describe('parseSpeech', () => {
  it('takes the speech and drops the other lines', () => {
    const log = `I/other: a line\n${line('Username')}D/talkback: x: y\n${line('Edit box')}`;
    expect(parseSpeech(log)).toEqual({ said: ['Username', 'Edit box'], rest: '' });
  });

  it('joins a line that arrives in two parts', () => {
    const whole = line('Password');
    const first = parseSpeech(`I/other: a line\n${whole.slice(0, -20)}`);
    expect(first.said).toEqual([]);
    expect(parseSpeech(first.rest + whole.slice(-20)).said).toEqual(['Password']);
  });

  it('reads a speech text of two lines', () => {
    const log = line('One\nV/talkback: SpeechControllerImpl: two');
    expect(parseSpeech(log).said).toEqual(['One\ntwo']);
  });

  it('leaves out a notification', () => {
    expect(parseSpeech(line('A message', 'TYPE_NOTIFICATION_STATE_CHANGED')).said).toEqual([]);
  });
});

describe('fillsCache', () => {
  it('knows a line of the speech cache', () => {
    expect(fillsCache('E/talkback: SpeechControllerImpl: Bad utterance ID: cache_12\n')).toBe(true);
    expect(fillsCache(line('Username'))).toBe(false);
    expect(fillsCache('I/other: cache_12\n')).toBe(false);
  });
});

describe('isAddressOf', () => {
  it('accepts only the origin of the test', () => {
    const origin = 'localhost:47830';
    expect(isAddressOf(origin, 'localhost:47830')).toBe(true);
    expect(isAddressOf(origin, 'localhost:47830/settings')).toBe(true);
    expect(isAddressOf(origin, 'http://localhost:47830/')).toBe(true);
    expect(isAddressOf(origin, '')).toBe(false);
    expect(isAddressOf(origin, 'localhost:478301')).toBe(false);
    expect(isAddressOf(origin, 'example.org/?next=localhost:47830')).toBe(false);
  });
});

describe('the words that adb gets', () => {
  it('keeps the shell of the phone from reading them', () => {
    expect(quote("a$B 'c'")).toBe(`'a$B '\\''c'\\'''`);
  });

  it('names no serial', () => {
    expect(redact("error: device 'X1' not found")).toBe("error: device '<serial>' not found");
  });
});
