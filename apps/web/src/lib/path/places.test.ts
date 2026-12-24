import { describe, expect, it } from 'vitest';
import { placeAt, placeName, placePath, PLACES } from './places';
import { isYouPath, parseHomePath } from './routes';

describe('the places', () => {
  it('are Learn, Script, Dictionary and You, in this order', () => {
    expect(PLACES.map((p) => [p.place, p.label, p.href])).toEqual([
      ['learn', 'Learn', '/'],
      ['script', 'Script', '/script'],
      ['dictionary', 'Dictionary', '/dictionary'],
      ['you', 'You', '/you'],
    ]);
  });

  // docs/design-standard/words.md, "Text budgets".
  it('have a label of 1 word, with 10 characters or less', () => {
    for (const { label } of PLACES) expect(label).toMatch(/^\S{1,10}$/);
  });

  it('give the address of each place', () => {
    expect(placePath('learn')).toBe('/');
    expect(placePath('you')).toBe('/you');
  });

  it('open the home page of Learn and of Script', () => {
    expect(parseHomePath(placePath('learn'))).toEqual({ tab: 'lessons', selected: null });
    expect(parseHomePath(placePath('script'))).toEqual({ tab: 'script', selected: null });
  });
});

describe('the place at an address', () => {
  it.each([
    ['/', 'learn'],
    ['/lessons', 'learn'],
    ['/lessons/', 'learn'],
    ['/script', 'script'],
    ['/script/', 'script'],
    ['/dictionary', 'dictionary'],
    ['/dictionary/', 'dictionary'],
    ['/you', 'you'],
    ['/you/', 'you'],
    ['/progress', 'you'],
    ['/progress/', 'you'],
  ] as const)('is the place of %s: %s', (path, place) => expect(placeAt(path)).toBe(place));

  it('is the place of each address in the list of places', () => {
    for (const { place, href } of PLACES) expect(placeAt(href)).toBe(place);
  });

  // A press on the place then opens the first page of the place.
  it.each(['/lessons/te-lesson-1', '/script/te-script-1', '/dictionary/te-amma', '/settings'])(
    'is none for %s, a page below a place',
    (path) => expect(placeAt(path)).toBeNull(),
  );

  it.each(['/help', '/lesson/te-lesson-1', '/review', '/scripts'])(
    'is none for %s, a page in no place',
    (path) => expect(placeAt(path)).toBeNull(),
  );
});

describe('the address of "You"', () => {
  it.each(['/you', '/you/', '/progress', '/progress/', '/progress/te-lesson-1'])(
    'opens the page for %s',
    (path) => expect(isYouPath(path)).toBe(true),
  );

  it.each(['/', '/your', '/progressive', '/settings', '/lessons/you'])(
    'does not open it for %s',
    (path) => expect(isYouPath(path)).toBe(false),
  );
});

describe('the name of "You" for a screen reader', () => {
  it('starts with the words in view, in their order', () => {
    expect(placeName('You', 'Synced', false)).toBe('You, Synced');
    expect(placeName('You', '3 waiting', false)).toBe('You, 3 waiting');
  });

  it('says a notice that the learner did not close', () => {
    expect(placeName('You', 'Offline', true)).toBe('You, Offline, 1 new notice');
  });
});
