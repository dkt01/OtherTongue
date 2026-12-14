/**
 * The token of a mailed link (docs/specs/auth.md sections 5.9 and 5.10).
 *
 * The link has the token in its fragment, which the browser does not send to a server. This reads
 * it and takes the fragment off the address and the history (ADR-0004 section 3). Call it before
 * any request that has the token.
 */
export function takeLinkToken(
  address: Pick<Location, 'hash' | 'pathname' | 'search'> = location,
  past: Pick<History, 'replaceState' | 'state'> = history,
): string | null {
  if (!address.hash) return null;
  const token = new URLSearchParams(address.hash.slice(1)).get('token');
  past.replaceState(past.state, '', address.pathname + address.search);
  return token || null;
}
