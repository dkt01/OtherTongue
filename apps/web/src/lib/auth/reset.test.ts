import { describe, expect, it } from 'vitest';
import { resetRequestBody } from './reset';

describe('the reset request', () => {
  it.each([
    [' Asha ', { username: 'Asha' }],
    ['రవి', { username: 'రవి' }],
    ['asha@example.test', { email: 'asha@example.test' }],
    ['  ', null],
    ['', null],
  ])('sends exactly one field for %j', (input, body) => {
    expect(resetRequestBody(input)).toEqual(body);
  });
});
