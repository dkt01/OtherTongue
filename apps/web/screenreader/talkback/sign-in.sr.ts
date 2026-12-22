// The sample tests of the TalkBack harness. The Core track tests are other beads
// (OtherTongue-6l7.145 and OtherTongue-6l7.17).
import { test } from './fixtures.ts';

test('TalkBack reads the fields of the sign-in screen', async ({ phone }) => {
  await phone.open('/');
  await phone.press('TAB');
  // The log of the run shows what TalkBack said.
  console.log(await phone.hears(/Username/i, /Edit box/i));
  await phone.press('TAB');
  console.log(await phone.hears(/Password/i, /Edit box/i));
});

// Runs after the signed-out test: the user stays signed in until the end of the run.
test('TalkBack reads a screen of a signed-in user', async ({ phone }) => {
  await phone.signIn();
  await phone.open('/settings');
  // The first Tab goes to the Help link of the header. The sign-in screen, which a signed-out
  // person gets here, has no such link.
  await phone.press('TAB');
  console.log(await phone.hears(/Help/i, /Link/i));
});
