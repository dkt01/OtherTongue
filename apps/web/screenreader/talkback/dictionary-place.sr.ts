// Row D1 of the manual checklist (docs/screen-reader-checklist.md, section 7), with TalkBack: on
// the home screen, the place "Dictionary" gives the heading "Dictionary" and opens no keyboard. A
// second activation gives the search field (docs/specs/dictionary.md section 11.3, rule 7,
// decision H21).
//
// NOT RUN YET. Bead OtherTongue-cdta.73.15 wrote this test with no phone. A desktop Chromium with
// the layout of a phone showed the count of Tab keys and where the focus goes. Nobody checked the
// words of TalkBack or the check of the on-screen keyboard. Bead OtherTongue-cdta.73.18 runs the
// test on the phone and corrects it.
//
// The harness cannot make a double-tap (docs/spikes/0007-screen-reader-tests.md, section 4.2), so
// the test moves to the place with Tab and activates it with Enter. The app gets a `click` from
// each of them. The place bar is the last part of a phone page. So the second time, Tab goes
// through the search field on the way to the place. The harness forgets the speech at each key:
// only the speech after the second Enter counts.
import { expect } from '@playwright/test';
import { shell } from './adb.ts';
import { course, progress } from './course.ts';
import { test } from './fixtures.ts';

/** TalkBack says a link as its name, then "Link". A window title with the word has no "Link". */
const PLACE = /Dictionary[\s\S]{0,40}Link/i;

/**
 * True if the phone reports that the on-screen keyboard does not show. The report also names the
 * keyboards of the person who owns the phone, so the test reads one word of it and prints none.
 */
const keyboardClosed = () => /\bmInputShown=false\b/.test(shell('dumpsys', 'input_method'));

test('TalkBack reads the heading after the place "Dictionary", then the search field', async ({
  phone,
}) => {
  // 22 Tab keys at most, and each one waits until TalkBack is quiet.
  test.setTimeout(900_000);
  // With saved progress, the learner gets no first-run tour: home shows with its places. The word
  // list then has the 2 words of the earlier lesson.
  phone.serve({ course, events: progress() });
  await phone.signIn();
  await phone.open('/');

  // Home has 9 controls before the place bar, and "Dictionary" is the third place.
  console.log(await phone.tabTo(PLACE, 12));
  await phone.press('ENTER');
  const first = await phone.hears(/Dictionary/i, /Heading/i);
  // The log of the run shows what TalkBack said.
  console.log(first);
  expect(first.join(' | ')).not.toMatch(/Search words|Edit box/i);
  expect(keyboardClosed(), 'no on-screen keyboard shows after the first activation').toBe(true);

  // From the title: the field, the check box, the link past the list, 2 words, 2 buttons, then
  // the places.
  console.log(await phone.tabTo(PLACE, 10));
  await phone.press('ENTER');
  console.log(await phone.hears(/Search words/i, /Edit box/i, /Telugu, romanized or English/i));
});
