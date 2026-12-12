// Turn the points that a person placed by eye into smooth SVG path data.
// Uniform Catmull-Rom spline, converted to cubic Bezier segments.
// Coordinates are font units of the pinned Noto Sans Telugu file: origin at the
// glyph origin on the baseline, x to the right, y down (so y = -font y).
// Output is rounded to whole font units and uses relative commands to save bytes.

/** @param {number[][]} pts @returns {string} */
export function pointsToPath(pts) {
  if (pts.length < 2) throw new Error('a stroke needs 2 or more points');
  const r = (n) => Math.round(n);
  const p = pts.map(([x, y]) => [r(x), r(y)]);
  let d = `M${p[0][0]} ${p[0][1]}`;
  let cur = p[0];
  for (let i = 0; i < p.length - 1; i++) {
    const p0 = p[i - 1] ?? p[i];
    const p1 = p[i];
    const p2 = p[i + 1];
    const p3 = p[i + 2] ?? p2;
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    const rel = [c1, c2, p2].map(([x, y]) => [r(x) - cur[0], r(y) - cur[1]]);
    d += 'c' + rel.map(([x, y]) => `${x} ${y}`).join(' ');
    cur = p2;
  }
  // "c1 -2 3 -4" is valid SVG; drop the space before a minus sign to save bytes.
  return d.replace(/ -/g, '-');
}
