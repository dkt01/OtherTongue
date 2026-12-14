import { describe, expect, it, vi } from 'vitest';
import { loadContactEmail, mailtoHref, type SendContact } from './contact';

const answers =
  (status: number, data: unknown): SendContact =>
  async () => ({ data, response: new Response(null, { status }) });

describe('loadContactEmail', () => {
  it('gives the address, and sets a time limit on the request', async () => {
    const send = vi.fn(answers(200, { contact_email: 'privacy@example.org' }));
    expect(await loadContactEmail(send)).toBe('privacy@example.org');
    expect(send).toHaveBeenCalledExactlyOnceWith({ signal: expect.any(AbortSignal) });
  });

  it.each<[string, SendContact]>([
    ['the server has no address', answers(200, { contact_email: null })],
    ['a server error', answers(503, undefined)],
    ['a refusal of the build', answers(400, undefined)],
    ['a page of a captive portal', answers(200, '<html>Sign in</html>')],
    ['no body', answers(200, undefined)],
    ['a value that is no address', answers(200, { contact_email: 'not an address' })],
    ['an error status with an address', answers(500, { contact_email: 'a@example.org' })],
    ['no network', async () => ({ error: new TypeError('Failed to fetch') })],
  ])('gives null for %s', async (_name, send) => {
    expect(await loadContactEmail(send)).toBeNull();
  });
});

describe('mailtoHref', () => {
  it('keeps the @ and encodes the marks that have another meaning in a link', () => {
    expect(mailtoHref('privacy@example.org')).toBe('mailto:privacy@example.org');
    expect(mailtoHref('a?b#c&d@example.org')).toBe('mailto:a%3Fb%23c%26d@example.org');
  });
});
