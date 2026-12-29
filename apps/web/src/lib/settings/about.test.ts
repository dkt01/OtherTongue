import { describe, expect, it } from 'vitest';
import { DATE_ORDERS_SENTENCE } from './about';

type Festival = { dates: { sources?: { source: string }[] }[] };

const festivals = Object.values(
  import.meta.glob<Festival>('../../../../../content/te/festivals/*.json', {
    eager: true,
    import: 'default',
  }),
);
const sources = import.meta.glob<{ title: string }>('../../../../../content/te/sources/*.json', {
  eager: true,
  import: 'default',
});

/** The number of an order, in the title of its source record and in the sentence. */
const NUMBER = /G\.O\.Rt\.No\.\d+|F\.No\.[\w/-]+/;
/** The date of an order and the year of its holidays, in the title of its source record. */
const DATE = / of (\d{1,2} [A-Z][a-z]+ \d{4})/;
const YEAR = /holidays for (\d{4})/;

describe('the sentence that names the holiday orders', () => {
  it('names each order that a festival date row cites, with its date and year', () => {
    const cited = new Set(
      festivals.flatMap((festival) =>
        festival.dates.flatMap((row) => (row.sources ?? []).map((citation) => citation.source)),
      ),
    );
    expect(cited.size).toBeGreaterThan(0);
    const numbers: string[] = [];
    for (const id of cited) {
      const title = sources[`../../../../../content/te/sources/${id}.json`]?.title ?? '';
      const number = NUMBER.exec(title)?.[0];
      const date = DATE.exec(title)?.[1];
      const year = YEAR.exec(title)?.[1];
      for (const part of [number, date, year]) {
        expect(part, `${id}: ${title}`).toBeDefined();
        expect(DATE_ORDERS_SENTENCE, id).toContain(part);
      }
      numbers.push(number!);
    }
    for (const [number] of DATE_ORDERS_SENTENCE.matchAll(new RegExp(NUMBER, 'g'))) {
      expect(numbers, `no cited source has ${number}`).toContain(number);
    }
  });
});
