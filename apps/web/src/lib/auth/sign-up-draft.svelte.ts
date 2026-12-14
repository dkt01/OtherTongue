/**
 * What the person typed into the sign-up form, so that it is still there after a look at the
 * privacy note. In memory only, never in storage: it holds a password. `App.svelte` clears it
 * when the person goes to another page.
 */
const EMPTY = { code: '', username: '', password: '', email: '' };

export const signUpDraft = $state({ ...EMPTY });

export function clearSignUpDraft(): void {
  Object.assign(signUpDraft, EMPTY);
}
