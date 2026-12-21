/**
 * The drawing on the guide letter of a tracing step (docs/specs/lessons.md section 11). No stroke
 * is checked, scored or stored. The strokes live only as long as the canvas. A new canvas clears
 * them.
 */

/** A point as a part of the canvas width and height (0 to 1), so that a resize keeps the drawing. */
export type Point = readonly [x: number, y: number];
export type Stroke = Point[];

/** The width of the pen in CSS px (design/OtherTongue-6l7.30 option C). */
export const PEN_PX = 8;

export function pointIn(
  box: { left: number; top: number; width: number; height: number },
  x: number,
  y: number,
): Point {
  return [(x - box.left) / box.width, (y - box.top) / box.height];
}

/**
 * The width of the halo compared with the pen. The halo has the color of the page, so that the pen
 * also shows where it is on the guide letter.
 */
const HALO = 1.75;

/** Draws all strokes. `width`, `height` and `pen` are in canvas pixels. */
export function drawStrokes(
  context: CanvasRenderingContext2D,
  strokes: readonly Stroke[],
  {
    width,
    height,
    pen,
    color,
    halo,
  }: { width: number; height: number; pen: number; color: string; halo: string },
) {
  context.clearRect(0, 0, width, height);
  context.lineCap = 'round';
  context.lineJoin = 'round';
  // All halos first, so that no halo cuts a stroke where two strokes cross.
  for (const [style, size] of [
    [halo, pen * HALO],
    [color, pen],
  ] as const) {
    context.strokeStyle = style;
    context.lineWidth = size;
    for (const stroke of strokes) {
      context.beginPath();
      context.moveTo(stroke[0]![0] * width, stroke[0]![1] * height);
      for (const [x, y] of stroke) context.lineTo(x * width, y * height);
      // A line with no length draws nothing in some browsers. This short end makes a tap a dot.
      const [x, y] = stroke.at(-1)!;
      context.lineTo(x * width + 0.01, y * height);
      context.stroke();
    }
  }
}

/**
 * A Svelte action for the canvas. The pen color is the CSS `color` of the canvas, and the halo
 * color is its `caret-color` (lesson.css). A canvas keeps its pixels when the colors of the device
 * change, so this draws again then.
 */
export function tracePad(canvas: HTMLCanvasElement) {
  const strokes: Stroke[] = [];
  let pointer: number | null = null;

  function draw() {
    const context = canvas.getContext('2d');
    if (!context) return;
    const { color, caretColor } = getComputedStyle(canvas);
    drawStrokes(context, strokes, {
      width: canvas.width,
      height: canvas.height,
      // From the size of the bitmap: a zoom changes the device pixel ratio, but not the bitmap.
      pen: PEN_PX * (canvas.clientWidth ? canvas.width / canvas.clientWidth : 1),
      color,
      halo: caretColor,
    });
  }

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    canvas.width = Math.round(canvas.clientWidth * ratio);
    canvas.height = Math.round(canvas.clientHeight * ratio);
    draw();
  }

  const add = (event: PointerEvent) => {
    strokes.at(-1)!.push(pointIn(canvas.getBoundingClientRect(), event.clientX, event.clientY));
    draw();
  };

  function down(event: PointerEvent) {
    // One pen at a time: a second finger or a right click draws nothing.
    if (pointer !== null || event.button !== 0) return;
    pointer = event.pointerId;
    canvas.setPointerCapture(pointer);
    strokes.push([]);
    add(event);
  }

  function move(event: PointerEvent) {
    if (event.pointerId === pointer) add(event);
  }

  function up(event: PointerEvent) {
    if (event.pointerId === pointer) pointer = null;
  }

  canvas.addEventListener('pointerdown', down);
  canvas.addEventListener('pointermove', move);
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
  const colors = ['(prefers-color-scheme: dark)', '(forced-colors: active)'].map((query) =>
    window.matchMedia(query),
  );
  for (const query of colors) query.addEventListener('change', draw);
  // The observer also calls `resize` once at the start, which sets the size of the bitmap.
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);

  return {
    destroy() {
      observer.disconnect();
      for (const query of colors) query.removeEventListener('change', draw);
      canvas.removeEventListener('pointerdown', down);
      canvas.removeEventListener('pointermove', move);
      canvas.removeEventListener('pointerup', up);
      canvas.removeEventListener('pointercancel', up);
    },
  };
}
