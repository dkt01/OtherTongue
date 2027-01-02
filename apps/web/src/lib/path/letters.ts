/**
 * The letters of the course, for the place Script. Home.svelte gets it with the lazy code of home
 * (load.ts), as it gets the component of the letters.
 */
import type { ItemView } from '../player/items';
import type { Course } from './course';

/** The letters that the script lessons teach, each once, in course order. */
export function scriptLetters(course: Course): ItemView[] {
  const letters = new Map<string, ItemView>();
  for (const lesson of course.lessons) {
    if (lesson.strand !== 'script') continue;
    for (const word of lesson.words) if (word.akshara) letters.set(word.ref, word);
  }
  return [...letters.values()];
}
