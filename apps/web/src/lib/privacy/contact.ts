/**
 * The contact address of the server, for the privacy note. The route is public: it needs no
 * session. Only the lazy chunk of the note imports this file.
 */
import {
  client,
  type Contact,
  type ContactData,
  type ContactErrors,
  type ContactResponses,
} from '../api/client';
import { TIMEOUT_MS, type Answer } from '../auth/api';

/**
 * The words that show in place of the address if the app cannot read it. The part "How the app
 * uses this file" of the note gives the same words, and `parse.test.ts` checks that.
 */
export const NO_CONTACT_ADDRESS =
  'The contact address is not available now. If you are offline, connect to the internet. Then open this page again. If a person sent you an invite, you can ask that person.';

export type SendContact = (options: { signal: AbortSignal }) => PromiseLike<Answer>;

/**
 * The contact route, on the generated client and its types. The generated `contact` would land
 * in the initial chunk, which has a small budget.
 */
const contact: SendContact = (options) =>
  client.get<ContactResponses, ContactErrors>({
    url: '/api/v1/contact' satisfies ContactData['url'],
    ...options,
  });

/**
 * The address, or null if the server has none or the app cannot read it: no network, a refusal,
 * or another body (a proxy or a captive portal can answer 200).
 */
export async function loadContactEmail(send: SendContact = contact): Promise<string | null> {
  const { data, response } = await send({ signal: AbortSignal.timeout(TIMEOUT_MS) });
  const email = (data as Partial<Contact> | null | undefined)?.contact_email;
  return response?.ok && typeof email === 'string' && /^[^@\s]+@[^@\s]+$/.test(email)
    ? email
    : null;
}

/** An address can have `?`, `#` or `&`, which have another meaning in a link. */
export const mailtoHref = (email: string) =>
  `mailto:${encodeURIComponent(email).replace('%40', '@')}`;
