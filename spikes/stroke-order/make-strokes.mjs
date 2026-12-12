// Writes strokes.json from the points below.
// The agent placed these points by eye on a screenshot of the rendered guide letter
// with a 50-unit grid (draw.html gives the same workflow to a person), then corrected
// them by eye on zoomed screenshots with thin lines. The alignment check in index.html
// only showed where to look; it did not move points.
// It did not read the outline point data of the font. See docs/spikes/0006-stroke-order.md.
// The stroke order is an UNVERIFIED agent draft. A native speaker must check it.
// Run: node spikes/stroke-order/make-strokes.mjs
import { writeFileSync } from 'node:fs';
import { pointsToPath } from './path.js';

const shared = [
  [85, -313], [77, -379], [106, -442], [200, -462], [292, -436], [316, -372], [290, -312], [240, -270],
  [113, -214], [81, -125], [104, -54], [203, -27], [282, -48], [335, -106], [373, -176],
];

// advance and ink are read from the pinned font (check-font.py prints them).
// ink is [xMin, yMin, xMax, yMax] in the y-down frame.
const letters = [
  {
    id: 'te-akshara-ba', script: 'బ', advance: 750, ink: [36, -500, 715, 12],
    points: [
      shared,
      [[373, -176], [401, -106], [448, -42], [528, -24], [614, -46], [660, -125], [670, -195], [656, -300], [620, -350], [565, -400], [510, -440], [472, -459]],
    ],
  },
  {
    id: 'te-akshara-bha', script: 'భ', advance: 750, ink: [36, -725, 794, 125],
    points: [
      shared,
      [[373, -176], [401, -106], [448, -42], [528, -24], [614, -46], [660, -125], [670, -195], [656, -292], [616, -360], [548, -424], [472, -445]],
      [[363, -575], [380, -521], [420, -475], [467, -461], [528, -492], [608, -573], [684, -651], [741, -683], [788, -686]],
      [[371, -11], [373, 121]],
    ],
  },
  {
    id: 'te-akshara-e', script: 'ఎ', advance: 711, ink: [29, -712, 676, 12],
    points: [
      [[286, -117], [248, -57], [176, -27], [122, -32], [68, -133], [90, -219], [171, -243], [257, -203], [329, -124], [401, -57], [482, -27], [572, -57], [626, -133], [634, -210], [625, -300], [584, -400], [507, -500], [400, -594], [329, -638], [262, -670]],
    ],
  },
];

const out = {
  font: {
    family: 'Noto Sans Telugu',
    source_sha256: 'e618af7bf999df192ed4f388eba2e563f2b5015034e9cbb317b5bd793bd7334d',
    file_sha256: '2a725e16d179a8e512ee2c538b6ff04aee11739d6f45dade9b293520455e04df',
    units_per_em: 1000,
  },
  letters: letters.map(({ points, ...l }) => ({ ...l, strokes: points.map(pointsToPath) })),
};
writeFileSync(new URL('./strokes.json', import.meta.url), JSON.stringify(out, null, 1) + '\n');
console.log('wrote strokes.json');
