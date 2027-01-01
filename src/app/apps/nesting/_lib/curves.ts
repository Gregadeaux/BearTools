import { distance, type Point } from "./shape";

/** Curves that a cutter can't follow as arcs, turned into short straight pieces. */

/** How far the pieces may be from the real curve, in mm. */
const TOLERANCE = 0.01;

/** Walks a B-spline from start to end. Points can have any number of coordinates. */
export function sampleSpline(
  degree: number,
  knots: number[],
  controls: number[][],
  weights: number[] | null,
  steps: number,
): number[][] | null {
  const n = controls.length;
  if (n <= degree || degree < 1 || knots.length !== n + degree + 1) return null;
  const size = controls[0].length;
  const from = knots[degree];
  const to = knots[n];
  const points: number[][] = [];
  for (let step = 0; step <= steps; step++) {
    const u = from + ((to - from) * step) / steps;
    let span = degree;
    while (span < n - 1 && u >= knots[span + 1]) span++;
    // De Boor's method, with the weight carried as one more coordinate.
    const d = Array.from({ length: degree + 1 }, (_, j) => {
      const index = span - degree + j;
      const w = weights?.[index] ?? 1;
      return [...controls[index].map((c) => c * w), w];
    });
    for (let r = 1; r <= degree; r++) {
      for (let j = degree; j >= r; j--) {
        const low = knots[span - degree + j];
        const high = knots[span + 1 + j - r];
        const t = high === low ? 0 : (u - low) / (high - low);
        d[j] = d[j].map((value, axis) => (1 - t) * d[j - 1][axis] + t * value);
      }
    }
    points.push(d[degree].slice(0, size).map((value) => value / d[degree][size]));
  }
  return points;
}

/** Leaves out every point the curve doesn't need. */
export function simplify(points: Point[], tolerance = TOLERANCE): Point[] {
  const keep = new Uint8Array(points.length);
  keep[0] = keep[points.length - 1] = 1;
  const spans = [[0, points.length - 1]];
  while (spans.length) {
    const [from, to] = spans.pop()!;
    const a = points[from];
    const b = points[to];
    const length = distance(a, b);
    let worst = tolerance;
    let at = -1;
    for (let i = from + 1; i < to; i++) {
      const p = points[i];
      const off =
        length < 1e-9
          ? distance(a, p)
          : Math.abs((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x)) / length;
      if (off > worst) {
        worst = off;
        at = i;
      }
    }
    if (at < 0) continue;
    keep[at] = 1;
    spans.push([from, at], [at, to]);
  }
  return points.filter((_, i) => keep[i]);
}
