import {
  distance,
  flatten,
  isInside,
  loopBox,
  loopLength,
  reverseLoop,
  signedArea,
  type Loop,
  type Point,
  type Shape,
} from "./shape";

/** Turns the loose lines and arcs of a drawing into closed outlines, and those into parts. */

/** A line or arc that isn't joined to anything yet. */
export type Piece = { a: Point; b: Point; bulge: number };

/** Ends closer than this, in mm, count as touching. CAD programs round their numbers. */
const JOIN = 0.05;
/** Loops smaller than this, in mm², are leftovers from rounding. */
const MIN_AREA = 0.05;

/** A full circle as two half arcs. */
export function circleLoop(cx: number, cy: number, r: number): Loop {
  return [
    { x: cx - r, y: cy, bulge: 1 },
    { x: cx + r, y: cy, bulge: 1 },
  ];
}

/**
 * Takes out lines with an end that touches nothing, like a bend line that runs
 * across a part. Where they meet the outline, it could be followed the wrong way.
 */
function dropLoose(pieces: Piece[]): { kept: Piece[]; open: number } {
  const cells = new Map<string, number[]>();
  const cell = (v: number) => Math.round(v / JOIN);
  pieces.forEach(({ a, b }, i) => {
    for (const { x, y } of [a, b]) {
      const name = `${cell(x)},${cell(y)}`;
      cells.set(name, [...(cells.get(name) ?? []), i]);
    }
  });
  const gone = new Set<number>();
  /** The other pieces that touch this point. */
  const touching = (p: Point, self: number) => {
    const found = new Set<number>();
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        for (const i of cells.get(`${cell(p.x) + dx},${cell(p.y) + dy}`) ?? []) {
          const near = Math.min(distance(pieces[i].a, p), distance(pieces[i].b, p)) <= JOIN;
          if (i !== self && !gone.has(i) && near) found.add(i);
        }
      }
    }
    return [...found];
  };
  let open = 0;
  pieces.forEach((_, start) => {
    // Without this one, the next along may hang loose too.
    const next = [start];
    for (let i = next.pop(); i !== undefined; i = next.pop()) {
      if (gone.has(i)) continue;
      const { a, b } = pieces[i];
      const ends = [touching(a, i), touching(b, i)];
      if (ends[0].length && ends[1].length) continue;
      // Tiny pieces can sit whole within the joining distance, so they never count as loose.
      if (distance(a, b) <= JOIN && (ends[0].length || ends[1].length)) continue;
      if (i === start) open++;
      gone.add(i);
      next.push(...ends[0], ...ends[1]);
    }
  });
  return { kept: pieces.filter((_, i) => !gone.has(i)), open };
}

/** Joins pieces end to end. `open` counts the chains that never close. */
export function joinPieces(pieces: Piece[]): { loops: Loop[]; open: number } {
  // Lines drawn twice would leave a chain that can't close.
  const seen = new Set<string>();
  const key = (p: Point) => `${Math.round(p.x / JOIN)},${Math.round(p.y / JOIN)}`;
  const once = pieces.filter(({ a, b, bulge }) => {
    if (distance(a, b) < 1e-6) return false;
    const ends = [key(a), key(b)];
    const flip = ends[0] > ends[1];
    const name = `${flip ? ends.reverse() : ends}|${((flip ? -bulge : bulge) || 0).toFixed(2)}`;
    if (seen.has(name)) return false;
    seen.add(name);
    return true;
  });

  const { kept: left, open: loose } = dropLoose(once);
  const loops: Loop[] = [];
  let open = loose;
  const size = ({ a, b }: Piece) => distance(a, b);
  while (left.length) {
    const chain = [left.pop()!];
    let length = size(chain[0]);
    for (let forward = true; ; ) {
      const head = chain[0].a;
      const tail = chain[chain.length - 1].b;
      // The start of a curve made of tiny pieces is near itself without being closed.
      if (distance(head, tail) <= JOIN && length > 4 * JOIN) {
        loops.push(chain.map(({ a, bulge }) => ({ x: a.x, y: a.y, bulge })));
        break;
      }
      const end = forward ? tail : head;
      let best = -1;
      let bestGap = JOIN;
      for (let i = 0; i < left.length; i++) {
        const gap = Math.min(distance(left[i].a, end), distance(left[i].b, end));
        if (gap <= bestGap) {
          best = i;
          bestGap = gap;
        }
      }
      if (best < 0) {
        // The chain may have started in the middle, so try its other end too.
        if (forward) {
          forward = false;
          continue;
        }
        open++;
        break;
      }
      const [piece] = left.splice(best, 1);
      length += size(piece);
      const starts = distance(piece.a, end) <= distance(piece.b, end);
      const flipped = { a: piece.b, b: piece.a, bulge: -piece.bulge };
      if (forward) chain.push(starts ? piece : flipped);
      else chain.unshift(starts ? flipped : piece);
    }
  }
  return { loops, open };
}

/** Drops points that don't change the outline, so every straight edge is one piece. */
export function tidyLoop(loop: Loop): Loop {
  let points = loop.filter((v, i) => distance(v, loop[(i + 1) % loop.length]) > 1e-4 || loop.length < 3);
  for (let i = 0; i < points.length && points.length > 3; ) {
    const before = points[(i + points.length - 1) % points.length];
    const at = points[i];
    const after = points[(i + 1) % points.length];
    const length = distance(before, after);
    const off =
      Math.abs((after.x - before.x) * (at.y - before.y) - (after.y - before.y) * (at.x - before.x)) / (length || 1);
    const between =
      (at.x - before.x) * (after.x - at.x) + (at.y - before.y) * (after.y - at.y) > 0;
    if (!before.bulge && !at.bulge && off < 1e-3 && between) points = points.filter((_, j) => j !== i);
    else i++;
  }
  return points;
}

type Outline = { loop: Loop; area: number; polygon: Point[] };

/** The middle of an outline, weighed by area. */
function middle({ polygon }: Outline): Point {
  const [origin] = polygon;
  let [x, y, total] = [0, 0, 0];
  polygon.forEach((a, i) => {
    const b = polygon[(i + 1) % polygon.length];
    const cross = (a.x - origin.x) * (b.y - origin.y) - (b.x - origin.x) * (a.y - origin.y);
    x += (a.x + b.x - 2 * origin.x) * cross;
    y += (a.y + b.y - 2 * origin.y) * cross;
    total += cross;
  });
  return { x: origin.x + x / (3 * total), y: origin.y + y / (3 * total) };
}

/** Whether two outlines are the same one drawn twice. */
function isCopy(a: Outline, b: Outline): boolean {
  const [one, two] = [loopBox(a.loop), loopBox(b.loop)];
  const sides = ["minX", "minY", "maxX", "maxY"] as const;
  if (sides.some((side) => Math.abs(one[side] - two[side]) > JOIN)) return false;
  if (Math.abs(Math.abs(a.area) - Math.abs(b.area)) > JOIN * loopLength(a.loop)) return false;
  // Two gussets that fill a rectangle have the same box and area, but not the same middle.
  return distance(middle(a), middle(b)) <= 2 * JOIN;
}

/**
 * Sorts loops into parts: a loop inside another is its hole, and a loop inside a
 * hole is a part again. So one drawing can hold several parts. Outlines drawn twice
 * count once: Onshape draws every hole of a flat pattern twice.
 */
export function partsFromLoops(all: Loop[]): Shape[] {
  const loops = all
    .map(tidyLoop)
    .map((loop) => ({ loop, area: signedArea(loop), polygon: flatten(loop, 0.1) }))
    .filter(({ area, loop }) => Math.abs(area) > MIN_AREA && loop.length > 1)
    .sort((a, b) => Math.abs(b.area) - Math.abs(a.area))
    .filter((one, i, sorted) => !sorted.slice(0, i).some((other) => isCopy(one, other)));

  const parts = new Map<number, Shape>();
  const depths: number[] = [];
  loops.forEach(({ loop, area, polygon }, i) => {
    // Halfway along an edge, because corners of neighbours can touch.
    const probe = { x: (polygon[0].x + polygon[1].x) / 2, y: (polygon[0].y + polygon[1].y) / 2 };
    let parent = -1;
    for (let j = i - 1; j >= 0 && parent < 0; j--) if (isInside(probe, loops[j].polygon)) parent = j;
    const depth = parent < 0 ? 0 : depths[parent] + 1;
    depths.push(depth);
    if (depth % 2 === 0) parts.set(i, { outer: area > 0 ? loop : reverseLoop(loop), holes: [] });
    else parts.get(parent)?.holes.push(area < 0 ? loop : reverseLoop(loop));
  });
  return [...parts.values()].map(toCorner);
}

/** Moves a part so its lower left corner is at 0, 0. */
export function toCorner({ outer, holes }: Shape): Shape {
  const { minX, minY } = loopBox(outer);
  const move = (loop: Loop) => loop.map((v) => ({ ...v, x: v.x - minX, y: v.y - minY }));
  return { outer: move(outer), holes: holes.map(move) };
}
