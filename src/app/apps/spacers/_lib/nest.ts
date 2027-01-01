import type { Printer } from "./printers";
import { outerOutline, type Spacer } from "./spacer";

/*
 * Packs spacers onto print beds.
 *
 * Biggest parts go first. Each part goes to the lowest free spot on the bed,
 * trying only spots where it touches two things (parts or bed edges), because
 * the tightest spot is always one of those. Equal circles end up in a honeycomb,
 * and small parts fill the gaps between big ones.
 *
 * A slicer puts an imported file in the middle of the bed, so the finished
 * group is centred here too: what you see is where it lands.
 */

export type Row = { id: string; spacer: Spacer; quantity: number };
export type Placement = { rowId: string; x: number; y: number };
export type Plate = { placements: Placement[] };
export type Nest = {
  plates: Plate[];
  /** Rows that can't go on this printer at all, and why. */
  rejected: { rowId: string; reason: string }[];
};

/** Space kept free along the edge of the bed. */
export const EDGE_MARGIN = 5;
/** Extra space around a blocked corner, in case a slicer centres slightly differently. */
const CORNER_BUFFER = 3;
const EPS = 1e-6;
const SQRT3 = Math.sqrt(3);

type Shape = { hex: boolean; r: number };
type Spot = { x: number; y: number };
type Rect = { x0: number; y0: number; x1: number; y1: number };
type Body = Shape & Spot & { rowId: string };
type Group = { rowId: string; shape: Shape; count: number };
type Curve =
  | { kind: "circle"; x: number; y: number; r: number }
  | { kind: "segment"; x0: number; y0: number; x1: number; y1: number };

// A hex has flats facing left and right, so it is taller than it is wide.
const halfWidth = (s: Shape) => s.r;
const halfHeight = (s: Shape) => (s.hex ? (s.r * 2) / SQRT3 : s.r);

/** Distance from a hex's centre measured across its flats. */
function hexNorm(dx: number, dy: number) {
  const ax = Math.abs(dx);
  return Math.max(ax, ax / 2 + (Math.abs(dy) * SQRT3) / 2);
}

function hexCorners(x: number, y: number, r: number): Spot[] {
  const R = (r * 2) / SQRT3;
  return [
    { x, y: y + R },
    { x: x - r, y: y + R / 2 },
    { x: x - r, y: y - R / 2 },
    { x, y: y - R },
    { x: x + r, y: y - R / 2 },
    { x: x + r, y: y + R / 2 },
  ];
}

/** Distance from the point (dx, dy) to a hex of inradius r at the origin. */
function distanceToHex(dx: number, dy: number, r: number) {
  const x = Math.abs(dx);
  const y = Math.abs(dy);
  const R = (r * 2) / SQRT3;
  if (hexNorm(x, y) <= r) return 0;
  const toEdge = (ax: number, ay: number, bx: number, by: number) => {
    const ux = bx - ax, uy = by - ay;
    const t = Math.max(0, Math.min(1, ((x - ax) * ux + (y - ay) * uy) / (ux * ux + uy * uy)));
    return Math.hypot(x - ax - ux * t, y - ay - uy * t);
  };
  return Math.min(toEdge(0, R, r, R / 2), toEdge(r, R / 2, r, -R / 2));
}

/** Empty space between two parts. Zero or less when they touch or overlap. */
export function clearBetween(a: Shape & Spot, b: Shape & Spot) {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  if (a.hex && b.hex) return hexNorm(dx, dy) - a.r - b.r;
  if (a.hex) return distanceToHex(dx, dy, a.r) - b.r;
  if (b.hex) return distanceToHex(dx, dy, b.r) - a.r;
  return Math.hypot(dx, dy) - a.r - b.r;
}

function outlineOf(points: Spot[]): Curve[] {
  return points.map((p, i) => {
    const q = points[(i + 1) % points.length];
    return { kind: "segment", x0: p.x, y0: p.y, x1: q.x, y1: q.y };
  });
}

/** Every centre where `next` exactly keeps its distance from `body`. */
function touching(body: Body, next: Shape, gap: number): Curve[] {
  const { x, y } = body;
  if (!body.hex && !next.hex) {
    return [{ kind: "circle", x, y, r: body.r + next.r + gap }];
  }
  if (body.hex && next.hex) {
    return outlineOf(hexCorners(x, y, body.r + next.r + gap));
  }
  // A hex and a circle: the hex grown by the circle's radius, corners rounded.
  const hex = body.hex ? body.r : next.r;
  const reach = (body.hex ? next.r : body.r) + gap;
  const corners = hexCorners(x, y, hex);
  return [
    ...corners.map((c): Curve => ({ kind: "circle", x: c.x, y: c.y, r: reach })),
    ...outlineOf(hexCorners(x, y, hex + reach)),
  ];
}

function crossings(a: Curve, b: Curve): Spot[] {
  if (a.kind === "circle" && b.kind === "circle") {
    const dx = b.x - a.x, dy = b.y - a.y;
    const d = Math.hypot(dx, dy);
    if (d < EPS || d > a.r + b.r || d < Math.abs(a.r - b.r)) return [];
    const along = (d * d + a.r * a.r - b.r * b.r) / (2 * d);
    const side = Math.sqrt(Math.max(0, a.r * a.r - along * along));
    const mx = a.x + (dx * along) / d, my = a.y + (dy * along) / d;
    return [
      { x: mx - (dy * side) / d, y: my + (dx * side) / d },
      { x: mx + (dy * side) / d, y: my - (dx * side) / d },
    ];
  }
  if (a.kind === "circle") return crossings(b, a);
  const ux = a.x1 - a.x0, uy = a.y1 - a.y0;
  const onSegment = (t: number) => t >= -EPS && t <= 1 + EPS;
  const at = (t: number) => ({ x: a.x0 + ux * t, y: a.y0 + uy * t });
  if (b.kind === "circle") {
    const fx = a.x0 - b.x, fy = a.y0 - b.y;
    const A = ux * ux + uy * uy;
    const B = fx * ux + fy * uy;
    const root = B * B - A * (fx * fx + fy * fy - b.r * b.r);
    if (root < 0) return [];
    const s = Math.sqrt(root);
    return [(-B - s) / A, (-B + s) / A].filter(onSegment).map(at);
  }
  const vx = b.x1 - b.x0, vy = b.y1 - b.y0;
  const cross = ux * vy - uy * vx;
  if (Math.abs(cross) < EPS) return [];
  const wx = b.x0 - a.x0, wy = b.y0 - a.y0;
  const t = (wx * vy - wy * vx) / cross;
  const s = (wx * uy - wy * ux) / cross;
  return onSegment(t) && onSegment(s) ? [at(t)] : [];
}

function clearOfCorner(shape: Shape, spot: Spot, corner: Rect | null) {
  if (!corner) return true;
  // The corner sits at the bed's origin, so only its right and back sides matter.
  const dx = Math.max(0, spot.x - corner.x1);
  const dy = Math.max(0, spot.y - corner.y1);
  return shape.hex
    ? dx >= halfWidth(shape) - EPS || dy >= halfHeight(shape) - EPS
    : Math.hypot(dx, dy) >= shape.r - EPS;
}

/** Fills one area once. Returns what it placed. */
function fill(
  groups: Group[],
  area: Rect,
  corner: Rect | null,
  gap: number,
  sideways: boolean,
): Body[] {
  const bodies: Body[] = [];
  const height = (s: Spot) => (sideways ? s.x : s.y);
  const across = (s: Spot) => (sideways ? s.y : s.x);

  for (const { rowId, shape, count } of groups) {
    const w = halfWidth(shape), h = halfHeight(shape);
    const limits: Rect = { x0: area.x0 + w, y0: area.y0 + h, x1: area.x1 - w, y1: area.y1 - h };
    if (limits.x0 > limits.x1 + EPS || limits.y0 > limits.y1 + EPS) continue;
    const reach = 2 * (Math.max(w, h) + gap);

    const walls: Curve[] = outlineOf([
      { x: limits.x0, y: limits.y0 },
      { x: limits.x1, y: limits.y0 },
      { x: limits.x1, y: limits.y1 },
      { x: limits.x0, y: limits.y1 },
    ]);
    if (corner) {
      const x = corner.x1 + w, y = corner.y1 + h;
      walls.push(
        { kind: "segment", x0: x, y0: 0, x1: x, y1: y },
        { kind: "segment", x0: 0, y0: y, x1: x, y1: y },
      );
      if (!shape.hex) walls.push({ kind: "circle", x: corner.x1, y: corner.y1, r: shape.r });
    }

    const allowed = (spot: Spot) =>
      spot.x >= limits.x0 - EPS && spot.x <= limits.x1 + EPS &&
      spot.y >= limits.y0 - EPS && spot.y <= limits.y1 + EPS &&
      clearOfCorner(shape, spot, corner);
    const probe = { ...shape, x: 0, y: 0 };
    const clearOf = (spot: Spot, body: Body) => {
      // Cheap test first: most parts are nowhere near this spot.
      const far = halfHeight(body) + h + gap;
      if (Math.abs(spot.x - body.x) >= far || Math.abs(spot.y - body.y) >= far) return true;
      probe.x = spot.x;
      probe.y = spot.y;
      return clearBetween(probe, body) >= gap - EPS;
    };

    let spots: Spot[] = [];
    const offer = (a: Curve[], b: Curve[]) => {
      for (const p of a) {
        for (const q of b) {
          for (const spot of crossings(p, q)) {
            if (!allowed(spot)) continue;
            // Newest first: a spot is most often blocked by a part just placed.
            let free = true;
            for (let i = bodies.length - 1; free && i >= 0; i--) {
              free = clearOf(spot, bodies[i]);
            }
            if (free) spots.push(spot);
          }
        }
      }
    };
    const curves = bodies.map((body) => touching(body, shape, gap));
    const near = (a: Body, b: Body) =>
      Math.hypot(a.x - b.x, a.y - b.y) <= halfHeight(a) + halfHeight(b) + reach + EPS;
    walls.forEach((wall, i) => offer([wall], walls.slice(i + 1)));
    bodies.forEach((body, i) => {
      offer(curves[i], walls);
      for (let j = 0; j < i; j++) if (near(body, bodies[j])) offer(curves[i], curves[j]);
    });

    for (let placed = 0; placed < count && spots.length; placed++) {
      let best = spots[0];
      for (const spot of spots) {
        const rise = height(spot) - height(best);
        if (rise < -EPS || (rise < EPS && across(spot) < across(best))) best = spot;
      }
      const body: Body = { ...shape, x: best.x, y: best.y, rowId };
      spots = spots.filter((spot) => clearOf(spot, body));
      const around = touching(body, shape, gap);
      bodies.push(body);
      offer(around, walls);
      for (let j = 0; j < bodies.length - 1; j++) {
        if (near(body, bodies[j])) offer(around, curves[j]);
      }
      curves.push(around);
    }
  }
  return bodies;
}

function footprint(shape: Shape) {
  return shape.hex ? 2 * SQRT3 * shape.r ** 2 : Math.PI * shape.r ** 2;
}

/** Moves the group to the middle of the bed, or returns null if it would hit the corner. */
function centred(bodies: Body[], printer: Printer, corner: Rect | null): Body[] | null {
  const min = (f: (b: Body) => number) => Math.min(...bodies.map(f));
  const max = (f: (b: Body) => number) => Math.max(...bodies.map(f));
  const dx = printer.width / 2 - (min((b) => b.x - halfWidth(b)) + max((b) => b.x + halfWidth(b))) / 2;
  const dy = printer.depth / 2 - (min((b) => b.y - halfHeight(b)) + max((b) => b.y + halfHeight(b))) / 2;
  const moved = bodies.map((b) => ({ ...b, x: b.x + dx, y: b.y + dy }));
  return moved.every((b) => clearOfCorner(b, b, corner)) ? moved : null;
}

function packPlate(groups: Group[], printer: Printer, gap: number): Body[] {
  const side = Math.max(EDGE_MARGIN, printer.sideKeepOut ?? 0);
  const total = groups.reduce((sum, group) => sum + group.count, 0);
  const cornerAt = (extra: number): Rect | null =>
    printer.cornerKeepOut
      ? {
          x0: 0,
          y0: 0,
          x1: printer.cornerKeepOut.width + CORNER_BUFFER + extra,
          y1: printer.cornerKeepOut.depth + CORNER_BUFFER + extra,
        }
      : null;
  /** The usable area, shrunk around the middle of the bed. */
  const areaAt = (scale: number): Rect => {
    const w = (printer.width / 2 - side) * scale;
    const d = (printer.depth / 2 - EDGE_MARGIN) * scale;
    return {
      x0: printer.width / 2 - w,
      y0: printer.depth / 2 - d,
      x1: printer.width / 2 + w,
      y1: printer.depth / 2 + d,
    };
  };
  const attempt = (scale: number): Body[] => {
    let best: Body[] = [];
    let bestArea = 0;
    for (const sideways of [false, true]) {
      // Centring can slide parts into the corner. If so, keep further away from it.
      for (const extra of printer.cornerKeepOut ? [0, 2, 5, 10, 20, 40] : [0]) {
        const bodies = fill(groups, areaAt(scale), cornerAt(extra), gap, sideways);
        const moved = bodies.length ? centred(bodies, printer, cornerAt(0)) : null;
        if (!moved) continue;
        const area = moved.reduce((sum, body) => sum + footprint(body), 0);
        if (area > bestArea + EPS) {
          best = moved;
          bestArea = area;
        }
        break;
      }
      if (best.length === total) break;
    }
    return best;
  };

  let best = attempt(1);
  if (best.length < total) return best;
  // Everything fits, so find the smallest area that still holds it all: a tight
  // group in the middle of the bed prints faster and sticks better.
  let low = 0;
  let high = 1;
  for (let i = 0; i < 7; i++) {
    const middle = (low + high) / 2;
    const bodies = attempt(middle);
    if (bodies.length === total) {
      best = bodies;
      high = middle;
    } else {
      low = middle;
    }
  }
  return best;
}

export function nest(rows: Row[], printer: Printer, gap: number): Nest {
  const rejected: Nest["rejected"] = [];
  let groups: Group[] = [];
  for (const { id, spacer, quantity } of rows) {
    const outline = outerOutline(spacer);
    const shape = { hex: outline.points > 0, r: outline.inradius };
    const group = { rowId: id, shape, count: quantity };
    if (spacer.length > printer.height) {
      rejected.push({
        rowId: id,
        reason: `Too tall for the ${printer.name} (${printer.height} mm).`,
      });
    } else if (packPlate([{ ...group, count: 1 }], printer, gap).length === 0) {
      rejected.push({ rowId: id, reason: `Too wide for the ${printer.name} bed.` });
    } else {
      groups.push(group);
    }
  }
  groups.sort((a, b) => footprint(b.shape) - footprint(a.shape));

  const plates: Plate[] = [];
  while (groups.length) {
    const bodies = packPlate(groups, printer, gap);
    if (!bodies.length) break;
    plates.push({ placements: bodies.map(({ rowId, x, y }) => ({ rowId, x, y })) });
    groups = groups
      .map((group) => ({
        ...group,
        count: group.count - bodies.filter((body) => body.rowId === group.rowId).length,
      }))
      .filter((group) => group.count > 0);
  }
  return { plates, rejected };
}
