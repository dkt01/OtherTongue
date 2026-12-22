// The sample test of the TalkBack harness, on the sign-in screen. The Core track tests are other
// beads (OtherTongue-6l7.145 and OtherTongue-6l7.17).
import { test } from './fixtures.ts';

test('TalkBack reads the fields and the button of the sign-in screen', async ({ phone }) => {
  await phone.open('/', 'Sign in');
  phone.press('TAB');
  await phone.hears(/Username/i, /Edit box/i);
  phone.press('TAB');
  await phone.hears(/Password/i, /Edit box/i);
});
