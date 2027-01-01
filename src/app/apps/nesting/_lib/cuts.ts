import { overlap, type Edge } from "./exact";
import { distance, flatten, isInside, loopBox, loopLength, placeShape, type Loop, type Point, type Shape } from "./shape";
import type { Placement } from "./job";

/** Everything the cutter follows on one sheet, with each shared edge in it once. */

/** A line of cuts that starts and ends on a shared edge. Its last point has no bulge. */
export type Path = { points: Loop; closed: boolean };

/**
 * The order to cut in. Parts inside a hole come before the hole, because the
 * piece they are in drops out with it. Outlines come last, while the sheet
 * still holds everything in place.
 */
export const LAYERS = ["1_PARTS_IN_HOLES", "2_HOLES", "3_SHARED", "4_OUTLINES"] as const;
export type Layer = (typeof LAYERS)[number];

export type SheetCuts = {
  paths: { layer: Layer; path: Path }[];
  /** The edges that two parts share. */
  shared: [Point, Point][];
  /** The length of all cuts, each shared edge counted once. */
  length: number;
};

type Span = [from: number, to: number];

function straightEdges(loop: Loop): (Edge | null)[] {
  return loop.map((a, i) => {
    const b = loop[(i + 1) % loop.length];
    const length = distance(a, b);
    if (a.bulge || length < 1e-6) return null;
    return { ax: a.x, ay: a.y, bx: b.x, by: b.y, ux: (b.x - a.x) / length, uy: (b.y - a.y) / length, length };
  });
}

/** Joins spans that touch. */
function merge(spans: Span[]): Span[] {
  const merged: Span[] = [];
  for (const [from, to] of [...spans].sort((a, b) => a[0] - b[0])) {
    const last = merged[merged.length - 1];
    if (last && from <= last[1] + 0.02) last[1] = Math.max(last[1], to);
    else merged.push([from, to]);
  }
  return merged;
}

/** Puts pieces that lie on one line together, so the cutter starts once instead of once per part. */
function joinLines(pieces: [Point, Point][]): [Point, Point][] {
  const lines: { at: Point; ux: number; uy: number; spans: Span[] }[] = [];
  for (const [a, b] of pieces) {
    const length = distance(a, b);
    const [ux, uy] = [(b.x - a.x) / length, (b.y - a.y) / length];
    const same = lines.find(
      (line) =>
        Math.abs(line.ux * uy - line.uy * ux) < 1e-5 &&
        Math.abs((a.x - line.at.x) * line.uy - (a.y - line.at.y) * line.ux) < 0.02,
    );
    const line = same ?? { at: a, ux, uy, spans: [] };
    if (!same) lines.push(line);
    const along = (p: Point) => (p.x - line.at.x) * line.ux + (p.y - line.at.y) * line.uy;
    const ends = [along(a), along(b)];
    line.spans.push([Math.min(...ends), Math.max(...ends)]);
  }
  return lines.flatMap(({ at, ux, uy, spans }) =>
    merge(spans).map(([from, to]): [Point, Point] => [
      { x: at.x + ux * from, y: at.y + uy * from },
      { x: at.x + ux * to, y: at.y + uy * to },
    ]),
  );
}

/** What is left of an outline after its shared edges are taken out. */
function remaining(loop: Loop, edges: (Edge | null)[], covered: Map<number, Span[]>): Path[] {
  if (!covered.size) return [{ points: loop, closed: true }];
  const runs: Loop[] = [];
  let run: Loop | null = null;
  const line = (edge: Edge, at: number) => ({ x: edge.ax + edge.ux * at, y: edge.ay + edge.uy * at, bulge: 0 });
  loop.forEach((a, i) => {
    const b = loop[(i + 1) % loop.length];
    const edge = edges[i];
    const spans = merge(covered.get(i) ?? []);
    if (!edge || !spans.length) {
      if (!run) runs.push((run = [{ ...a }]));
      run[run.length - 1].bulge = a.bulge;
      run.push({ x: b.x, y: b.y, bulge: 0 });
      return;
    }
    let at = 0;
    for (const [from, to] of [...spans, [edge.length, edge.length] as Span]) {
      if (from - at > 0.02) {
        if (!run) runs.push((run = [line(edge, at)]));
        run.push(line(edge, from));
      }
      // A cut that ends on this edge ends here; the next one starts after the shared piece.
      if (to < edge.length || from < edge.length) run = null;
      at = to;
    }
  });
  // The loop began in the middle of a cut: put its two halves together.
  const first = runs[0];
  const last = runs[runs.length - 1];
  if (runs.length > 1 && run && distance(last[last.length - 1], first[0]) < 1e-6 && distance(first[0], loop[0]) < 1e-6) {
    last[last.length - 1].bulge = first[0].bulge;
    last.push(...first.slice(1));
    runs.shift();
  }
  return runs.map((points) => ({ points, closed: false }));
}

const pathLength = ({ points, closed }: Path) =>
  closed ? loopLength(points) : loopLength([...points, { ...points[0], bulge: 0 }]) - distance(points[points.length - 1], points[0]);

export function cutsFor(placements: Placement[], shapes: Map<string, Shape>, shareCuts: boolean): SheetCuts {
  const parts = placements.flatMap(({ partId, pose }) => {
    const shape = shapes.get(partId);
    if (!shape) return [];
    const placed = placeShape(shape, pose);
    return [{ ...placed, edges: straightEdges(placed.outer), box: loopBox(placed.outer), covered: new Map<number, Span[]>(), depth: 0 }];
  });

  const holes = parts.flatMap((part) => part.holes.map((hole) => ({ part, box: loopBox(hole), polygon: flatten(hole, 0.1) })));
  for (const part of parts) {
    part.depth = holes.filter(
      (hole) =>
        hole.part !== part &&
        hole.box.minX < part.box.minX && hole.box.maxX > part.box.maxX &&
        hole.box.minY < part.box.minY && hole.box.maxY > part.box.maxY &&
        isInside(part.outer[0], hole.polygon),
    ).length;
  }

  const pieces: { ends: [Point, Point]; nested: boolean }[] = [];
  if (shareCuts) {
    parts.forEach((one, i) => {
      for (const two of parts.slice(0, i)) {
        if (one.box.minX > two.box.maxX + 1 || one.box.maxX < two.box.minX - 1) continue;
        if (one.box.minY > two.box.maxY + 1 || one.box.maxY < two.box.minY - 1) continue;
        one.edges.forEach((a, m) => {
          two.edges.forEach((b, n) => {
            const piece = a && b && overlap(a, b);
            if (!piece) return;
            const ends: [Point, Point] = [{ x: piece[0], y: piece[1] }, { x: piece[2], y: piece[3] }];
            for (const [part, edge, index] of [[one, a, m], [two, b, n]] as const) {
              const along = ends.map((p) => (p.x - edge.ax) * edge.ux + (p.y - edge.ay) * edge.uy);
              const snap = (t: number) => (t < 0.02 ? 0 : t > edge.length - 0.02 ? edge.length : t);
              const span: Span = [snap(Math.min(...along)), snap(Math.max(...along))];
              part.covered.set(index, [...(part.covered.get(index) ?? []), span]);
            }
            pieces.push({ ends, nested: one.depth > 0 });
          });
        });
      }
    });
  }

  const paths: SheetCuts["paths"] = [];
  const add = (layer: Layer, path: Path) => paths.push({ layer, path });
  const lines = (nested: boolean) => joinLines(pieces.filter((piece) => piece.nested === nested).map(({ ends }) => ends));
  const toPath = (ends: [Point, Point]): Path => ({ points: ends.map((p) => ({ ...p, bulge: 0 })), closed: false });
  const nested = parts.filter(({ depth }) => depth > 0).sort((a, b) => b.depth - a.depth);
  for (const { holes: inner } of nested) inner.forEach((points) => add(LAYERS[0], { points, closed: true }));
  const nestedShared = lines(true);
  nestedShared.forEach((ends) => add(LAYERS[0], toPath(ends)));
  for (const { outer, edges, covered } of nested) remaining(outer, edges, covered).forEach((path) => add(LAYERS[0], path));
  const open = parts.filter(({ depth }) => !depth);
  for (const { holes: inner } of open) inner.forEach((points) => add(LAYERS[1], { points, closed: true }));
  const shared = lines(false);
  shared.forEach((ends) => add(LAYERS[2], toPath(ends)));
  for (const { outer, edges, covered } of open) remaining(outer, edges, covered).forEach((path) => add(LAYERS[3], path));

  return {
    paths,
    shared: [...nestedShared, ...shared],
    length: paths.reduce((sum, { path }) => sum + pathLength(path), 0),
  };
}
