// The listening list that the speaker gets (ADR-0009 section 3, rule 10, "What the speaker sees").
// It shows a position number, a file name and the text of each clip. It has no row ID, SHA-256 or
// repeat mark. The text of a repeat pair shows twice.
import { esc, TE_STYLE } from '../review/render.ts';

/** One entry of the list, in listening order. Position numbers start at 1. */
export interface ListClip {
  position: number;
  text: string;
  /** Clips with the same set number are alternatives and are next to each other. */
  set: number | null;
  /** File name of the clip in the `clips` folder, for example `007.webm`. */
  file: string;
  data: Uint8Array;
}

const MIME: Record<string, string> = { webm: 'audio/webm', m4a: 'audio/mp4' };
const SET_NOTE = 'approve at most one';

const PAGE_FILE = 'listening-list.html';

function intro(clips: ListClip[]): string[] {
  const out = [
    `This list has ${clips.length} short Telugu clips.`,
    'Listen to each clip. Judge what you hear.',
    'The Telugu text under the clip number is what the voice must say.',
  ];
  if (clips.some((c) => c.set !== null))
    out.push(
      `Some clips are in a group with the note "${SET_NOTE}". In each group, approve the best clip, or no clip.`,
    );
  out.push('If a clip does not play, write its clip number in your reply.');
  return out;
}

const QUESTIONS = [
  'Correct sounds: 1 to 5 (1 = wrong, 5 = perfect)',
  'Natural: 1 to 5 (1 = robot, 5 = real person)',
  'Wrong sound: yes or no (yes = at least one sound in the clip is wrong)',
  'Your choice: approve or not approve',
];

/** Example numbers are above every clip number, so a quoted example cannot match a clip. */
function howToAnswer(count: number): { steps: string[]; examples: string[] } {
  const n = Math.max(90, count + 1);
  return {
    steps: [
      'Reply with one line for each clip.',
      'Write the clip number and a colon.',
      'Then write your answers in this order: correct sounds, natural, wrong sound, your choice.',
      'If you do not approve a clip, you can write only the clip number and "not approve".',
      'If you cannot answer, write the clip number and "skip".',
      'These lines are only examples:',
    ],
    examples: [
      `${n}: 5 4 no approve`,
      `${n + 1}: 2 3 yes not approve`,
      `${n + 2}: not approve`,
      `${n + 3}: skip`,
    ],
  };
}

/** Clips of one set go under one heading. */
function blocks(clips: ListClip[]): ListClip[][] {
  const out: ListClip[][] = [];
  for (const clip of clips) {
    const last = out[out.length - 1];
    if (last && clip.set !== null && last[0]!.set === clip.set) last.push(clip);
    else out.push([clip]);
  }
  return out;
}

const setTitle = (block: ListClip[]) =>
  `Clips ${block.map((c) => c.position).join(', ')}: ${SET_NOTE}`;

export function listText(title: string, clips: ListClip[]): string {
  const how = howToAnswer(clips.length);
  const out = [`Subject: ${title}`, '', 'Hello,', ''];
  out.push(`To hear the clips, open the attached page ${PAGE_FILE}.`, '');
  out.push(...intro(clips), '');
  out.push('FOR EACH CLIP', ...QUESTIONS.map((q) => `- ${q}`), '');
  out.push('HOW TO ANSWER', ...how.steps, ...how.examples.map((e) => `- ${e}`), '');
  out.push('-'.repeat(40));
  for (const block of blocks(clips)) {
    if (block[0]!.set !== null) out.push('', `== ${setTitle(block)} ==`);
    for (const c of block) out.push('', `Clip ${c.position} (file ${c.file})`, `   ${c.text}`);
    if (block[0]!.set !== null) out.push('', '== end of group ==');
  }
  out.push(
    '',
    '-'.repeat(40),
    '',
    'Thank you. When you finish, press Reply and send your answers.',
  );
  return `${out.join('\n')}\n`;
}

/** One self-contained page: the clips are inside it, so it needs no other file. */
export function listHtml(title: string, clips: ListClip[]): string {
  const how = howToAnswer(clips.length);
  const list = (items: string[]) => `<ul>${items.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>`;
  const heading = (level: number, text: string) =>
    `<h${level} style="font-size:18px">${esc(text)}</h${level}>`;
  const one = (c: ListClip, level: number) => {
    const mime = MIME[c.file.split('.').pop()!] ?? 'audio/ogg';
    return `${heading(level, `Clip ${c.position}`)}
<p lang="te" style="${TE_STYLE}">${esc(c.text)}</p>
<audio controls preload="metadata" aria-label="Clip ${c.position}" style="width:100%" src="data:${mime};base64,${Buffer.from(c.data).toString('base64')}"></audio>
<p>File: ${esc(c.file)}</p>`;
  };
  const body = blocks(clips).map((block) =>
    block[0]!.set === null
      ? one(block[0]!, 3)
      : `<section style="border:2px solid #555;padding:0 8px 8px;margin:16px 0">
${heading(3, setTitle(block))}
${block.map((c) => one(c, 4)).join('\n')}
</section>`,
  );
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(title)}</title></head>
<body style="margin:0 auto;padding:12px;max-width:40em;font:18px/1.5 sans-serif;color:#111;background:#fff;-webkit-text-size-adjust:100%;text-size-adjust:100%">
<main>
<h1 style="font-size:20px">${esc(title)}</h1>
${intro(clips)
  .map((p) => `<p>${esc(p)}</p>`)
  .join('\n')}
${heading(2, 'For each clip')}
${list(QUESTIONS)}
${heading(2, 'How to answer')}
${how.steps.map((p) => `<p>${esc(p)}</p>`).join('\n')}
${list(how.examples)}
<hr>
${heading(2, 'Clips')}
${body.join('\n')}
<hr>
<p>Thank you. When you finish, send your answers.</p>
</main>
</body></html>
`;
}
