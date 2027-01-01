import { arcOf, distance, signedArea, type Loop, type Point, type Shape, type Vertex } from "./shape";

/**
 * Grows a part by half the width of the cut, so it comes out the right size when
 * the beam follows the line. Outlines get bigger and holes get smaller.
 */
export function growShape({ outer, holes }: Shape, by: number): Shape {
  if (by <= 0) return { outer, holes };
  return {
    outer: shift(outer, by),
    // A hole narrower than the cut disappears.
    holes: holes.map((hole) => shift(hole, by)).filter((hole) => hole.length > 1 && signedArea(hole) < 0),
  };
}

type Side = { a: Point; b: Point; bulge: number; circle: { cx: number; cy: number; r: number } | null };

/** Moves every side to the right, away from the material, and joins the sides again. */
function shift(loop: Loop, by: number): Loop {
  const sides = loop.flatMap((a, i): Side[] => {
    const b = loop[(i + 1) % loop.length];
    if (!a.bulge) {
      const length = distance(a, b) || 1;
      const nx = ((b.y - a.y) / length) * by;
      const ny = (-(b.x - a.x) / length) * by;
      return [{ a: { x: a.x + nx, y: a.y + ny }, b: { x: b.x + nx, y: b.y + ny }, bulge: 0, circle: null }];
    }
    const { cx, cy, r } = arcOf(a, b, a.bulge);
    const grown = r + Math.sign(a.bulge) * by;
    // An inside corner rounder than the cut is wide turns into a sharp one.
    if (grown < 1e-3) return [];
    const k = grown / r;
    const move = (p: Point) => ({ x: cx + (p.x - cx) * k, y: cy + (p.y - cy) * k });
    return [{ a: move(a), b: move(b), bulge: a.bulge, circle: { cx, cy, r: grown } }];
  });
  if (sides.length < 2) return [];

  const starts: Point[] = [];
  const ends: Point[] = [];
  const caps = new Map<number, Vertex>();
  sides.forEach((side, i) => {
    const next = (i + 1) % sides.length;
    const after = sides[next];
    const gap = distance(side.b, after.a);
    let corner: Point | null = gap < 1e-4 ? after.a : null;
    if (!corner) {
      const near = { x: (side.b.x + after.a.x) / 2, y: (side.b.y + after.a.y) / 2 };
      const reach = Math.max(4 * by, 2 * gap);
      for (const p of meet(side, after)) {
        if (distance(p, near) <= reach && (!corner || distance(p, near) < distance(corner, near))) corner = p;
      }
    }
    // Very sharp points get a flat tip instead of a long spike.
    if (!corner) caps.set(i, { ...side.b, bulge: 0 });
    ends[i] = corner ?? side.b;
    starts[next] = corner ?? after.a;
  });
  return sides.flatMap(({ bulge, circle }, i) => {
    const start = { ...starts[i], bulge: circle ? rebulge(circle, starts[i], ends[i], bulge) : 0 };
    const cap = caps.get(i);
    return cap ? [start, cap] : [start];
  });
}

/** The bend of an arc after its ends have moved along its circle. */
function rebulge({ cx, cy }: { cx: number; cy: number }, a: Point, b: Point, old: number): number {
  const was = 4 * Math.atan(old);
  let sweep = Math.atan2(b.y - cy, b.x - cx) - Math.atan2(a.y - cy, a.x - cx);
  sweep += Math.round((was - sweep) / (2 * Math.PI)) * 2 * Math.PI;
  return Math.tan(sweep / 4);
}

/** Where two sides cross, if both went on forever. */
function meet(one: Side, two: Side): Point[] {
  if (!one.circle && !two.circle) {
    const [dx, dy] = [one.b.x - one.a.x, one.b.y - one.a.y];
    const [ex, ey] = [two.b.x - two.a.x, two.b.y - two.a.y];
    const det = dx * ey - dy * ex;
    if (Math.abs(det) < 1e-9 * Math.hypot(dx, dy) * Math.hypot(ex, ey)) return [];
    const t = ((two.a.x - one.a.x) * ey - (two.a.y - one.a.y) * ex) / det;
    return [{ x: one.a.x + dx * t, y: one.a.y + dy * t }];
  }
  if (one.circle && two.circle) {
    const [p, q] = [one.circle, two.circle];
    const [dx, dy] = [q.cx - p.cx, q.cy - p.cy];
    const d = Math.hypot(dx, dy);
    if (d < 1e-6) return [];
    const along = (d * d + p.r * p.r - q.r * q.r) / (2 * d);
    const high = p.r * p.r - along * along;
    if (high < 0) return [];
    const h = Math.sqrt(high);
    return [1, -1].map((side) => ({
      x: p.cx + (dx * along - side * dy * h) / d,
      y: p.cy + (dy * along + side * dx * h) / d,
    }));
  }
  const line = one.circle ? two : one;
  const circle = (one.circle ?? two.circle)!;
  const length = distance(line.a, line.b) || 1;
  const [ux, uy] = [(line.b.x - line.a.x) / length, (line.b.y - line.a.y) / length];
  const along = (circle.cx - line.a.x) * ux + (circle.cy - line.a.y) * uy;
  const foot = { x: line.a.x + ux * along, y: line.a.y + uy * along };
  const high = circle.r ** 2 - (foot.x - circle.cx) ** 2 - (foot.y - circle.cy) ** 2;
  if (high < 0) return [];
  const h = Math.sqrt(high);
  return [1, -1].map((side) => ({ x: foot.x + side * ux * h, y: foot.y + side * uy * h }));
}
