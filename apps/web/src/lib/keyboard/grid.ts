// The arrow-key grid of the keyboard panel (keyboard spec section 7.2, item 4). Plain geometry,
// so that it is easy to test. The panel passes the rendered rectangles of its buttons.

export interface Cell {
  /**
   * The block of the panel that the cell is in (header, sign row, a page row, bottom row), from
   * top to bottom. A scrolled area clips its rows, so their rectangles can overlap the rows
   * under it: the order of the blocks is the order of the DOM, and only the rows inside one block
   * (a sign row of two lines) are told apart by position.
   */
  band: number;
  left: number;
  right: number;
  top: number;
  bottom: number;
}

export type Move = 'left' | 'right' | 'up' | 'down' | 'row-start' | 'row-end' | 'first' | 'last';

/** The key of each arrow or Home or End press, or undefined for a key that does not move. */
export function moveFor(key: string, ctrl: boolean): Move | undefined {
  switch (key) {
    case 'ArrowLeft':
      return 'left';
    case 'ArrowRight':
      return 'right';
    case 'ArrowUp':
      return 'up';
    case 'ArrowDown':
      return 'down';
    case 'Home':
      return ctrl ? 'first' : 'row-start';
    case 'End':
      return ctrl ? 'last' : 'row-end';
    default:
      return undefined;
  }
}

const centre = (cell: Cell): number => (cell.left + cell.right) / 2;

/**
 * Groups cells in rows, from top to bottom. Each row goes left to right. Two
 * cells share a row if they are in the same block and their vertical centres are less than half a cell height apart.
 */
export function rowsOf<T extends Cell>(cells: readonly T[]): T[][] {
  const sorted = [...cells].sort((a, b) => a.band - b.band || a.top - b.top || a.left - b.left);
  const rows: { band: number; mid: number; height: number; cells: T[] }[] = [];
  for (const cell of sorted) {
    const mid = (cell.top + cell.bottom) / 2;
    const height = cell.bottom - cell.top;
    const row = rows.find(
      (candidate) => candidate.band === cell.band && Math.abs(candidate.mid - mid) < height / 2,
    );
    if (row) row.cells.push(cell);
    else rows.push({ band: cell.band, mid, height, cells: [cell] });
  }
  return rows.map((row) => row.cells.sort((a, b) => a.left - b.left));
}

/** The cell that focus moves to, or the current cell if the move stops at an edge. */
export function nextCell<T extends Cell>(cells: readonly T[], current: T, move: Move): T {
  const rows = rowsOf(cells);
  const at = rows.findIndex((row) => row.includes(current));
  const row = rows[at];
  if (!row) return current;
  const index = row.indexOf(current);
  switch (move) {
    case 'left':
      return row[Math.max(0, index - 1)] ?? current;
    case 'right':
      return row[Math.min(row.length - 1, index + 1)] ?? current;
    case 'row-start':
      return row[0] ?? current;
    case 'row-end':
      return row[row.length - 1] ?? current;
    case 'first':
      return rows[0]?.[0] ?? current;
    case 'last':
      return rows[rows.length - 1]?.at(-1) ?? current;
    case 'up':
    case 'down': {
      const target = rows[at + (move === 'up' ? -1 : 1)];
      if (!target) return current;
      const x = centre(current);
      let best = target[0] ?? current;
      for (const cell of target) {
        // Equal distance: the left cell wins, because it comes first and the test is strict.
        if (Math.abs(centre(cell) - x) < Math.abs(centre(best) - x)) best = cell;
      }
      return best;
    }
  }
}
