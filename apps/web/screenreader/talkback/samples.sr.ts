// The sample tests of the TalkBack harness. The Core track tests are other beads
// (OtherTongue-6l7.145 and OtherTongue-6l7.17).
import { LESSON_ID } from '../../e2e/lib/lesson';
import { course, progress } from './course.ts';
import { test } from './fixtures.ts';

test('TalkBack reads the fields of the sign-in screen', async ({ phone }) => {
  await phone.open('/');
  await phone.press('TAB');
  // The log of the run shows what TalkBack said.
  console.log(await phone.hears(/Username/i, /Edit box/i));
  await phone.press('TAB');
  console.log(await phone.hears(/Password/i, /Edit box/i));
});

test('TalkBack reads a screen of a signed-in user', async ({ phone }) => {
  await phone.signIn();
  await phone.open('/settings');
  // The first Tab goes to the Help link of the header. The sign-in screen, which a signed-out
  // person gets here, has no such link.
  await phone.press('TAB');
  console.log(await phone.hears(/Help/i, /Link/i));
});

// The review test below runs after this one, which saves progress of its own. So a run of both
// also checks that a test starts with no data of the test before it.
test('TalkBack reads a fixture lesson and starts it', async ({ phone }) => {
  phone.serve({ course });
  await phone.signIn();
  await phone.open(`/lesson/${LESSON_ID}`);
  console.log(await phone.tabTo(/Start lesson/i, 10));
  await phone.press('ENTER');
  // The first step asks about letter names. The lesson has started now.
  console.log(await phone.tabTo(/Keep letters/i, 3));
});

// A review session is the due reviews that a lesson starts with: v1 has no other one.
test('TalkBack reads a due review from the saved progress', async ({ phone }) => {
  phone.serve({ course, events: progress() });
  await phone.signIn();
  await phone.open(`/lesson/${LESSON_ID}`);
  await phone.tabTo(/Start lesson/i, 10);
  await phone.press('ENTER');
  // The fixture lesson asks for letter names, so this dialog comes first.
  await phone.tabTo(/Keep letters/i, 3);
  await phone.press('ENTER');
  // The fixture lesson starts with new words. A choice with one of these meanings is a due review.
  console.log(await phone.tabTo(/river|mountain/i, 8));
});
