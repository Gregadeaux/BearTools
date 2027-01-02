import type { Ring } from "./raster";

/** The precise half of the nesting: real distances between the edges of parts. */

export type Bounds = { minX: number; minY: number; maxX: number; maxY: number };
/** A ring somewhere on the sheet. */
export type Solid = { ring: Ring; box: Bounds };
/** A straight edge that could be shared. The material is on its left. */
export type Edge = {
  ax: number; ay: number; bx: number; by: number; ux: number; uy: number; length: number;
  /** The radius of the larger rounded corner it runs into, if there is one. */
  curve?: number;
};
/** A shared piece as its two ends, and the radius of the largest corner around it. */
export type Shared = [ax: number, ay: number, bx: number, by: number, curve: number];

export function boundsOf(ring: Ring): Bounds {
  const box = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
  for (let i = 0; i < ring.length; i += 2) {
    box.minX = Math.min(box.minX, ring[i]);
    box.maxX = Math.max(box.maxX, ring[i]);
    box.minY = Math.min(box.minY, ring[i + 1]);
    box.maxY = Math.max(box.maxY, ring[i + 1]);
  }
  return box;
}

/**
 * How far a point can go in direction (dx, dy), one unit long, before it is
 * within `gap` of the line from a to b. Infinity if it never gets there.
 */
function travel(
  px: number, py: number, dx: number, dy: number,
  ax: number, ay: number, bx: number, by: number,
  gap: number, limit: number,
): number {
  let best = limit;
  for (let end = 0; end < 2; end++) {
    const cx = (end ? bx : ax) - px;
    const cy = (end ? by : ay) - py;
    const along = cx * dx + cy * dy;
    if (along <= 0) continue;
    const across = cx * cx + cy * cy - along * along;
    if (across >= gap * gap) continue;
    best = Math.min(best, Math.max(0, along - Math.sqrt(gap * gap - across)));
  }
  const length = Math.hypot(bx - ax, by - ay);
  if (length < 1e-9) return best;
  const ux = (bx - ax) / length;
  const uy = (by - ay) / length;
  const speed = dx * -uy + dy * ux;
  if (Math.abs(speed) < 1e-9) return best;
  const off = (px - ax) * -uy + (py - ay) * ux;
  const side = off > 0 ? 1 : -1;
  if (side * speed >= 0) return best;
  const t = (side * gap - off) / speed;
  if (t < -1e-6 || t >= best) return best;
  const at = (px + dx * t - ax) * ux + (py + dy * t - ay) * uy;
  return at >= 0 && at <= length ? Math.max(0, t) : best;
}

/** The edges found by `edgesIn`, as the x and y of both ends. Reused, because this runs millions of times. */
let nearby = new Float64Array(1024);

/** Collects the edges of a ring that reach into a box. Returns how many numbers of `nearby` are filled. */
function edgesIn(ring: Ring, minX: number, minY: number, maxX: number, maxY: number): number {
  if (nearby.length < ring.length * 2) nearby = new Float64Array(ring.length * 2);
  let count = 0;
  for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
    const ax = ring[j];
    const ay = ring[j + 1];
    const bx = ring[i];
    const by = ring[i + 1];
    if ((ax < minX && bx < minX) || (ax > maxX && bx > maxX) || (ay < minY && by < minY) || (ay > maxY && by > maxY)) continue;
    nearby[count++] = ax;
    nearby[count++] = ay;
    nearby[count++] = bx;
    nearby[count++] = by;
  }
  return count;
}

/** How far a ring at (x, y) can slide along one axis before it is within `gap` of a solid. */
export function slide(
  ring: Ring, box: Bounds, x: number, y: number,
  dx: number, dy: number, limit: number, solids: Solid[], gap: number,
): number {
  let best = limit;
  for (const solid of solids) {
    const o = solid.box;
    // The space the ring sweeps through, with the gap around it.
    if (
      box.minX + x + Math.min(0, dx * best) - gap > o.maxX ||
      box.maxX + x + Math.max(0, dx * best) + gap < o.minX ||
      box.minY + y + Math.min(0, dy * best) - gap > o.maxY ||
      box.maxY + y + Math.max(0, dy * best) + gap < o.minY
    ) continue;
    const near = edgesIn(
      solid.ring,
      box.minX + x + Math.min(0, dx * best) - gap,
      box.minY + y + Math.min(0, dy * best) - gap,
      box.maxX + x + Math.max(0, dx * best) + gap,
      box.maxY + y + Math.max(0, dy * best) + gap,
    );
    if (!near) continue;
    for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
      const ax = ring[j] + x;
      const ay = ring[j + 1] + y;
      const bx = ring[i] + x;
      const by = ring[i + 1] + y;
      // Everything this edge can come near on its way.
      const minX = Math.min(ax, bx) + Math.min(0, dx * best) - gap;
      const maxX = Math.max(ax, bx) + Math.max(0, dx * best) + gap;
      const minY = Math.min(ay, by) + Math.min(0, dy * best) - gap;
      const maxY = Math.max(ay, by) + Math.max(0, dy * best) + gap;
      for (let k = 0; k < near; k += 4) {
        const cx = nearby[k];
        const cy = nearby[k + 1];
        const ex = nearby[k + 2];
        const ey = nearby[k + 3];
        if (cx < minX && ex < minX) continue;
        if (cx > maxX && ex > maxX) continue;
        if (cy < minY && ey < minY) continue;
        if (cy > maxY && ey > maxY) continue;
        best = travel(bx, by, dx, dy, cx, cy, ex, ey, gap, best);
        best = travel(ex, ey, -dx, -dy, ax, ay, bx, by, gap, best);
      }
    }
  }
  return best;
}

/** The distance from p to a line, and in `closestX` and `closestY` the point of the line nearest to it. */
let closestX = 0;
let closestY = 0;
function nearest(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  const square = dx * dx + dy * dy;
  const t = square ? Math.min(1, Math.max(0, ((px - ax) * dx + (py - ay) * dy) / square)) : 0;
  closestX = ax + dx * t;
  closestY = ay + dy * t;
  return Math.hypot(px - closestX, py - closestY);
}

function cross(
  ax: number, ay: number, bx: number, by: number,
  cx: number, cy: number, dx: number, dy: number,
): boolean {
  const side = (ox: number, oy: number, px: number, py: number, qx: number, qy: number) =>
    (px - ox) * (qy - oy) - (py - oy) * (qx - ox);
  return (
    side(ax, ay, bx, by, cx, cy) > 0 !== side(ax, ay, bx, by, dx, dy) > 0 &&
    side(cx, cy, dx, dy, ax, ay) > 0 !== side(cx, cy, dx, dy, bx, by) > 0
  );
}

export function contains(ring: Ring, x: number, y: number): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
    const [ax, ay, bx, by] = [ring[i], ring[i + 1], ring[j], ring[j + 1]];
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
  }
  return inside;
}

/** The distance from a point to the nearest edge of a ring. */
export function distanceTo(ring: Ring, x: number, y: number): number {
  let best = Infinity;
  for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
    best = Math.min(best, nearest(x, y, ring[j], ring[j + 1], ring[i], ring[i + 1]));
  }
  return best;
}

/** How exactly two edges must line up to be one cut, in mm. */
const ALIGNED = 0.01;
/** Shorter pieces aren't worth calling shared. */
const MIN_SHARED = 2;

/** Where two edges lie on each other, as the two ends of that piece. */
export function overlap(a: Edge, b: Edge): [number, number, number, number] | null {
  // Neighbours have their material on opposite sides, so their edges run opposite ways.
  if (a.ux * b.ux + a.uy * b.uy > -0.9999999) return null;
  if (Math.abs((b.ax - a.ax) * a.uy - (b.ay - a.ay) * a.ux) > ALIGNED) return null;
  if (Math.abs((b.bx - a.ax) * a.uy - (b.by - a.ay) * a.ux) > ALIGNED) return null;
  const from = Math.max(0, (b.bx - a.ax) * a.ux + (b.by - a.ay) * a.uy);
  const to = Math.min(a.length, (b.ax - a.ax) * a.ux + (b.ay - a.ay) * a.uy);
  if (to - from < MIN_SHARED) return null;
  return [a.ax + a.ux * from, a.ay + a.uy * from, a.ax + a.ux * to, a.ay + a.uy * to];
}

/**
 * Whether a part may lie here next to one it can touch. They may meet along
 * shared edges and around the ends of those, but nowhere else within `gap`.
 * Rounded corners leave a shared edge slowly, so large ones stay close for longer.
 * `inner` is the part's ring made a hair smaller, so touching isn't overlapping.
 */
export function mayTouch(
  ring: Ring, inner: Ring, x: number, y: number,
  other: Solid, shared: Shared[], gap: number,
): boolean {
  // One point is enough to see whether one is inside the other, when no edges cross.
  if (contains(other.ring, inner[0] + x, inner[1] + y)) return false;
  if (contains(inner, other.ring[0] - x, other.ring[1] - y)) return false;
  const own = boundsOf(ring);
  const near = edgesIn(other.ring, own.minX + x - gap, own.minY + y - gap, own.maxX + x + gap, own.maxY + y + gap);

  for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
    for (let k = 0; k < near; k += 4) {
      if (
        cross(
          inner[j] + x, inner[j + 1] + y, inner[i] + x, inner[i + 1] + y,
          nearby[k], nearby[k + 1], nearby[k + 2], nearby[k + 3],
        )
      ) return false;
    }
  }

  for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
    const ax = ring[j] + x;
    const ay = ring[j + 1] + y;
    const bx = ring[i] + x;
    const by = ring[i + 1] + y;
    const minX = Math.min(ax, bx) - gap;
    const maxX = Math.max(ax, bx) + gap;
    const minY = Math.min(ay, by) - gap;
    const maxY = Math.max(ay, by) + gap;
    for (let k = 0; k < near; k += 4) {
      const cx = nearby[k];
      const cy = nearby[k + 1];
      const dx = nearby[k + 2];
      const dy = nearby[k + 3];
      if (Math.max(cx, dx) < minX || Math.min(cx, dx) > maxX) continue;
      if (Math.max(cy, dy) < minY || Math.min(cy, dy) > maxY) continue;

      let close = gap;
      let atX = 0;
      let atY = 0;
      for (let end = 0; end < 4; end++) {
        const off =
          end === 0 ? nearest(ax, ay, cx, cy, dx, dy)
          : end === 1 ? nearest(bx, by, cx, cy, dx, dy)
          : end === 2 ? nearest(cx, cy, ax, ay, bx, by)
          : nearest(dx, dy, ax, ay, bx, by);
        if (off >= close) continue;
        close = off;
        atX = closestX;
        atY = closestY;
      }
      if (close >= gap) continue;
      const allowed = shared.some(
        ([sx, sy, ex, ey, curve]) => {
          // A corner of this radius is `gap` away from the line of the edge after this far.
          const reach = Math.max(1.5 * gap, Math.sqrt(2 * curve * gap) + 0.5);
          return (
            Math.hypot(atX - sx, atY - sy) < reach ||
            Math.hypot(atX - ex, atY - ey) < reach ||
            nearest(atX, atY, sx, sy, ex, ey) < 2 * ALIGNED
          );
        },
      );
      if (!allowed) return false;

      // Two edges side by side, close but not shared, would leave a thin strip that burns away.
      const length = Math.hypot(bx - ax, by - ay) || 1;
      const ux = (bx - ax) / length;
      const uy = (by - ay) / length;
      if (Math.abs(ux * (dy - cy) - uy * (dx - cx)) > 0.26 * Math.hypot(dx - cx, dy - cy)) continue;
      const from = (cx - ax) * ux + (cy - ay) * uy;
      const to = (dx - ax) * ux + (dy - ay) * uy;
      const beside = Math.min(length, Math.max(from, to)) - Math.max(0, Math.min(from, to));
      if (beside > 2 * gap && Math.abs((cx - ax) * uy - (cy - ay) * ux) > ALIGNED) return false;
    }
  }
  return true;
}
