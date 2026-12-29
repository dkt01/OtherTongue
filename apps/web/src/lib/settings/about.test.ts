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

/** The number of an order in the title of its source record. */
const NUMBER = /G\.O\.Rt\.No\.\d+|F\.No\.[\w/-]+/;

describe('the sentence that names the holiday orders', () => {
  it('names each order that a festival date row cites', () => {
    const cited = new Set(
      festivals.flatMap((festival) =>
        festival.dates.flatMap((row) => (row.sources ?? []).map((citation) => citation.source)),
      ),
    );
    expect(cited.size).toBeGreaterThan(0);
    for (const id of cited) {
      const title = sources[`../../../../../content/te/sources/${id}.json`]?.title ?? '';
      const number = NUMBER.exec(title)?.[0];
      expect(number, title).toBeDefined();
      expect(DATE_ORDERS_SENTENCE).toContain(number);
    }
  });
});
