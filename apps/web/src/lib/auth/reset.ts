/** Password reset by email (docs/specs/auth.md section 5.10). */
import type { ResetRequest } from '../api/client';

/**
 * The mailed link has the token in its fragment, which the browser does not send to a server.
 * This reads it and takes the fragment off the address and the history (ADR-0004 section 3).
 */
export function takeResetToken(
  address: Pick<Location, 'hash' | 'pathname' | 'search'> = location,
  past: Pick<History, 'replaceState' | 'state'> = history,
): string | null {
  if (!address.hash) return null;
  const token = new URLSearchParams(address.hash.slice(1)).get('token');
  past.replaceState(past.state, '', address.pathname + address.search);
  return token || null;
}

/**
 * The body of the reset request: exactly one field, never empty. A username cannot have "@"
 * (section 3.1), so a value with one is an address.
 */
export function resetRequestBody(input: string): ResetRequest | null {
  const value = input.trim();
  if (!value) return null;
  return value.includes('@') ? { email: value } : { username: value };
}
