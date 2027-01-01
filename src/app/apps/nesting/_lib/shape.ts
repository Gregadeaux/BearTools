/*
 * Outlines made of straight lines and true arcs. All lengths are millimetres.
 *
 * A loop is closed. Each vertex starts a segment to the next one, and `bulge`
 * says how that segment bends, like in a DXF: tan(sweep / 4), 0 for a straight
 * line, positive for counter-clockwise. Turning and moving a loop never changes
 * its bulges, so arcs stay exact all the way to the file that gets cut.
 */
export type Point = { x: number; y: number };
export type Vertex = { x: number; y: number; bulge: number };
export type Loop = Vertex[];

/** One flat part. The outline runs counter-clockwise and holes clockwise, so the material is always on the left. */
export type Shape = { outer: Loop; holes: Loop[] };

export type Box = { minX: number; minY: number; maxX: number; maxY: number };

/** How a shape lies on a sheet: turned around its own origin, then moved. */
export type Pose = { angle: number; x: number; y: number };

export type Arc = { cx: number; cy: number; r: number; from: number; sweep: number };

export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

/** The circle a bulged segment lies on. `sweep` is negative for clockwise. Only for bulges that aren't 0. */
export function arcOf(a: Point, b: Point, bulge: number): Arc {
  const sweep = 4 * Math.atan(bulge);
  // From the middle of the chord to the centre, in chord lengths, to the left.
  const k = (1 - bulge * bulge) / (4 * bulge);
  const cx = (a.x + b.x) / 2 - (b.y - a.y) * k;
  const cy = (a.y + b.y) / 2 + (b.x - a.x) * k;
  return { cx, cy, r: Math.hypot(a.x - cx, a.y - cy), from: Math.atan2(a.y - cy, a.x - cx), sweep };
}

/** Calls `visit` for every segment of a loop. */
export function eachSegment(loop: Loop, visit: (a: Vertex, b: Vertex, index: number) => void) {
  for (let i = 0; i < loop.length; i++) visit(loop[i], loop[(i + 1) % loop.length], i);
}

/** Positive when the loop runs counter-clockwise. */
export function signedArea(loop: Loop): number {
  let area = 0;
  eachSegment(loop, (a, b) => {
    area += (a.x * b.y - b.x * a.y) / 2;
    if (a.bulge) {
      const { r, sweep } = arcOf(a, b, a.bulge);
      area += (r * r * (sweep - Math.sin(sweep))) / 2;
    }
  });
  return area;
}

export function shapeArea({ outer, holes }: Shape): number {
  return Math.abs(signedArea(outer)) - holes.reduce((sum, hole) => sum + Math.abs(signedArea(hole)), 0);
}

export function loopLength(loop: Loop): number {
  let length = 0;
  eachSegment(loop, (a, b) => {
    if (a.bulge) {
      const { r, sweep } = arcOf(a, b, a.bulge);
      length += r * Math.abs(sweep);
    } else length += distance(a, b);
  });
  return length;
}

/** The exact box around a loop, arcs included. */
export function loopBox(loop: Loop): Box {
  const box = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
  const add = (x: number, y: number) => {
    box.minX = Math.min(box.minX, x);
    box.minY = Math.min(box.minY, y);
    box.maxX = Math.max(box.maxX, x);
    box.maxY = Math.max(box.maxY, y);
  };
  eachSegment(loop, (a, b) => {
    add(a.x, a.y);
    if (!a.bulge) return;
    const { cx, cy, r, from, sweep } = arcOf(a, b, a.bulge);
    const low = Math.min(from, from + sweep);
    const high = Math.max(from, from + sweep);
    for (let q = Math.ceil(low / (Math.PI / 2)); q * (Math.PI / 2) <= high; q++) {
      add(cx + r * Math.cos((q * Math.PI) / 2), cy + r * Math.sin((q * Math.PI) / 2));
    }
  });
  return box;
}

export function reverseLoop(loop: Loop): Loop {
  return loop.map((_, i) => {
    const at = loop[loop.length - 1 - i];
    const before = loop[(2 * loop.length - 2 - i) % loop.length];
    return { x: at.x, y: at.y, bulge: -before.bulge };
  });
}

/** Cosine and sine, exact for quarter turns so straight edges stay straight. */
export function turn(degrees: number): { cos: number; sin: number } {
  const quarter = ((degrees % 360) + 360) % 360;
  if (quarter === 0) return { cos: 1, sin: 0 };
  if (quarter === 90) return { cos: 0, sin: 1 };
  if (quarter === 180) return { cos: -1, sin: 0 };
  if (quarter === 270) return { cos: 0, sin: -1 };
  const radians = (degrees * Math.PI) / 180;
  return { cos: Math.cos(radians), sin: Math.sin(radians) };
}

export function placeLoop(loop: Loop, { angle, x, y }: Pose): Loop {
  const { cos, sin } = turn(angle);
  return loop.map((v) => ({
    x: v.x * cos - v.y * sin + x,
    y: v.x * sin + v.y * cos + y,
    bulge: v.bulge,
  }));
}

export function placeShape({ outer, holes }: Shape, pose: Pose): Shape {
  return { outer: placeLoop(outer, pose), holes: holes.map((hole) => placeLoop(hole, pose)) };
}

export function scaleShape({ outer, holes }: Shape, by: number): Shape {
  const scale = (loop: Loop) => loop.map((v) => ({ x: v.x * by, y: v.y * by, bulge: v.bulge }));
  return { outer: scale(outer), holes: holes.map(scale) };
}

/** Straight pieces that stay within `tolerance` of the loop. */
export function flatten(loop: Loop, tolerance: number): Point[] {
  const points: Point[] = [];
  eachSegment(loop, (a, b) => {
    points.push({ x: a.x, y: a.y });
    if (!a.bulge) return;
    const { cx, cy, r, from, sweep } = arcOf(a, b, a.bulge);
    const step = 2 * Math.acos(Math.max(0, 1 - tolerance / Math.max(r, tolerance)));
    const pieces = Math.max(1, Math.ceil(Math.abs(sweep) / Math.min(step, Math.PI / 4)));
    for (let i = 1; i < pieces; i++) {
      const at = from + (sweep * i) / pieces;
      points.push({ x: cx + r * Math.cos(at), y: cy + r * Math.sin(at) });
    }
  });
  return points;
}

export function isInside({ x, y }: Point, polygon: Point[]): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i];
    const b = polygon[j];
    if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

/** The diameter, if the loop is a full circle. */
export function circleDiameter(loop: Loop): number | null {
  let first: Arc | null = null;
  for (let i = 0; i < loop.length; i++) {
    if (!loop[i].bulge) return null;
    const arc = arcOf(loop[i], loop[(i + 1) % loop.length], loop[i].bulge);
    first ??= arc;
    if (Math.hypot(arc.cx - first.cx, arc.cy - first.cy) > 0.02 || Math.abs(arc.r - first.r) > 0.02) return null;
  }
  return first && first.r * 2;
}
