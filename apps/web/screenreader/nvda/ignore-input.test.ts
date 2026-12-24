// @vitest-environment happy-dom
import { expect, test } from 'vitest';
import { ignoreInput } from './ignore-input.ts';

/** True if the page got the event and nothing cancelled it. */
function reaches(event: Event): boolean {
  let heard = false;
  const hear = () => (heard = true);
  document.body.addEventListener(event.type, hear);
  document.body.dispatchEvent(event);
  document.body.removeEventListener(event.type, hear);
  return heard && !event.defaultPrevented;
}
const click = () => new MouseEvent('click', { bubbles: true, cancelable: true });
const press = (key: string) =>
  new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });

test('stops the click and Tab until the caller aborts', () => {
  const stop = ignoreInput();
  expect(reaches(click())).toBe(false);
  expect(reaches(press('Tab'))).toBe(false);
  expect(reaches(press('e'))).toBe(true);

  stop.abort();
  expect(reaches(click())).toBe(true);
  expect(reaches(press('Tab'))).toBe(true);
});
