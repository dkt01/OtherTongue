// Writes data.js from content/. Run it again after a content change:
//   node design/OtherTongue-5qc4/make-data.mjs
// The server does not serve this file.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const content = new URL('../../content/', import.meta.url);
const read = (path) => JSON.parse(readFileSync(new URL(path, content), 'utf8'));
const readAll = (folder) =>
  readdirSync(new URL(`te/${folder}/`, content))
    .filter((name) => name.endsWith('.json'))
    .sort()
    .map((name) => read(`te/${folder}/${name}`))
    .filter((record) => !record.superseded_by);

/** Empty values are left out, so that data.js stays small and readable. */
const clean = (object) =>
  Object.fromEntries(
    Object.entries(object).filter(
      ([, value]) => value != null && !(Array.isArray(value) && value.length === 0),
    ),
  );

const spellings = (record) => ({
  script: record.script,
  also: record.accepted_spellings,
  search: record.search_spellings,
  roman: record.romanization_casual,
  iso: record.romanization_iso15919,
  gloss: record.gloss_en,
});

const lexemes = readAll('lexemes').map((record) =>
  clean({
    id: record.id,
    ...spellings(record),
    pos: record.part_of_speech,
    register: record.register,
    tags: record.tags,
    state: record.verification.state,
    akshara: record.akshara_kind,
    synonyms: record.synonyms,
    examples: record.examples,
    forms: (record.forms ?? [])
      .filter((form) => !form.superseded_by)
      .map((form) =>
        clean({ id: form.id, kind: form.kind, register: form.register, ...spellings(form) }),
      ),
  }),
);

const examples = readAll('examples').map((record) =>
  clean({
    id: record.id,
    ...spellings(record),
    gloss: [record.translation_en],
    literal: record.literal_en,
    register: record.register,
    state: record.verification.state,
  }),
);

const notes = readAll('notes').map((record) => ({
  id: record.id,
  text: record.text_en,
  items: record.items,
}));

// The kin line beside an English prompt (docs/specs/lessons.md; the app's disambiguator.ts).
const ATOMS = {
  M: 'mother',
  F: 'father',
  B: 'brother',
  Z: 'sister',
  S: 'son',
  D: 'daughter',
  H: 'husband',
  W: 'wife',
};
function describePath(path) {
  const words = path.split('.').map((step) => {
    const found = /^(?:([ey]?)([BZ])|([MFSDHW]))$/.exec(step);
    if (!found) return null;
    const age = found[1] === 'e' ? 'older ' : found[1] === 'y' ? 'younger ' : '';
    return `${age}${ATOMS[found[2] ?? found[3]]}`;
  });
  return words.includes(null) ? null : `your ${words.join('’s ')}`;
}
const kin = {};
for (const rule of readAll('kin')) {
  const age = ['older', 'younger'].includes(rule.rel_age_to_speaker)
    ? `, ${rule.rel_age_to_speaker} than you`
    : '';
  const speaker = { male: ' (said by a man)', female: ' (said by a woman)' }[rule.speaker] ?? '';
  const paths = rule.paths
    .map(describePath)
    .filter(Boolean)
    .map((words) => `${words}${age}${speaker}`);
  for (const term of rule.terms) (kin[term.id] ??= new Set()).add(paths.join(' or '));
}

const lessonRecords = Object.fromEntries(readAll('lessons').map((l) => [l.id, l]));
const unitRecords = Object.fromEntries(readAll('units').map((u) => [u.id, u]));
const track = read('te/tracks/te-track-core.json');
const units = track.units.map((id, index) => ({
  id,
  number: index + 1,
  title: unitRecords[id].title_en,
  lessons: unitRecords[id].lessons,
}));
const lessons = units.flatMap((unit) =>
  unit.lessons.map((id, index) => ({
    id,
    unit: unit.number,
    number: index + 1,
    strand: lessonRecords[id].strand,
    title: lessonRecords[id].title_en,
    newItems: lessonRecords[id].new_items,
    steps: lessonRecords[id].steps,
  })),
);

const data = {
  lexemes,
  examples,
  notes,
  kin: Object.fromEntries(Object.entries(kin).map(([id, set]) => [id, [...set].join(' or ')])),
  tags: read('tags.json').tags,
  units,
  lessons,
};

// One record on each line.
const block = (value) =>
  Array.isArray(value)
    ? `[\n${value.map((item) => JSON.stringify(item)).join(',\n')}\n]`
    : JSON.stringify(value);
const body = Object.entries(data)
  .map(([key, value]) => `${JSON.stringify(key)}: ${block(value)}`)
  .join(',\n');
const out = fileURLToPath(new URL('./data.js', import.meta.url));
writeFileSync(
  out,
  `// Written by make-data.mjs from content/. Do not edit.\nwindow.OT_DATA = {\n${body}\n};\n`,
);
console.log(`${lexemes.length} lexemes, ${lessons.length} lessons`);
