import type { Citation, Corpus, Form } from './records.ts';
import type { Report } from './report.ts';
import { resolveSource } from './resolve-source.ts';

/** Hosts that ADR-0007 section 4 excludes: private messages and known pirate sites. Starter list; add as found. */
const DENY_HOSTS = [
  // private-message hosts
  'wa.me',
  'web.whatsapp.com',
  'api.whatsapp.com',
  'chat.whatsapp.com',
  't.me',
  'telegram.me',
  'm.me',
  'messenger.com',
  // known pirate hosts
  'movierulz.com',
  'tamilrockers.com',
  'ibomma.com',
  'filmyzilla.com',
  'thepiratebay.org',
];

/** Place names that a region note must not hold (ADR-0008 section 9, rule 2). Starter list; add as found. */
const PLACE_NAMES = [
  'hyderabad',
  'secunderabad',
  'warangal',
  'karimnagar',
  'nizamabad',
  'khammam',
  'adilabad',
  'nalgonda',
  'mahbubnagar',
  'medak',
  'rangareddy',
  'vijayawada',
  'visakhapatnam',
  'vizag',
  'guntur',
  'nellore',
  'tirupati',
  'kurnool',
  'anantapur',
  'kadapa',
  'chittoor',
  'rajahmundry',
  'kakinada',
  'srikakulam',
  'vizianagaram',
  'ongole',
  'eluru',
  'krishna district',
  'krishna river',
  'east godavari',
  'west godavari',
  'prakasam',
  'ananthapur',
  'ananthapuram',
  'siddipet',
  'sangareddy',
  'suryapet',
  'mancherial',
  'nirmal',
  'bhimavaram',
  'machilipatnam',
  'nandyal',
  'tenali',
  'amaravati',
  'kothagudem',
  'mahabubnagar',
  'cuddapah',
  'vishakhapatnam',
  'ranga reddy',
  'mandal',
];

/** Telugu-script names of the same places. Compared after NFC. */
const PLACE_NAMES_TE = [
  'హైదరాబాద్', // Hyderabad
  'వరంగల్', // Warangal
  'గుంటూరు', // Guntur
  'కర్నూలు', // Kurnool
  'విజయవాడ', // Vijayawada
  'విశాఖపట్నం', // Visakhapatnam
  'తిరుపతి', // Tirupati
  'నెల్లూరు', // Nellore
  'కరీంనగర్', // Karimnagar
  'ఖమ్మం', // Khammam
  'నిజామాబాద్', // Nizamabad
  'అనంతపురం', // Anantapur
  'కృష్ణా జిల్లా', // Krishna district
];

/** Telugu words for district and sub-district. */
const PLACE_WORDS_TE = [
  String.fromCodePoint(0x0c1c, 0x0c3f, 0x0c32, 0x0c4d, 0x0c32, 0x0c3e), // district
  String.fromCodePoint(0x0c2e, 0x0c02, 0x0c21, 0x0c32, 0x0c02), // sub-district
];

export function hostDenied(url: string): string | null {
  let host: string;
  try {
    host = new URL(url).hostname.toLowerCase();
  } catch {
    return null; // the schema pattern reports a bad URL
  }
  return DENY_HOSTS.find((d) => host === d || host.endsWith(`.${d}`)) ?? null;
}

/** The place name or the word "district" in a region note, if any. */
export function regionNoteProblem(note: string): string | null {
  const lower = note.toLowerCase();
  if (/\bdistricts?\b/.test(lower)) return 'region_notes must not name a district';
  if (PLACE_WORDS_TE.some((w) => note.includes(w))) {
    return 'region_notes must not name a district or a sub-district';
  }
  const nfc = note.normalize('NFC');
  const teHit = PLACE_NAMES_TE.find((p) => nfc.includes(p.normalize('NFC')));
  if (teHit !== undefined) return 'region_notes must not name a district or town';
  const hit = PLACE_NAMES.find((p) => new RegExp(`\\b${p}\\b`).test(lower));
  return hit === undefined ? null : `region_notes must not name a district or town ("${hit}")`;
}

/** Find a key `quote` at any depth. Returns the field path, or null. */
export function findQuoteKey(value: unknown, path = ''): string | null {
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) {
      const hit = findQuoteKey(value[i], `${path}[${i}]`);
      if (hit !== null) return hit;
    }
  } else if (typeof value === 'object' && value !== null) {
    for (const [k, v] of Object.entries(value)) {
      const here = path === '' ? k : `${path}.${k}`;
      if (k === 'quote') return here;
      const hit = findQuoteKey(v, here);
      if (hit !== null) return hit;
    }
  }
  return null;
}

/** Check 8, source and region rules (the `quote` key is found in the file pass). */
export function checkSources(corpus: Corpus, r: Report): void {
  const sourcesById = new Map(corpus.sources.map(({ rec }) => [rec.id, rec]));
  for (const { file, rec } of corpus.sources) {
    const { record, parent } = resolveSource(rec, sourcesById);
    if (rec.source_type === 'native-speaker' || rec.source_type === 'social') {
      if (record.author !== undefined) {
        const from =
          rec.author === undefined && parent !== undefined
            ? ` (inherited from parent source "${parent.id}")`
            : '';
        r.error(
          file,
          rec.id,
          'author',
          `a ${rec.source_type} source must not have an author${from}`,
        );
      }
    }
    if (
      rec.byline !== undefined &&
      (rec.source_type === 'native-speaker' ||
        rec.source_type === 'social' ||
        rec.source_type === 'forum')
    ) {
      r.error(file, rec.id, 'byline', `a ${rec.source_type} source must not have a byline`);
    }
    if (
      rec.licence !== undefined &&
      parent?.licence !== undefined &&
      rec.licence !== parent.licence
    ) {
      r.warn(file, rec.id, 'licence', `licence differs from parent source "${parent.id}"`);
    }
    if (rec.source_type === 'native-speaker' && rec.url !== null) {
      r.error(file, rec.id, 'url', 'a native-speaker source must have url null');
    }
    if (rec.url !== null) {
      const denied = hostDenied(rec.url);
      if (denied !== null) {
        r.error(file, rec.id, 'url', `host ${denied} is on the deny list (ADR-0007 section 4)`);
      }
    }
  }

  const hasRegionCitation = (cites: Citation[] | undefined): boolean =>
    (cites ?? []).some(
      (c) =>
        (c.supports ?? []).includes('region') &&
        sourcesById.has(c.source) &&
        sourcesById.get(c.source)?.source_type !== 'native-speaker',
    );

  const claim = (x: { regions?: string[]; region_notes?: string | null }) =>
    (x.regions ?? []).length > 0 || (x.region_notes ?? '') !== '';

  const checkNote = (file: string, id: string, field: string, note: string | null | undefined) => {
    if (typeof note === 'string') {
      const p = regionNoteProblem(note);
      if (p !== null) r.error(file, id, field, p);
    }
  };

  for (const { file, rec } of [...corpus.lexemes, ...corpus.examples]) {
    const forms: Form[] = rec.type === 'lexeme' ? ((rec as { forms?: Form[] }).forms ?? []) : [];
    checkNote(file, rec.id, 'region_notes', rec.region_notes);
    forms.forEach((f, i) => checkNote(file, rec.id, `forms[${i}].region_notes`, f.region_notes));
    if ((claim(rec) || forms.some(claim)) && !hasRegionCitation(rec.sources)) {
      r.error(
        file,
        rec.id,
        'sources',
        'a region claim needs a citation with supports "region" to a source that is not a native-speaker source',
      );
    }
  }
}
