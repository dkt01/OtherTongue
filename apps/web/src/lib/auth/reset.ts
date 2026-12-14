/** Password reset by email (docs/specs/auth.md section 5.10). */
import type { ResetRequest } from '../api/client';

/**
 * The body of the reset request: exactly one field, never empty. A username cannot have "@"
 * (section 3.1), so a value with one is an address.
 */
export function resetRequestBody(input: string): ResetRequest | null {
  const value = input.trim();
  if (!value) return null;
  return value.includes('@') ? { email: value } : { username: value };
}
