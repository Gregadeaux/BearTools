/**
 * The fast, rough half of the nesting: a grid of small cells that says where a
 * part could go. Parts cover every cell they touch, so a spot that is free here
 * is always free in reality. `exact.ts` then closes the last bit of space.
 *
 * Line i is the strip of the sheet between i and i + 1 cells along its length,
 * and a run is a row of cells across it.
 */

/** A closed polygon as x, y, x, y... */
export type Ring = Float64Array;
export type Runs = { line: Int32Array; from: Int32Array; to: Int32Array };

const TINY = 1e-6;

/** Calls `visit` with every run of cells within `grow` of the rings or between them. */
export function cover(
  rings: Ring[],
  dx: number,
  dy: number,
  grow: number,
  cell: number,
  visit: (line: number, from: number, to: number) => void,
) {
  const crossings = new Map<number, number[]>();
  for (const ring of rings) {
    for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
      let [ax, ay, bx, by] = [ring[j] + dx, ring[j + 1] + dy, ring[i] + dx, ring[i + 1] + dy];
      if (ax > bx) [ax, ay, bx, by] = [bx, by, ax, ay];

      // Where the middle of each strip crosses the edge, to fill the inside.
      for (let line = Math.ceil(ax / cell - 0.5); (line + 0.5) * cell < bx; line++) {
        const x = (line + 0.5) * cell;
        if (x < ax) continue;
        const y = ay + ((by - ay) * (x - ax)) / (bx - ax);
        const list = crossings.get(line);
        if (list) list.push(y);
        else crossings.set(line, [y]);
      }

      // The edge itself, with a round border of `grow` around it.
      const length = Math.hypot(bx - ax, by - ay);
      const nx = length ? (-(by - ay) / length) * grow : 0;
      const ny = length ? ((bx - ax) / length) * grow : 0;
      const first = Math.floor((ax - grow + TINY) / cell);
      const last = Math.floor((bx + grow - TINY) / cell);
      for (let line = first; line <= last; line++) {
        const left = line * cell + TINY;
        const right = (line + 1) * cell - TINY;
        let low = Infinity;
        let high = -Infinity;
        for (let end = 0; end < 2; end++) {
          const px = end ? bx : ax;
          const py = end ? by : ay;
          const off = px < left ? left - px : px > right ? px - right : 0;
          if (off > grow) continue;
          const reach = Math.sqrt(grow * grow - off * off);
          low = Math.min(low, py - reach);
          high = Math.max(high, py + reach);
        }
        // The edge moved to one side, then to the other.
        for (let side = -1; side <= 1; side += 2) {
          const [sx, sy] = [ax + side * nx, ay + side * ny];
          const [ex, ey] = [bx + side * nx, by + side * ny];
          const from = Math.max(left, sx);
          const to = Math.min(right, ex);
          if (from > to) continue;
          const slope = ex - sx > 1e-9 ? (ey - sy) / (ex - sx) : 0;
          const [y1, y2] = ex - sx > 1e-9 ? [sy + (from - sx) * slope, sy + (to - sx) * slope] : [sy, ey];
          low = Math.min(low, y1, y2);
          high = Math.max(high, y1, y2);
        }
        if (low <= high) {
          const from = Math.floor((low + TINY) / cell);
          visit(line, from, Math.max(from, Math.floor((high - TINY) / cell)));
        }
      }
    }
  }
  for (const [line, list] of crossings) {
    list.sort((a, b) => a - b);
    for (let i = 0; i + 1 < list.length; i += 2) {
      const from = Math.ceil(list[i] / cell - 0.5);
      const to = Math.floor(list[i + 1] / cell - 0.5);
      if (from <= to) visit(line, from, to);
    }
  }
}

/** The cells a part covers when its lower left corner is on a corner of the grid. */
export function runsOf(rings: Ring[], cell: number): Runs {
  const lines = new Map<number, [number, number][]>();
  cover(rings, 0, 0, 0, cell, (line, from, to) => {
    const list = lines.get(line);
    if (list) list.push([from, to]);
    else lines.set(line, [[from, to]]);
  });
  const all: [number, number, number][] = [];
  for (const [line, list] of lines) {
    list.sort((a, b) => a[0] - b[0]);
    let [from, to] = list[0];
    for (const [next, end] of list) {
      if (next > to + 1) {
        all.push([line, from, to]);
        from = next;
        to = end;
      } else to = Math.max(to, end);
    }
    all.push([line, from, to]);
  }
  // Long runs hit something soonest, so they are checked first.
  all.sort((a, b) => b[2] - b[1] - (a[2] - a[1]));
  return {
    line: Int32Array.from(all, (run) => run[0]),
    from: Int32Array.from(all, (run) => run[1]),
    to: Int32Array.from(all, (run) => run[2]),
  };
}

export class Grid {
  readonly lines: number;
  readonly cells: number;
  readonly cell: number;
  /** For every cell, the next one in its line that is taken, and the next that is free. */
  private taken: Uint16Array;
  private free: Uint16Array;

  constructor(length: number, width: number, cell: number) {
    this.cell = cell;
    this.lines = Math.ceil(length / cell) + 2;
    this.cells = Math.ceil(width / cell) + 2;
    this.taken = new Uint16Array(this.lines * this.cells).fill(this.cells);
    this.free = new Uint16Array(this.lines * this.cells);
    for (let i = 0; i < this.free.length; i++) this.free[i] = i % this.cells;
  }

  /** Marks everything closer than `gap` to a part as taken. */
  add(rings: Ring[], dx: number, dy: number, gap: number) {
    const { cells, taken, free } = this;
    const touched = new Set<number>();
    cover(rings, dx, dy, gap, this.cell, (line, from, to) => {
      if (line < 0 || line >= this.lines) return;
      touched.add(line);
      const start = line * cells;
      for (let at = Math.max(0, from); at <= to && at < cells; at++) taken[start + at] = at;
    });
    for (const line of touched) {
      const start = line * cells;
      let nextTaken = cells;
      let nextFree = cells;
      for (let at = cells - 1; at >= 0; at--) {
        if (taken[start + at] === at) nextTaken = at;
        else nextFree = at;
        taken[start + at] = nextTaken;
        free[start + at] = nextFree;
      }
    }
  }

  /** Whether a point of the sheet is taken. */
  has(x: number, y: number): boolean {
    const at = Math.floor(y / this.cell);
    return this.taken[Math.floor(x / this.cell) * this.cells + at] === at;
  }

  /**
   * The first spot where the part fits, looking from the start of the sheet.
   * `from` is where to start, `lastLine` and `lastCell` the furthest its corner may go,
   * and `firstCell` where to start on the lines after the first.
   */
  find(
    { line: runLine, from: runFrom, to: runTo }: Runs,
    from: { line: number; cell: number },
    lastLine: number,
    lastCell: number,
    firstCell = 0,
  ): { line: number; cell: number } | null {
    const { cells, taken, free } = this;
    const count = runLine.length;
    let hint = 0;
    for (let line = from.line; line <= lastLine; line++) {
      let at = line === from.line ? from.cell : firstCell;
      search: while (at <= lastCell) {
        for (let k = 0; k < count; k++) {
          const run = hint + k < count ? hint + k : hint + k - count;
          const start = (line + runLine[run]) * cells;
          const hit = taken[start + at + runFrom[run]];
          if (hit <= at + runTo[run]) {
            // Nothing fits until this run is past what it hit.
            at = free[start + hit] - runFrom[run];
            hint = run;
            continue search;
          }
        }
        return { line, cell: at };
      }
    }
    return null;
  }
}
