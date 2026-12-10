// The listening list that the speaker gets (ADR-0009 section 3, rule 10, "What the speaker sees").
// It shows a position number and the text of each clip. It has no row ID, SHA-256 or repeat mark.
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

function intro(count: number): string[] {
  return [
    `This list has ${count} short Telugu clips. Listen to each clip and answer about what you hear. The text under the clip number is what the voice must say.`,
    'Some clips are in a small group with the note "approve at most one". Approve the best one, or none.',
  ];
}

const QUESTIONS = [
  'Correct sounds: 1 to 5 (1 = wrong, 5 = perfect)',
  'Natural: 1 to 5 (1 = robot, 5 = real person)',
  'Wrong sound: yes or no',
  'Your choice: approve or not approve',
];

/** Example numbers are above every clip number, so a quoted example cannot match a clip. */
function howToAnswer(count: number): { text: string; examples: string[] } {
  const n = Math.max(90, count + 1);
  return {
    text: 'Reply with one line for each clip: the clip number, a colon, correct sounds, natural, wrong sound (yes or no), then approve or not approve. If you do not approve, you can leave out the rest. Write "skip" if you cannot answer. These numbers are only examples:',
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
  for (const p of intro(clips.length)) out.push(p, '');
  out.push('FOR EACH CLIP', ...QUESTIONS.map((q) => `- ${q}`), '');
  out.push('HOW TO ANSWER', how.text, ...how.examples.map((e) => `- ${e}`), '');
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
  const one = (c: ListClip) => {
    const mime = MIME[c.file.split('.').pop()!] ?? 'audio/ogg';
    return `<h2 style="font-size:18px">Clip ${c.position}</h2>
<p lang="te" style="${TE_STYLE}">${esc(c.text)}</p>
<audio controls preload="metadata" aria-label="Clip ${c.position}" style="width:100%" src="data:${mime};base64,${Buffer.from(c.data).toString('base64')}"></audio>`;
  };
  const body = blocks(clips).map((block) => {
    const inner = block.map(one).join('\n');
    return block[0]!.set === null
      ? inner
      : `<section style="border:2px solid #555;padding:0 8px 8px;margin:16px 0">
<p><b>${esc(setTitle(block))}</b></p>
${inner}
</section>`;
  });
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(title)}</title></head>
<body style="margin:0 auto;padding:12px;max-width:40em;font:18px/1.5 sans-serif;color:#111;background:#fff;-webkit-text-size-adjust:100%;text-size-adjust:100%">
<main>
<h1 style="font-size:20px">${esc(title)}</h1>
${intro(clips.length)
  .map((p) => `<p>${esc(p)}</p>`)
  .join('\n')}
<p><b>For each clip</b></p>
${list(QUESTIONS)}
<p><b>How to answer</b></p>
<p>${esc(how.text)}</p>
${list(how.examples)}
<hr>
${body.join('\n')}
<hr>
<p>Thank you. When you finish, send your answers.</p>
</main>
</body></html>
`;
}
