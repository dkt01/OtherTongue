/**
 * The way from the report form to the sign-in page. The app sets it, so that the screens that hold
 * the form need no new property.
 */
let open: (() => void) | undefined;

export const setSignInOpener = (opener: () => void) => (open = opener);
export const openSignIn = () => open?.();
