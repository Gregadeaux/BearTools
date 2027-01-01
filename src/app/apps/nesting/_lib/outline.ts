import {
  distance,
  flatten,
  isInside,
  loopBox,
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

/** Joins pieces end to end. `open` counts the chains that never close. */
export function joinPieces(pieces: Piece[]): { loops: Loop[]; open: number } {
  // Lines drawn twice would leave a chain that can't close.
  const seen = new Set<string>();
  const key = (p: Point) => `${Math.round(p.x / JOIN)},${Math.round(p.y / JOIN)}`;
  const left = pieces.filter(({ a, b, bulge }) => {
    if (distance(a, b) < 1e-6) return false;
    const ends = [key(a), key(b)];
    const flip = ends[0] > ends[1];
    const name = `${flip ? ends.reverse() : ends}|${((flip ? -bulge : bulge) || 0).toFixed(2)}`;
    if (seen.has(name)) return false;
    seen.add(name);
    return true;
  });

  const loops: Loop[] = [];
  let open = 0;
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

/**
 * Sorts loops into parts: a loop inside another is its hole, and a loop inside a
 * hole is a part again. So one drawing can hold several parts.
 */
export function partsFromLoops(all: Loop[]): Shape[] {
  const loops = all
    .map(tidyLoop)
    .map((loop) => ({ loop, area: signedArea(loop), polygon: flatten(loop, 0.1) }))
    .filter(({ area, loop }) => Math.abs(area) > MIN_AREA && loop.length > 1)
    .sort((a, b) => Math.abs(b.area) - Math.abs(a.area));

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
