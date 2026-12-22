import { describe, expect, it } from 'vitest';
import { UpdateNeededError } from '../pwa/update-needed.svelte';
import {
  fieldLang,
  issueUrl,
  keyboardInset,
  languageRuns,
  MAX_TEXT,
  messageText,
  normalizeText,
  readOutcome,
  reportBody,
  textFits,
  textLength,
  waitText,
} from './report';

const answer = (status: number, body: unknown = {}, headers: Record<string, string> = {}) => ({
  response: new Response(null, { status, headers }),
  ...(status < 300 ? { data: body } : { error: body }),
});

describe('the message text', () => {
  it('counts as the server does: LF, trimmed, Unicode scalar values', () => {
    expect(normalizeText('  a\r\nb\rc \n')).toBe('a\nb\nc');
    // ము is two scalar values and one grapheme. The server counts two.
    expect(textLength(' ము ')).toBe(2);
    expect(textLength('😀')).toBe(1);
  });

  it('takes 1 to 2,000 characters', () => {
    expect(textFits(' \n ')).toBe(false);
    expect(textFits('a')).toBe(true);
    expect(textFits('a'.repeat(MAX_TEXT))).toBe(true);
    expect(textFits('a'.repeat(MAX_TEXT + 1))).toBe(false);
  });
});

describe('the body', () => {
  it('has a lesson ID only on a lesson screen that has one', () => {
    const body = reportBody('id', 'other', ' x ', { screen: 'lesson', lessonId: 'te-lesson-a' });
    expect(body).toEqual({
      submission_id: 'id',
      category: 'other',
      text: 'x',
      screen: 'lesson',
      lesson_id: 'te-lesson-a',
    });
    expect(reportBody('id', 'other', 'x', { screen: 'lesson' })).not.toHaveProperty('lesson_id');
    expect(
      reportBody('id', 'other', 'x', { screen: 'settings', lessonId: 'te-lesson-a' }),
    ).not.toHaveProperty('lesson_id');
  });
});

describe('an answer of the API', () => {
  it('confirms an issue only with a positive number', () => {
    expect(readOutcome(answer(201, { issue_number: 42 }))).toEqual({ kind: 'sent', issue: 42 });
    expect(readOutcome(answer(201, { issue_number: 0 }))).toEqual({ kind: 'unconfirmed' });
    expect(readOutcome(answer(201, 'text'))).toEqual({ kind: 'unconfirmed' });
    expect(issueUrl(42)).toBe('https://github.com/dkt01/OtherTongue/issues/42');
  });

  it.each([
    [400, 'update_required', 'update'],
    [401, 'unauthenticated', 'expired'],
    [403, 'bad_origin', 'refused'],
    [409, 'report_pending', 'pending'],
    [413, 'payload_too_large', 'refused'],
    [422, 'private_report_text', 'private'],
    [422, 'invalid_body', 'invalid'],
    [503, 'report_unavailable', 'unavailable'],
    [503, 'report_outcome_unknown', 'unknown'],
    [500, 'internal', 'unconfirmed'],
    [502, undefined, 'unconfirmed'],
  ])('reads %i %s as %s', (status, error, kind) => {
    expect(readOutcome(answer(status, { error }))).toEqual({ kind });
  });

  it('reads the wait of a request limit', () => {
    const limit = (headers: Record<string, string>) =>
      readOutcome(answer(429, { error: 'rate_limited' }, headers));
    expect(limit({ 'Retry-After': '30' })).toEqual({ kind: 'limited', seconds: 30 });
    expect(limit({})).toEqual({ kind: 'limited', seconds: 60 });
  });

  it('does not confirm a request with no response, unless none left the app', () => {
    expect(readOutcome({ error: new TypeError('offline') })).toEqual({ kind: 'unconfirmed' });
    expect(readOutcome({ error: new UpdateNeededError() })).toEqual({ kind: 'update' });
  });

  it('words the wait', () => {
    const limit = 'The report limit is reached. Try again in';
    expect(waitText(1)).toBe(`${limit} 1 second.`);
    expect(waitText(90)).toBe(`${limit} 90 seconds.`);
    expect(waitText(3600)).toBe(`${limit} about 60 minutes.`);
    expect(waitText(7200)).toBe(`${limit} about 120 minutes.`);
    expect(waitText(86_400)).toBe(`${limit} about 24 hours.`);
    expect(messageText({ kind: 'limited', seconds: 5 })).toBe(waitText(5));
  });
});

describe('Telugu in the form', () => {
  it('marks each Telugu run of a mixed text', () => {
    expect(languageRuns('The letter అ and కొంచెం నెమ్మదిగా.')).toEqual([
      { text: 'The letter ', lang: undefined },
      { text: 'అ', lang: 'te' },
      { text: ' and ', lang: undefined },
      { text: 'కొంచెం నెమ్మదిగా', lang: 'te' },
      { text: '.', lang: undefined },
    ]);
  });

  it('marks a field only if its letters are mostly Telugu', () => {
    expect(fieldLang('కొంచెం నెమ్మదిగా')).toBe('te');
    expect(fieldLang('The word అ is wrong')).toBeUndefined();
    expect(fieldLang('')).toBeUndefined();
  });
});

describe('the on-screen keyboard', () => {
  it('gives the height that it covers, and nothing for a zoom', () => {
    expect(keyboardInset(800, { height: 500, offsetTop: 0, scale: 1 })).toBe(300);
    expect(keyboardInset(800, { height: 800, offsetTop: 0, scale: 1 })).toBe(0);
    expect(keyboardInset(800, { height: 400, offsetTop: 0, scale: 2 })).toBe(0);
  });
});
